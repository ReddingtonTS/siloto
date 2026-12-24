import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { aleatoire, empreinte, memeSecret, normaliserCode, nouveauCodeSecours } from '../crypto.ts';
import { ErreurApi } from '../erreurs.ts';
import { lireDefi, optionsCreation, verifierConnexion, verifierEnregistrement, type Cadre, type Cle, type Defi } from '../modules/webauthn.ts';

/** Ce que Siloto utilise de D1, la base de Cloudflare. Un `batch` est une transaction : tout passe, ou rien. */
export interface Requete { bind(...v: unknown[]): Requete; first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> }
export interface BaseAcces { prepare(sql: string): Requete; batch<T = unknown>(r: Requete[]): Promise<{ results: T[] }[]> }
export interface Porte extends Cadre { base: BaseAcces }

const MINUTE = 60_000, JOUR = 1440 * MINUTE;
export const DUREE_SESSION = 90 * JOUR;
const DUREE_PREUVE = 10 * MINUTE, JOURNAL_GARDE = 365 * JOUR, NOMBRE_CODES = 10;

export interface Session { id: string; appareil: string; creeLe: number; vueLe: number; prouveeLe: number; expireLe: number }
type LigneCle = Omit<Cle, 'transports'> & { transports: string; nom: string; creeLe: number; utiliseeLe: number | null };

const le = (p: Porte) => p.maintenant().getTime();
const r = (p: Porte, sql: string, ...v: unknown[]) => p.base.prepare(sql).bind(...v);
const lireCle = (l: LigneCle): Cle => ({ id: l.id, clePublique: l.clePublique, compteur: l.compteur, transports: JSON.parse(l.transports) as string[] });

const noter = (p: Porte, action: string, detail: string | null = null) => r(p, 'INSERT INTO journal (id, action, detail, le) VALUES (?, ?, ?, ?)', crypto.randomUUID(), action, detail, le(p));
const ajouter = (p: Porte, k: Cle, nom: string) => r(p, 'INSERT INTO cles (id, clePublique, compteur, transports, nom, creeLe) VALUES (?, ?, ?, ?, ?, ?)', k.id, k.clePublique, k.compteur, JSON.stringify(k.transports), nom, le(p));
/** Un défi accepté ne peut pas resservir : la même empreinte deux fois fait échouer toute la transaction. */
const consommer = async (p: Porte, d: Defi) => r(p, 'INSERT INTO defis (empreinte, expireLe) VALUES (?, ?)', await empreinte(d.d), d.x);

/** Tout ou rien. Une clé déjà présente dans une table devient le refus prévu pour cette table. */
async function ensemble(p: Porte, requetes: Requete[], refus: Record<string, ErreurApi> = {}) {
  try {
    return await p.base.batch(requetes);
  } catch (e) {
    const table = /UNIQUE constraint failed: (\w+)\./.exec(e instanceof Error ? `${e.message} ${String(e.cause ?? '')}` : '')?.[1];
    if (table === 'defis') throw new ErreurApi(400, 'defi_expire', 'La demande a déjà servi. Recommencez.');
    if (table && refus[table]) throw refus[table];
    throw e;
  }
}

async function ouvrirSession(p: Porte, appareil: string) {
  const jeton = aleatoire(32), t = le(p);
  return { jeton, requete: r(p, 'INSERT INTO sessions (id, empreinte, appareil, creeLe, vueLe, prouveeLe, expireLe) VALUES (?, ?, ?, ?, ?, ?, ?)', crypto.randomUUID(), await empreinte(jeton), appareil, t, t, t, t + DUREE_SESSION) };
}

async function renouvelerCodes(p: Porte) {
  const codes = Array.from({ length: NOMBRE_CODES }, nouveauCodeSecours);
  const requetes = await Promise.all(codes.map(async (c) => r(p, 'INSERT INTO codes (empreinte) VALUES (?)', await empreinte(normaliserCode(c)))));
  return { codes, requetes: [r(p, 'DELETE FROM codes'), ...requetes] };
}

/* ---- Compte et clés d'accès ---- */

export const lireCompte = (p: Porte) => r(p, 'SELECT nom, identifiant FROM compte WHERE id = 1').first<{ nom: string; identifiant: string }>();

const dejaInstalle = () => new ErreurApi(409, 'deja_installe', 'Le compte existe déjà.');
async function verifierInstallation(p: Porte, code: string) {
  if (await lireCompte(p)) throw dejaInstalle();
  if (!(await memeSecret(code.trim(), p.config.codeInstallation))) throw new ErreurApi(403, 'code_invalide', "Ce code d'installation n'est pas valable.");
}

export async function optionsInstallation(p: Porte, code: string, nom: string) {
  await verifierInstallation(p, code);
  return optionsCreation(p, 'installation', nom, aleatoire(32));
}

export async function installer(p: Porte, e: { code: string; nom: string; reponse: RegistrationResponseJSON; jeton?: string; appareil: string }) {
  await verifierInstallation(p, e.code);
  const defi = await lireDefi(p, e.jeton, 'installation'), cle = await verifierEnregistrement(p, e.reponse, defi);
  const s = await ouvrirSession(p, e.appareil), c = await renouvelerCodes(p);
  await ensemble(p, [
    await consommer(p, defi),
    r(p, 'INSERT INTO compte (id, nom, identifiant, creeLe) VALUES (1, ?, ?, ?)', e.nom, defi.i, le(p)),
    ajouter(p, cle, e.appareil), ...c.requetes, s.requete, noter(p, 'compte.cree', e.appareil),
  ], { compte: dejaInstalle() });
  return { codes: c.codes, jeton: s.jeton };
}

export async function optionsAjout(p: Porte) {
  const moi = await lireCompte(p);
  if (!moi) throw new ErreurApi(409, 'non_installe', "Le compte n'existe pas encore.");
  const { results } = await r(p, 'SELECT * FROM cles').all<LigneCle>();
  return optionsCreation(p, 'ajout', moi.nom, moi.identifiant, results.map(lireCle));
}

export async function ajouterCle(p: Porte, e: { nom: string; reponse: RegistrationResponseJSON; jeton?: string }) {
  const defi = await lireDefi(p, e.jeton, 'ajout'), cle = await verifierEnregistrement(p, e.reponse, defi);
  await ensemble(p, [await consommer(p, defi), ajouter(p, cle, e.nom), noter(p, 'cle.ajoutee', e.nom)], { cles: new ErreurApi(409, 'cle_connue', "Cette clé d'accès est déjà enregistrée.") });
}

export async function supprimerCle(p: Porte, id: string) {
  // La condition est dans la suppression : deux demandes simultanées ne peuvent pas retirer les deux dernières clés.
  const cle = await r(p, 'DELETE FROM cles WHERE id = ? AND (SELECT count(*) FROM cles) > 1 RETURNING nom', id).first<{ nom: string }>();
  if (cle) return void (await noter(p, 'cle.supprimee', cle.nom).run());
  if (await r(p, 'SELECT id FROM cles WHERE id = ?', id).first()) throw new ErreurApi(409, 'derniere_cle', "C'est votre seule clé d'accès. Ajoutez-en une autre avant de la supprimer.");
  throw new ErreurApi(404, 'introuvable', "Cette clé d'accès n'existe plus.");
}

/* ---- Connexion ---- */

/** Avec une session ouverte, renouvelle seulement la preuve d'identité ; sinon ouvre une session. */
export async function connecter(p: Porte, e: { reponse: AuthenticationResponseJSON; jeton?: string; appareil: string; session: Session | null }) {
  const defi = await lireDefi(p, e.jeton, 'connexion');
  const k = await r(p, 'SELECT * FROM cles WHERE id = ?', e.reponse.id).first<LigneCle>();
  const compteur = k && (await verifierConnexion(p, e.reponse, defi, lireCle(k)));
  if (!k || compteur === null) throw new ErreurApi(401, 'cle_refusee', "Cette clé d'accès n'est pas reconnue.");
  const commun = [await consommer(p, defi), r(p, 'UPDATE cles SET compteur = ?, utiliseeLe = ? WHERE id = ?', compteur, le(p), k.id)];
  if (e.session) {
    await ensemble(p, [...commun, r(p, 'UPDATE sessions SET prouveeLe = ? WHERE id = ?', le(p), e.session.id)]);
    return null;
  }
  const s = await ouvrirSession(p, e.appareil);
  await ensemble(p, [...commun, s.requete, noter(p, 'connexion.cle', e.appareil)]);
  return s.jeton;
}

export async function connecterParCode(p: Porte, code: string, appareil: string) {
  const pris = await r(p, 'UPDATE codes SET utiliseLe = ? WHERE empreinte = ? AND utiliseLe IS NULL RETURNING empreinte', le(p), await empreinte(normaliserCode(code))).first();
  if (!pris) throw new ErreurApi(401, 'code_invalide', "Ce code de secours n'est pas valable ou a déjà servi.");
  const s = await ouvrirSession(p, appareil);
  await ensemble(p, [s.requete, noter(p, 'connexion.secours', appareil)]);
  return s.jeton;
}

export async function nouveauxCodes(p: Porte) {
  const c = await renouvelerCodes(p);
  await ensemble(p, [...c.requetes, noter(p, 'codes.renouveles')]);
  return c.codes;
}

/* ---- Sessions ---- */

export async function lireSession(p: Porte, jeton: string | undefined): Promise<Session | null> {
  if (!jeton) return null;
  const t = le(p), s = await r(p, 'SELECT * FROM sessions WHERE empreinte = ? AND expireLe > ?', await empreinte(jeton), t).first<Session>();
  if (s && t - s.vueLe > 60 * MINUTE) await r(p, 'UPDATE sessions SET vueLe = ?, expireLe = ? WHERE id = ?', t, t + DUREE_SESSION, s.id).run();
  return s;
}

export const preuveRecente = (p: Porte, s: Session) => le(p) - s.prouveeLe < DUREE_PREUVE;

export async function fermerSession(p: Porte, id: string, action: 'deconnexion' | 'appareil.deconnecte') {
  const s = await r(p, 'DELETE FROM sessions WHERE id = ? RETURNING appareil', id).first<{ appareil: string }>();
  if (!s) throw new ErreurApi(404, 'introuvable', "Cet appareil n'est plus connecté.");
  await noter(p, action, s.appareil).run();
}

const date = (n: number | null) => (n === null ? null : new Date(n).toISOString());

export async function securite(p: Porte, actuelle: Session) {
  const [cles, appareils, codes, journal] = await p.base.batch<never>([
    r(p, 'SELECT id, nom, creeLe, utiliseeLe FROM cles ORDER BY creeLe'), r(p, 'SELECT id, appareil, creeLe, vueLe FROM sessions WHERE expireLe > ? ORDER BY vueLe DESC', le(p)),
    r(p, 'SELECT count(*) AS n FROM codes WHERE utiliseLe IS NULL'), r(p, 'SELECT id, action, detail, le FROM journal ORDER BY le DESC LIMIT 30'),
  ]) as unknown as [{ results: LigneCle[] }, { results: Session[] }, { results: { n: number }[] }, { results: { id: string; action: string; detail: string | null; le: number }[] }];
  return {
    cles: cles.results.map((k) => ({ ...k, creeLe: date(k.creeLe), utiliseeLe: date(k.utiliseeLe) })),
    appareils: appareils.results.map((a) => ({ id: a.id, appareil: a.appareil, creeLe: date(a.creeLe), vueLe: date(a.vueLe), actuel: a.id === actuelle.id })),
    codesRestants: codes.results[0]!.n,
    journal: journal.results.map((j) => ({ ...j, le: date(j.le) })),
  };
}

/** Chaque nuit : ce qui a expiré ne sert plus à rien. */
export const entretenir = (p: Porte) => p.base.batch([
  r(p, 'DELETE FROM sessions WHERE expireLe <= ?', le(p)), r(p, 'DELETE FROM defis WHERE expireLe <= ?', le(p)), r(p, 'DELETE FROM journal WHERE le <= ?', le(p) - JOURNAL_GARDE),
]);
