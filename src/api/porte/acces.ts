import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { aleatoire, empreinte, memeSecret, normaliserCode, nouveauCodeSecours } from '../crypto.ts';
import { ErreurApi } from '../erreurs.ts';
import { lireTrousseau, remplacerTrousseau } from './coffre.ts';
import { oublierInutiles } from './rappels.ts';
import { lireDefi, optionsCreation, verifierConnexion, verifierEnregistrement, type Cadre, type Cle, type Defi } from '../modules/webauthn.ts';

/** Ce que Siloto utilise de D1, la base de Cloudflare. Un `batch` est une transaction : tout passe, ou rien. */
export interface Requete { bind(...v: unknown[]): Requete; first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> }
export interface BaseAcces { prepare(sql: string): Requete; batch<T = unknown>(r: Requete[]): Promise<{ results: T[] }[]> }
export interface Porte extends Cadre { base: BaseAcces }

const MINUTE = 60_000, JOUR = 1440 * MINUTE;
export const DUREE_SESSION = 90 * JOUR;
const DUREE_PREUVE = 10 * MINUTE, JOURNAL_GARDE = 90 * JOUR, NOMBRE_CODES = 10, DUREE_INVITATION = 2 * JOUR;
/** Au dixième échec depuis une même provenance, plus aucun essai n'est examiné avant la fin du quart d'heure. */
export const ESSAIS_MAX = 10;
const DUREE_ESSAIS = 15 * MINUTE;
/** Le compte principal invite et retire l'autre. Aucun troisième numéro n'existe, dans la base non plus. */
const PRINCIPAL = 1, INVITE = 2;
/** Nom que l'appareil range avec la clé d'accès. Le prénom reste sur l'appareil : le serveur ne le demande jamais. */
const nommer = (compte: number) => (compte === PRINCIPAL ? 'Siloto, compte principal' : 'Siloto, second compte');

export interface Compte { id: number; identifiant: string; creeLe: number }
export interface Session { id: string; compte: number; appareil: string; creeLe: number; vueLe: number; prouveeLe: number; expireLe: number }
type LigneCle = Omit<Cle, 'transports'> & { compte: number; transports: string; nom: string; creeLe: number; utiliseeLe: number | null };

const le = (p: Porte) => p.maintenant().getTime();
const r = (p: Porte, sql: string, ...v: unknown[]) => p.base.prepare(sql).bind(...v);
const lireCle = (l: LigneCle): Cle => ({ id: l.id, clePublique: l.clePublique, compteur: l.compteur, transports: JSON.parse(l.transports) as string[] });

const noter = (p: Porte, compte: number, action: string, detail: string | null = null) => r(p, 'INSERT INTO journal (id, compte, action, detail, le) VALUES (?, ?, ?, ?, ?)', crypto.randomUUID(), compte, action, detail, le(p));
const ajouter = (p: Porte, compte: number, k: Cle, nom: string) => r(p, 'INSERT INTO cles (id, compte, clePublique, compteur, transports, nom, creeLe) VALUES (?, ?, ?, ?, ?, ?, ?)', k.id, compte, k.clePublique, k.compteur, JSON.stringify(k.transports), nom, le(p));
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

async function ouvrirSession(p: Porte, compte: number, appareil: string, cle: string | null) {
  const jeton = aleatoire(32), t = le(p);
  return { jeton, requete: r(p, 'INSERT INTO sessions (id, compte, cle, empreinte, appareil, creeLe, vueLe, prouveeLe, expireLe) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', crypto.randomUUID(), compte, cle, await empreinte(jeton), appareil, t, t, t, t + DUREE_SESSION) };
}

async function renouvelerCodes(p: Porte, compte: number) {
  const codes = Array.from({ length: NOMBRE_CODES }, nouveauCodeSecours);
  const requetes = await Promise.all(codes.map(async (c) => r(p, 'INSERT INTO codes (empreinte, compte) VALUES (?, ?)', await empreinte(normaliserCode(c)), compte)));
  return { codes, requetes: [r(p, 'DELETE FROM codes WHERE compte = ?', compte), ...requetes] };
}

/* ---- Compte et clés d'accès ---- */

export const lireCompte = (p: Porte, id: number) => r(p, 'SELECT * FROM comptes WHERE id = ?', id).first<Compte>();
export const estInstalle = async (p: Porte) => (await lireCompte(p, PRINCIPAL)) !== null;

const placePrise = () => new ErreurApi(409, 'deja_installe', 'Ce compte existe déjà.');
/** Le code d'installation ne crée que le compte principal, l'invitation que le second. Sans l'un des deux, personne ne s'inscrit. */
async function placeOuverte(p: Porte, code: string): Promise<number> {
  if (!(await estInstalle(p))) {
    if (await memeSecret(code.trim(), p.config.codeInstallation)) return PRINCIPAL;
  } else if (await r(p, 'SELECT id FROM invitations WHERE empreinte = ? AND expireLe > ?', await empreinte(normaliserCode(code)), le(p)).first()) return INVITE;
  throw new ErreurApi(403, 'code_invalide', "Ce code n'est pas valable ou a expiré.");
}

export async function optionsInstallation(p: Porte, code: string) {
  return optionsCreation(p, 'installation', nommer(await placeOuverte(p, code)), aleatoire(32));
}

export async function installer(p: Porte, e: { code: string; reponse: RegistrationResponseJSON; jeton?: string; appareil: string }) {
  const compte = await placeOuverte(p, e.code);
  const defi = await lireDefi(p, e.jeton, 'installation'), cle = await verifierEnregistrement(p, e.reponse, defi);
  const s = await ouvrirSession(p, compte, e.appareil, cle.id), c = await renouvelerCodes(p, compte);
  await ensemble(p, [
    await consommer(p, defi),
    r(p, 'INSERT INTO comptes (id, identifiant, creeLe) VALUES (?, ?, ?)', compte, defi.i, le(p)),
    r(p, 'DELETE FROM invitations WHERE id = ?', compte),
    ajouter(p, compte, cle, e.appareil), ...c.requetes, s.requete, noter(p, compte, 'compte.cree', e.appareil),
    ...(compte === INVITE ? [noter(p, PRINCIPAL, 'invitation.acceptee')] : []),
  ], { comptes: placePrise(), cles: new ErreurApi(409, 'cle_connue', "Cette clé d'accès est déjà enregistrée.") });
  return { codes: c.codes, jeton: s.jeton };
}

/* ---- Mot de passe ---- */

/** Sel public, le même pour tous les appareils : sans lui, un nouvel appareil ne pourrait pas tirer la même clé du mot de passe. */
export const lireSel = async (p: Porte) => (await r(p, 'SELECT valeur FROM sel WHERE id = 1').first<{ valeur: string }>())?.valeur ?? null;
export const aMotDePasse = async (p: Porte, compte: number) => (await r(p, 'SELECT compte FROM motsdepasse WHERE compte = ?', compte).first()) !== null;
const poser = async (p: Porte, compte: number, preuve: string) => r(p, 'INSERT INTO motsdepasse (compte, empreinte, modifieLe) VALUES (?1, ?2, ?3) ON CONFLICT (compte) DO UPDATE SET empreinte = ?2, modifieLe = ?3', compte, await empreinte(preuve), le(p));
/** Deux comptes ne peuvent pas avoir le même : c'est lui qui dit lequel s'ouvre. */
const dejaPris = { motsdepasse: new ErreurApi(409, 'mot_de_passe_refuse', 'Ce mot de passe ne peut pas être utilisé. Choisissez-en un autre.') };

export async function installerParMotDePasse(p: Porte, e: { code: string; preuve: string; appareil: string }) {
  const compte = await placeOuverte(p, e.code), s = await ouvrirSession(p, compte, e.appareil, null);
  await ensemble(p, [
    r(p, 'INSERT INTO comptes (id, identifiant, creeLe) VALUES (?, ?, ?)', compte, aleatoire(32), le(p)),
    r(p, 'DELETE FROM invitations WHERE id = ?', compte),
    await poser(p, compte, e.preuve), s.requete, noter(p, compte, 'compte.cree', e.appareil),
    ...(compte === INVITE ? [noter(p, PRINCIPAL, 'invitation.acceptee')] : []),
  ], { comptes: placePrise(), ...dejaPris });
  // Les codes de secours viennent ensuite de l'appareil : lui seul peut y enfermer la clé des données.
  return s.jeton;
}

/** Avec une session ouverte, renouvelle seulement la preuve d'identité ; sinon ouvre une session. */
export async function connecterParMotDePasse(p: Porte, e: { preuve: string; appareil: string; session: Session | null }) {
  const m = await r(p, 'SELECT compte FROM motsdepasse WHERE empreinte = ?', await empreinte(e.preuve)).first<{ compte: number }>();
  // Même réponse dans les deux cas : elle ne dit pas que ce mot de passe est celui de l'autre compte.
  if (!m || (e.session && e.session.compte !== m.compte)) throw new ErreurApi(401, 'mot_de_passe_invalide', "Ce mot de passe n'est pas le bon.");
  if (e.session) {
    await r(p, 'UPDATE sessions SET prouveeLe = ? WHERE id = ?', le(p), e.session.id).run();
    return null;
  }
  const s = await ouvrirSession(p, m.compte, e.appareil, null);
  await ensemble(p, [s.requete, noter(p, m.compte, 'connexion.motdepasse', e.appareil)]);
  return s.jeton;
}

/** Le premier mot de passe d'un compte ancien se pose avec la seule session. Ensuite, il faut une preuve récente. */
export async function changerMotDePasse(p: Porte, s: Session, preuve: string, trousseau?: { id: string; enveloppe: string }, recommencer = false) {
  if (!preuveRecente(p, s) && (await aMotDePasse(p, s.compte))) throw new ErreurApi(403, 'preuve_requise', 'Confirmez votre identité pour continuer.');
  // Changer le mot de passe sans la clé rendrait les données en ligne illisibles : il faut l'avoir, ou demander clairement à repartir de zéro.
  const actuel = await lireTrousseau(p, s.compte);
  if (actuel && !recommencer && trousseau?.id !== actuel.id) throw new ErreurApi(409, 'autre_trousseau', 'La clé de ce compte a changé.');
  await ensemble(p, [...(trousseau ? remplacerTrousseau(p, s.compte, trousseau, recommencer) : []), await poser(p, s.compte, preuve), noter(p, s.compte, 'motdepasse.change')], dejaPris);
}

/* ---- Second compte, géré par le compte principal ---- */

const reserve = (s: Session) => { if (s.compte !== PRINCIPAL) throw new ErreurApi(403, 'reserve', 'Seul le compte principal peut faire cela.'); };

/** Une nouvelle invitation remplace la précédente. */
export async function inviter(p: Porte, s: Session) {
  reserve(s);
  if (await lireCompte(p, INVITE)) throw new ErreurApi(409, 'complet', 'Siloto a déjà ses deux comptes.');
  const code = nouveauCodeSecours(), expireLe = le(p) + DUREE_INVITATION;
  await ensemble(p, [r(p, 'INSERT OR REPLACE INTO invitations (id, empreinte, expireLe) VALUES (?, ?, ?)', INVITE, await empreinte(normaliserCode(code)), expireLe), noter(p, s.compte, 'invitation.creee')]);
  return { code, expireLe: date(expireLe) };
}

export async function annulerInvitation(p: Porte, s: Session) {
  reserve(s);
  await ensemble(p, [r(p, 'DELETE FROM invitations'), noter(p, s.compte, 'invitation.annulee')]);
}

/** Retire l'accès en ligne et les données chiffrées qui s'y trouvent. Celles des appareils de cette personne y restent. */
export async function retirerInvite(p: Porte, s: Session) {
  reserve(s);
  await ensemble(p, [...['rappels', 'abonnements', 'sessions', 'cles', 'codes', 'motsdepasse', 'journal', 'objets', 'morceaux', 'trousseaux'].map((t) => r(p, `DELETE FROM ${t} WHERE compte = ?`, INVITE)), r(p, 'DELETE FROM comptes WHERE id = ?', INVITE), noter(p, s.compte, 'compte.retire')]);
}

export async function optionsAjout(p: Porte, compte: number) {
  const moi = await lireCompte(p, compte);
  if (!moi) throw new ErreurApi(409, 'non_installe', "Le compte n'existe pas encore.");
  const { results } = await r(p, 'SELECT * FROM cles WHERE compte = ?', compte).all<LigneCle>();
  return optionsCreation(p, 'ajout', nommer(compte), moi.identifiant, results.map(lireCle));
}

export async function ajouterCle(p: Porte, compte: number, e: { nom: string; reponse: RegistrationResponseJSON; jeton?: string }) {
  const defi = await lireDefi(p, e.jeton, 'ajout'), cle = await verifierEnregistrement(p, e.reponse, defi);
  await ensemble(p, [await consommer(p, defi), ajouter(p, compte, cle, e.nom), noter(p, compte, 'cle.ajoutee', e.nom)], { cles: new ErreurApi(409, 'cle_connue', "Cette clé d'accès est déjà enregistrée.") });
}

/** Une clé supprimée ferme aussi les sessions qu'elle a ouvertes : un appareil perdu ne garde pas son accès. */
export async function supprimerCle(p: Porte, s: Session, id: string) {
  // La condition est dans la suppression : deux demandes simultanées ne peuvent pas retirer les deux dernières clés. Avec un mot de passe, aucune clé n'est nécessaire.
  const cle = await r(p, 'DELETE FROM cles WHERE id = ?1 AND compte = ?2 AND ((SELECT count(*) FROM cles WHERE compte = ?2) > 1 OR EXISTS (SELECT 1 FROM motsdepasse WHERE compte = ?2)) RETURNING nom', id, s.compte).first<{ nom: string }>();
  if (cle) return void (await p.base.batch([r(p, 'DELETE FROM sessions WHERE cle = ? AND compte = ? AND id <> ?', id, s.compte, s.id), noter(p, s.compte, 'cle.supprimee', cle.nom)]));
  if (await r(p, 'SELECT id FROM cles WHERE id = ? AND compte = ?', id, s.compte).first()) throw new ErreurApi(409, 'derniere_cle', "C'est votre seule clé d'accès. Ajoutez-en une autre avant de la supprimer.");
  throw new ErreurApi(404, 'introuvable', "Cette clé d'accès n'existe plus.");
}

/* ---- Tentatives répétées ---- */

/**
 * Compte l'essai avant de l'examiner : des demandes simultanées ne passent donc pas entre deux lectures. Un essai réussi remet à zéro.
 * Une fois la limite atteinte, plus rien n'est écrit : insister n'use pas la base.
 */
export async function limiter<T>(p: Porte, adresse: string, essai: () => Promise<T>): Promise<T> {
  const t = le(p), provenance = await empreinte(`${p.config.secretSession}:${reseau(adresse)}`);
  const l = await r(p, `INSERT INTO tentatives (provenance, nombre, finLe) VALUES (?1, 1, ?2)
    ON CONFLICT (provenance) DO UPDATE SET nombre = CASE WHEN finLe <= ?3 THEN 1 ELSE nombre + 1 END, finLe = CASE WHEN finLe <= ?3 THEN ?2 ELSE finLe END
    WHERE finLe <= ?3 OR nombre < ?4 RETURNING nombre`, provenance, t + DUREE_ESSAIS, t, ESSAIS_MAX).first<{ nombre: number }>();
  if (!l) throw new ErreurApi(429, 'trop_essais', "Trop d'essais. Attendez un quart d'heure, puis recommencez.");
  try {
    const v = await essai();
    await r(p, 'DELETE FROM tentatives WHERE provenance = ?', provenance).run();
    return v;
  } catch (e) {
    if (l.nombre === ESSAIS_MAX && (await estInstalle(p))) await noter(p, PRINCIPAL, 'essais.bloques').run();
    throw e;
  }
}
/** En IPv6, une même ligne dispose d'une infinité d'adresses : seul son réseau (les quatre premiers groupes) compte. */
export function reseau(adresse: string): string {
  if (!adresse.includes(':')) return adresse;
  const [debut = '', fin] = adresse.toLowerCase().split('::'), a = debut.split(':').filter(Boolean), z = fin?.split(':').filter(Boolean) ?? [];
  return [...a, ...Array.from({ length: fin === undefined ? 0 : Math.max(0, 8 - a.length - z.length) }, () => '0'), ...z].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

/* ---- Connexion ---- */

/** Avec une session ouverte, renouvelle seulement la preuve d'identité ; sinon ouvre une session. */
export async function connecter(p: Porte, e: { reponse: AuthenticationResponseJSON; jeton?: string; appareil: string; session: Session | null }) {
  const defi = await lireDefi(p, e.jeton, 'connexion');
  const k = await r(p, 'SELECT * FROM cles WHERE id = ?', e.reponse.id).first<LigneCle>();
  const compteur = k && (await verifierConnexion(p, e.reponse, defi, lireCle(k)));
  if (!k || compteur === null) throw new ErreurApi(401, 'cle_refusee', "Cette clé d'accès n'est pas reconnue.");
  if (e.session && e.session.compte !== k.compte) throw new ErreurApi(403, 'autre_compte', "Cette clé d'accès est celle de l'autre compte.");
  const commun = [await consommer(p, defi), r(p, 'UPDATE cles SET compteur = ?, utiliseeLe = ? WHERE id = ?', compteur, le(p), k.id)];
  if (e.session) {
    await ensemble(p, [...commun, r(p, 'UPDATE sessions SET prouveeLe = ? WHERE id = ?', le(p), e.session.id)]);
    return null;
  }
  const s = await ouvrirSession(p, k.compte, e.appareil, k.id);
  await ensemble(p, [...commun, s.requete, noter(p, k.compte, 'connexion.cle', e.appareil)]);
  return s.jeton;
}

/** `secret` : une preuve tirée du code par l'appareil, ou un code d'avant, tel quel. Le code qui ouvre les données n'arrive donc jamais ici. */
export async function connecterParCode(p: Porte, secret: { code: string } | { preuve: string }, appareil: string) {
  const pris = await r(p, 'UPDATE codes SET utiliseLe = ? WHERE empreinte = ? AND utiliseLe IS NULL RETURNING compte, enveloppe', le(p), await empreinte('preuve' in secret ? secret.preuve : normaliserCode(secret.code))).first<{ compte: number; enveloppe: string | null }>();
  if (!pris) throw new ErreurApi(401, 'code_invalide', "Ce code de secours n'est pas valable ou a déjà servi.");
  const s = await ouvrirSession(p, pris.compte, appareil, null);
  await ensemble(p, [s.requete, noter(p, pris.compte, 'connexion.secours', appareil)]);
  return { jeton: s.jeton, enveloppe: pris.enveloppe };
}

/** Les codes sont créés sur l'appareil. Chacun enferme aussi la clé du compte : il rend les données, pas seulement la connexion. */
export async function poserCodes(p: Porte, compte: number, codes: { preuve: string; enveloppe: string }[]) {
  await ensemble(p, [
    r(p, 'DELETE FROM codes WHERE compte = ?', compte),
    ...(await Promise.all(codes.map(async (c) => r(p, 'INSERT INTO codes (empreinte, compte, enveloppe) VALUES (?, ?, ?)', await empreinte(c.preuve), compte, c.enveloppe)))),
    noter(p, compte, 'codes.renouveles'),
  ]);
}

/* ---- Sessions ---- */

export async function lireSession(p: Porte, jeton: string | undefined): Promise<Session | null> {
  if (!jeton) return null;
  const t = le(p), s = await r(p, 'SELECT * FROM sessions WHERE empreinte = ? AND expireLe > ?', await empreinte(jeton), t).first<Session>();
  if (s && t - s.vueLe > 60 * MINUTE) await r(p, 'UPDATE sessions SET vueLe = ?, expireLe = ? WHERE id = ?', t, t + DUREE_SESSION, s.id).run();
  return s;
}

export const preuveRecente = (p: Porte, s: Session) => le(p) - s.prouveeLe < DUREE_PREUVE;

export async function fermerSession(p: Porte, compte: number, id: string, action: 'deconnexion' | 'appareil.deconnecte') {
  const s = await r(p, 'DELETE FROM sessions WHERE id = ? AND compte = ? RETURNING appareil', id, compte).first<{ appareil: string }>();
  if (!s) throw new ErreurApi(404, 'introuvable', "Cet appareil n'est plus connecté.");
  await noter(p, compte, action, s.appareil).run();
}

const date = (n: number | null) => (n === null ? null : new Date(n).toISOString());

export async function securite(p: Porte, actuelle: Session) {
  const moi = actuelle.compte;
  const motDePasse = await aMotDePasse(p, moi);
  const [cles, appareils, codes, journal, invites, invitations] = await p.base.batch<never>([
    r(p, 'SELECT id, nom, creeLe, utiliseeLe FROM cles WHERE compte = ? ORDER BY creeLe', moi), r(p, 'SELECT id, appareil, creeLe, vueLe FROM sessions WHERE compte = ? AND expireLe > ? ORDER BY vueLe DESC', moi, le(p)),
    r(p, 'SELECT count(*) AS n, count(enveloppe) AS complets FROM codes WHERE compte = ? AND utiliseLe IS NULL', moi), r(p, 'SELECT id, action, detail, le FROM journal WHERE compte = ? ORDER BY le DESC LIMIT 30', moi),
    r(p, 'SELECT creeLe FROM comptes WHERE id = ?', INVITE), r(p, 'SELECT expireLe FROM invitations WHERE expireLe > ?', le(p)),
  ]) as unknown as [{ results: LigneCle[] }, { results: Session[] }, { results: { n: number; complets: number }[] }, { results: { id: string; action: string; detail: string | null; le: number }[] }, { results: { creeLe: number }[] }, { results: { expireLe: number }[] }];
  const invite = invites.results[0], invitation = invitations.results[0];
  return {
    cles: cles.results.map((k) => ({ ...k, creeLe: date(k.creeLe), utiliseeLe: date(k.utiliseeLe) })),
    appareils: appareils.results.map((a) => ({ id: a.id, appareil: a.appareil, creeLe: date(a.creeLe), vueLe: date(a.vueLe), actuel: a.id === actuelle.id })),
    motDePasse,
    codesRestants: codes.results[0]!.n, codesComplets: codes.results[0]!.complets,
    journal: journal.results.map((j) => ({ ...j, le: date(j.le) })),
    // Le compte invité ne voit rien de l'autre, et le principal voit seulement que le second compte existe.
    ...(moi === PRINCIPAL ? { second: { compte: invite ? { creeLe: date(invite.creeLe) } : null, invitationJusquA: invitation ? date(invitation.expireLe) : null } } : {}),
  };
}

/** Chaque nuit : ce qui a expiré ne sert plus à rien. */
export const entretenir = (p: Porte) => p.base.batch([
  r(p, 'DELETE FROM sessions WHERE expireLe <= ?', le(p)), r(p, 'DELETE FROM defis WHERE expireLe <= ?', le(p)),
  r(p, 'DELETE FROM invitations WHERE expireLe <= ?', le(p)), r(p, 'DELETE FROM tentatives WHERE finLe <= ?', le(p)), r(p, 'DELETE FROM journal WHERE le <= ?', le(p) - JOURNAL_GARDE),
  // Après les sessions : un appareil oublié n'a plus à être prévenu.
  oublierInutiles(p),
]);
