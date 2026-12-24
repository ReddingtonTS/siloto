import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type AuthenticatorTransport, type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { Contexte } from '../base.ts';
import { base64url, depuisBase64url, lireSigne, signer } from '../crypto.ts';
import { ErreurApi } from '../erreurs.ts';

const DUREE_DEFI = 5 * 60_000;

/** Ce que la preuve par clé d'accès demande, quelle que soit la base. */
export type Cadre = Pick<Contexte, 'config' | 'maintenant'>;
type Usage = 'installation' | 'ajout' | 'connexion';
export interface Defi { d: string; u: Usage; x: number; i?: string }
export interface Cle { id: string; clePublique: string; compteur: number; transports: string[] }

const rpID = (c: Cadre) => new URL(c.config.origine).hostname;

/* ---- Défis : signés et gardés par le navigateur, donc aucune écriture avant une preuve valide. ---- */

const nouveauDefi = (c: Cadre, d: string, u: Usage, i?: string) =>
  signer(c.config.secretSession, { d, u, x: c.maintenant().getTime() + DUREE_DEFI, i } satisfies Defi);

export async function lireDefi(c: Cadre, jeton: string | undefined, usage: Usage): Promise<Defi> {
  const d = jeton ? await lireSigne<Defi>(c.config.secretSession, jeton) : null;
  if (!d || d.u !== usage || d.x < c.maintenant().getTime()) throw new ErreurApi(400, 'defi_expire', 'La demande a expiré. Recommencez.');
  return d;
}

/* ---- Clés d'accès ---- */

/** `identifiant` : gardé dans le défi à l'installation, car le compte n'existe pas encore. */
export async function optionsCreation(c: Cadre, usage: 'installation' | 'ajout', nom: string, identifiant: string, connues: Pick<Cle, 'id' | 'transports'>[] = []) {
  const options = await generateRegistrationOptions({
    rpName: 'Siloto', rpID: rpID(c), userName: nom, userDisplayName: nom, userID: depuisBase64url(identifiant), attestationType: 'none',
    excludeCredentials: connues.map((k) => ({ id: k.id, transports: k.transports as AuthenticatorTransport[] })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  return { options, defi: await nouveauDefi(c, options.challenge, usage, usage === 'installation' ? identifiant : undefined) };
}

export async function verifierEnregistrement(c: Cadre, reponse: RegistrationResponseJSON, defi: Defi): Promise<Cle> {
  const v = await verifyRegistrationResponse({
    response: reponse, expectedChallenge: defi.d, expectedOrigin: c.config.origine, expectedRPID: rpID(c), requireUserVerification: true,
  }).catch(() => null);
  if (!v?.verified || !v.registrationInfo) throw new ErreurApi(400, 'cle_refusee', "La clé d'accès n'a pas pu être vérifiée.");
  const k = v.registrationInfo.credential;
  return { id: k.id, clePublique: base64url(k.publicKey), compteur: k.counter, transports: (k.transports ?? []) as string[] };
}

export async function optionsConnexion(c: Cadre) {
  const options = await generateAuthenticationOptions({ rpID: rpID(c), userVerification: 'required' });
  return { options, defi: await nouveauDefi(c, options.challenge, 'connexion') };
}

/** Nouveau compteur de la clé, ou `null` si la preuve n'est pas valable. */
export async function verifierConnexion(c: Cadre, reponse: AuthenticationResponseJSON, defi: Defi, k: Cle): Promise<number | null> {
  const v = await verifyAuthenticationResponse({
    response: reponse, expectedChallenge: defi.d, expectedOrigin: c.config.origine, expectedRPID: rpID(c), requireUserVerification: true,
    credential: { id: k.id, publicKey: depuisBase64url(k.clePublique), counter: k.compteur, transports: k.transports as AuthenticatorTransport[] },
  }).catch(() => null);
  return v?.verified ? v.authenticationInfo.newCounter : null;
}
