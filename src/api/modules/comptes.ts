import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type AuthenticatorTransport, type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Base, Contexte, Transaction } from '../base.ts';
import { aleatoire, base64url, depuisBase64url, empreinte, lireSigne, memeSecret, normaliserCode, nouveauCodeSecours, signer } from '../crypto.ts';
import { ErreurApi } from '../erreurs.ts';
import { noter } from '../journal.ts';
import { clesAcces, codesSecours, compte, defisUtilises, sessions } from '../schema.ts';

const MINUTE = 60_000, JOUR = 1440 * MINUTE;
const DUREE_DEFI = 5 * MINUTE;
export const DUREE_SESSION = 90 * JOUR;
const DUREE_PREUVE = 10 * MINUTE;
const NOMBRE_CODES = 10;

type Usage = 'installation' | 'ajout' | 'connexion';
interface Defi { d: string; u: Usage; x: number; i?: string }
export type Session = typeof sessions.$inferSelect;

const rpID = (c: Contexte) => new URL(c.config.origine).hostname;

/* ---- Défis : signés et gardés par le navigateur, donc aucune écriture avant une preuve valide. ---- */

const nouveauDefi = (c: Contexte, d: string, u: Usage, i?: string) =>
  signer(c.config.secretSession, { d, u, x: c.maintenant().getTime() + DUREE_DEFI, i } satisfies Defi);

async function lireDefi(c: Contexte, jeton: string | undefined, usage: Usage): Promise<Defi> {
  const d = jeton ? await lireSigne<Defi>(c.config.secretSession, jeton) : null;
  if (!d || d.u !== usage || d.x < c.maintenant().getTime()) throw new ErreurApi(400, 'defi_expire', 'La demande a expiré. Recommencez.');
  return d;
}

/** Un défi accepté ne peut pas resservir. */
async function consommer(tx: Transaction, d: Defi) {
  const r = await tx.insert(defisUtilises).values({ empreinte: await empreinte(d.d), expireLe: new Date(d.x) }).onConflictDoNothing().returning();
  if (!r.length) throw new ErreurApi(400, 'defi_expire', 'La demande a déjà servi. Recommencez.');
}

/* ---- Compte et clés d'accès ---- */

export async function lireCompte(base: Base) {
  const [l] = await base.select().from(compte).where(eq(compte.id, 1));
  return l ?? null;
}

async function verifierInstallation(c: Contexte, code: string) {
  if (await lireCompte(c.base)) throw new ErreurApi(409, 'deja_installe', 'Le compte existe déjà.');
  if (!(await memeSecret(code.trim(), c.config.codeInstallation))) throw new ErreurApi(403, 'code_invalide', "Ce code d'installation n'est pas valable.");
}

export async function optionsInstallation(c: Contexte, code: string, nom: string) {
  await verifierInstallation(c, code);
  const identifiant = aleatoire(32);
  const options = await generateRegistrationOptions({
    rpName: 'Siloto', rpID: rpID(c), userName: nom, userDisplayName: nom, userID: depuisBase64url(identifiant), attestationType: 'none',
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  return { options, defi: await nouveauDefi(c, options.challenge, 'installation', identifiant) };
}

async function verifierEnregistrement(c: Contexte, reponse: RegistrationResponseJSON, defi: Defi) {
  const v = await verifyRegistrationResponse({
    response: reponse, expectedChallenge: defi.d, expectedOrigin: c.config.origine, expectedRPID: rpID(c), requireUserVerification: true,
  }).catch(() => null);
  if (!v?.verified || !v.registrationInfo) throw new ErreurApi(400, 'cle_refusee', "La clé d'accès n'a pas pu être vérifiée.");
  const k = v.registrationInfo.credential;
  return { id: k.id, clePublique: base64url(k.publicKey), compteur: k.counter, transports: (k.transports ?? []) as string[] };
}

export async function installer(c: Contexte, e: { code: string; nom: string; reponse: RegistrationResponseJSON; jeton?: string; appareil: string }) {
  await verifierInstallation(c, e.code);
  const defi = await lireDefi(c, e.jeton, 'installation');
  const cle = await verifierEnregistrement(c, e.reponse, defi);
  const le = c.maintenant();
  return c.base.transaction(async (tx) => {
    await consommer(tx, defi);
    const cree = await tx.insert(compte).values({ id: 1, nom: e.nom, identifiantWebauthn: defi.i!, creeLe: le }).onConflictDoNothing().returning();
    if (!cree.length) throw new ErreurApi(409, 'deja_installe', 'Le compte existe déjà.');
    await tx.insert(clesAcces).values({ ...cle, nom: e.appareil, creeLe: le });
    await noter(tx, le, 'compte.cree', e.appareil);
    return { codes: await renouvelerCodes(tx), ...(await ouvrirSession(tx, le, e.appareil)) };
  });
}

export async function optionsAjout(c: Contexte) {
  const moi = await lireCompte(c.base);
  if (!moi) throw new ErreurApi(409, 'non_installe', "Le compte n'existe pas encore.");
  const cles = await c.base.select().from(clesAcces);
  const options = await generateRegistrationOptions({
    rpName: 'Siloto', rpID: rpID(c), userName: moi.nom, userDisplayName: moi.nom, userID: depuisBase64url(moi.identifiantWebauthn), attestationType: 'none',
    excludeCredentials: cles.map((k) => ({ id: k.id, transports: k.transports as AuthenticatorTransport[] })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  return { options, defi: await nouveauDefi(c, options.challenge, 'ajout') };
}

export async function ajouterCle(c: Contexte, e: { nom: string; reponse: RegistrationResponseJSON; jeton?: string }) {
  const defi = await lireDefi(c, e.jeton, 'ajout');
  const cle = await verifierEnregistrement(c, e.reponse, defi);
  await c.base.transaction(async (tx) => {
    await consommer(tx, defi);
    const r = await tx.insert(clesAcces).values({ ...cle, nom: e.nom, creeLe: c.maintenant() }).onConflictDoNothing().returning();
    if (!r.length) throw new ErreurApi(409, 'cle_connue', "Cette clé d'accès est déjà enregistrée.");
    await noter(tx, c.maintenant(), 'cle.ajoutee', e.nom);
  });
}

export async function supprimerCle(c: Contexte, id: string) {
  await c.base.transaction(async (tx) => {
    // La ligne du compte sert de verrou : deux suppressions simultanées ne peuvent pas retirer les deux dernières clés.
    await tx.select().from(compte).where(eq(compte.id, 1)).for('update');
    const cles = await tx.select().from(clesAcces);
    const cible = cles.find((k) => k.id === id);
    if (!cible) throw new ErreurApi(404, 'introuvable', "Cette clé d'accès n'existe plus.");
    if (cles.length === 1) throw new ErreurApi(409, 'derniere_cle', "C'est votre seule clé d'accès. Ajoutez-en une autre avant de la supprimer.");
    await tx.delete(clesAcces).where(eq(clesAcces.id, id));
    await noter(tx, c.maintenant(), 'cle.supprimee', cible.nom);
  });
}

/* ---- Connexion ---- */

export async function optionsConnexion(c: Contexte) {
  const options = await generateAuthenticationOptions({ rpID: rpID(c), userVerification: 'required' });
  return { options, defi: await nouveauDefi(c, options.challenge, 'connexion') };
}

/** Avec une session ouverte, renouvelle seulement la preuve d'identité ; sinon ouvre une session. */
export async function connecter(c: Contexte, e: { reponse: AuthenticationResponseJSON; jeton?: string; appareil: string; session: Session | null }) {
  const defi = await lireDefi(c, e.jeton, 'connexion');
  const refus = new ErreurApi(401, 'cle_refusee', "Cette clé d'accès n'est pas reconnue.");
  const [k] = await c.base.select().from(clesAcces).where(eq(clesAcces.id, e.reponse.id));
  if (!k) throw refus;
  const v = await verifyAuthenticationResponse({
    response: e.reponse, expectedChallenge: defi.d, expectedOrigin: c.config.origine, expectedRPID: rpID(c), requireUserVerification: true,
    credential: { id: k.id, publicKey: depuisBase64url(k.clePublique), counter: k.compteur, transports: k.transports as AuthenticatorTransport[] },
  }).catch(() => null);
  if (!v?.verified) throw refus;
  const le = c.maintenant();
  return c.base.transaction(async (tx) => {
    await consommer(tx, defi);
    await tx.update(clesAcces).set({ compteur: v.authenticationInfo.newCounter, utiliseeLe: le }).where(eq(clesAcces.id, k.id));
    if (e.session) {
      await tx.update(sessions).set({ prouveeLe: le }).where(eq(sessions.id, e.session.id));
      return null;
    }
    await noter(tx, le, 'connexion.cle', e.appareil);
    return ouvrirSession(tx, le, e.appareil);
  });
}

export async function connecterParCode(c: Contexte, code: string, appareil: string) {
  const le = c.maintenant();
  const e = await empreinte(normaliserCode(code));
  return c.base.transaction(async (tx) => {
    const r = await tx.update(codesSecours).set({ utiliseLe: le }).where(and(eq(codesSecours.empreinte, e), isNull(codesSecours.utiliseLe))).returning();
    if (!r.length) throw new ErreurApi(401, 'code_invalide', "Ce code de secours n'est pas valable ou a déjà servi.");
    await noter(tx, le, 'connexion.secours', appareil);
    return ouvrirSession(tx, le, appareil);
  });
}

async function renouvelerCodes(tx: Transaction): Promise<string[]> {
  const codes = Array.from({ length: NOMBRE_CODES }, nouveauCodeSecours);
  await tx.delete(codesSecours);
  await tx.insert(codesSecours).values(await Promise.all(codes.map(async (x) => ({ empreinte: await empreinte(normaliserCode(x)) }))));
  return codes;
}

export async function nouveauxCodes(c: Contexte) {
  return c.base.transaction(async (tx) => {
    const codes = await renouvelerCodes(tx);
    await noter(tx, c.maintenant(), 'codes.renouveles');
    return codes;
  });
}

/* ---- Sessions ---- */

async function ouvrirSession(tx: Transaction, le: Date, appareil: string) {
  const jeton = aleatoire(32);
  await tx.insert(sessions).values({
    id: crypto.randomUUID(), empreinte: await empreinte(jeton), appareil, creeLe: le, vueLe: le, prouveeLe: le, expireLe: new Date(le.getTime() + DUREE_SESSION),
  });
  return { jeton };
}

export async function lireSession(c: Contexte, jeton: string | undefined): Promise<Session | null> {
  if (!jeton) return null;
  const le = c.maintenant();
  const [s] = await c.base.select().from(sessions).where(and(eq(sessions.empreinte, await empreinte(jeton)), gt(sessions.expireLe, le)));
  if (!s) return null;
  if (le.getTime() - s.vueLe.getTime() > 60 * MINUTE) {
    await c.base.update(sessions).set({ vueLe: le, expireLe: new Date(le.getTime() + DUREE_SESSION) }).where(eq(sessions.id, s.id));
  }
  return s;
}

export const preuveRecente = (c: Contexte, s: Session) => c.maintenant().getTime() - s.prouveeLe.getTime() < DUREE_PREUVE;

export async function fermerSession(c: Contexte, id: string, action: 'deconnexion' | 'appareil.deconnecte') {
  const [s] = await c.base.delete(sessions).where(eq(sessions.id, id)).returning();
  if (!s) throw new ErreurApi(404, 'introuvable', "Cet appareil n'est plus connecté.");
  await noter(c.base, c.maintenant(), action, s.appareil);
}
