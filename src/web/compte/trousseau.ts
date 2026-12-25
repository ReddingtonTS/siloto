import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import type { BaseLocale } from '../base-locale.ts';
import { cle as cleDePhrase } from '../derivation.ts';
import { cleOuverte, LIGNE_CLE_COMPTE, LIGNE_VERROU_COMPTE } from '../verrou/chiffrement.ts';

/**
 * La clé du compte chiffre tout ce qui part en ligne. Elle naît sur le premier appareil. Le serveur ne la reçoit que chiffrée :
 * par le mot de passe, et par chaque code de secours. Sans l'un d'eux, ou un appareil déjà relié, personne ne peut lire les données.
 */
type Octets = Uint8Array<ArrayBuffer>;
export interface CleCompte { id: string; octets: Octets }
export interface Trousseau { id: string; enveloppe: string }

const ITERATIONS = 600_000, enc = new TextEncoder(), dec = new TextDecoder();
const hasard = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export function versBase64(o: Uint8Array): string {
  let t = '';
  // Par morceaux : trop d'arguments d'un coup feraient échouer un gros envoi.
  for (let i = 0; i < o.length; i += 32_768) t += String.fromCharCode(...o.subarray(i, i + 32_768));
  return btoa(t);
}
export const depuisBase64 = (t: string): Octets => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const versBase64url = (o: Uint8Array) => versBase64(o).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const nouvelleCle = (): CleCompte => ({ id: crypto.randomUUID(), octets: hasard(32) });

/** Le cadre lie l'enveloppe à sa clé : l'une ne peut pas être échangée contre une autre. */
const cadre = (id: string) => enc.encode(`siloto-compte:${id}`);

/* ---- Mot de passe ---- */

/** 4 octets pour les tours, 16 pour le sel, 12 pour l'amorce, puis la clé chiffrée. */
export async function envelopper(c: CleCompte, motDePasse: string): Promise<Trousseau> {
  const sel = hasard(16), iv = hasard(12), tours = new Uint8Array(4);
  new DataView(tours.buffer).setUint32(0, ITERATIONS);
  const chiffre = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: cadre(c.id) }, await cleDePhrase(motDePasse, sel, ITERATIONS), c.octets);
  return { id: c.id, enveloppe: versBase64(new Uint8Array([...tours, ...sel, ...iv, ...new Uint8Array(chiffre)])) };
}
export async function deballer(t: Trousseau, motDePasse: string): Promise<CleCompte> {
  const o = depuisBase64(t.enveloppe), tours = new DataView(o.buffer).getUint32(0);
  // Un serveur malhonnête ne doit pas pouvoir affaiblir le calcul.
  if (tours < ITERATIONS || tours > 10 * ITERATIONS) throw new Error('Enveloppe inattendue.');
  return { id: t.id, octets: new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o.slice(20, 32), additionalData: cadre(t.id) }, await cleDePhrase(motDePasse, o.slice(4, 20), tours), o.slice(32))) };
}

/* ---- Codes de secours ---- */

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', LONGUEUR = 25; // sans 0, 1, I, L et O, faciles à confondre
/** 25 caractères, environ 123 bits. Les codes d'avant en ont 20 et n'ouvrent que la connexion. */
export function nouveauCode(): string {
  let c = '';
  while (c.length < LONGUEUR) { const o = hasard(1)[0]!; if (o < ALPHABET.length * 8) c += ALPHABET[o % ALPHABET.length]; }
  return c.match(/.{5}/g)!.join('-');
}
const normaliser = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const rendLesDonnees = (c: string) => normaliser(c).length === LONGUEUR;
/** Deux secrets indépendants tirés du code : l'un prouve l'identité au serveur, l'autre reste ici et ouvre la clé. */
async function tirer(code: string, usage: 'preuve' | 'cle') {
  const brute = await crypto.subtle.importKey('raw', enc.encode(normaliser(code)), 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('siloto-code'), info: enc.encode(usage) }, brute, 256));
}
export const preuveDuCode = async (code: string) => versBase64url(await tirer(code, 'preuve'));
export async function enveloppeDuCode(c: CleCompte, code: string) {
  const n = hasard(24);
  return versBase64(new Uint8Array([...n, ...xchacha20poly1305(await tirer(code, 'cle'), n, cadre(c.id)).encrypt(c.octets)]));
}
export async function deballerAvecCode(t: Trousseau, code: string): Promise<CleCompte> {
  const o = depuisBase64(t.enveloppe);
  return { id: t.id, octets: new Uint8Array(xchacha20poly1305(await tirer(code, 'cle'), o.subarray(0, 24), cadre(t.id)).decrypt(o.subarray(24))) };
}

/* ---- Sur l'appareil ---- */

/** La clé du compte, rangée dans la base chiffrée de l'appareil. */
export async function lireCleCompte(b: BaseLocale): Promise<CleCompte | null> {
  const v = (await b.meta.get(LIGNE_CLE_COMPTE))?.valeur as { id: string; cle: string } | undefined;
  return v ? { id: v.id, octets: depuisBase64(v.cle) } : null;
}
/** Range la clé, et l'inverse aussi : la clé de l'appareil, chiffrée par celle du compte. Un mot de passe changé ailleurs ouvre donc aussi cet appareil. */
export async function garderCleCompte(b: BaseLocale, c: CleCompte) {
  const ici = cleOuverte();
  if (!ici) throw new Error('Siloto est verrouillé.');
  const n = hasard(24), donnees = new Uint8Array(xchacha20poly1305(c.octets, n, enc.encode('siloto-appareil')).encrypt(ici)), ancienne = await lireCleCompte(b);
  await b.transaction('rw', b.meta, b.synchro!, async () => {
    // Une autre clé : ce compte est reparti de zéro en ligne. Tout ce qui est ici devra y être renvoyé.
    if (ancienne?.id !== c.id) { await b.synchro!.clear(); await b.meta.delete('curseur'); }
    await b.meta.bulkPut([{ cle: LIGNE_CLE_COMPTE, valeur: { id: c.id, cle: versBase64(c.octets) } }, { cle: LIGNE_VERROU_COMPTE, valeur: { nonce: n, donnees } }]);
  });
}
/** La clé de l'appareil, retrouvée grâce à celle du compte. */
export async function cleAppareil(b: BaseLocale, c: CleCompte): Promise<Uint8Array | null> {
  const v = (await b.meta.get(LIGNE_VERROU_COMPTE))?.valeur as { nonce: Uint8Array; donnees: Uint8Array } | undefined;
  try { return v ? xchacha20poly1305(c.octets, v.nonce, enc.encode('siloto-appareil')).decrypt(v.donnees) : null; } catch { return null; }
}

/* ---- Ce qui part en ligne ---- */

/**
 * Clé des rappels, tirée de celle du compte et réservée à cet usage. Elle peut attendre hors de la base chiffrée, pour servir quand Siloto est fermé :
 * elle ne permet ni de retrouver la clé du compte, ni de lire une fiche.
 */
export async function cleDesRappels(c: CleCompte): Promise<CryptoKey> {
  const brute = await crypto.subtle.importKey('raw', c.octets, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('rappels') }, brute, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** 12 octets d'amorce, puis le texte chiffré. Sa longueur est arrondie, et il est lié au nom du rappel. */
export async function fermerRappel(cle: CryptoKey, nom: string, v: unknown): Promise<string> {
  const o = enc.encode(JSON.stringify(v)), plein = new Uint8Array(Math.ceil(o.length / 512) * 512).fill(32), iv = hasard(12);
  plein.set(o);
  return versBase64(new Uint8Array([...iv, ...new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(nom) }, cle, plein))]));
}

/** Chiffre et déchiffre pour le compte. Le nom d'un objet en ligne ne dit ni son type, ni sa date : il est tiré de la clé. */
export async function outilsCompte(c: CleCompte) {
  const brute = await crypto.subtle.importKey('raw', c.octets, 'HKDF', false, ['deriveBits']);
  const sous = async (info: string) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, brute, 256));
  const noms = await crypto.subtle.importKey('raw', await sous('noms'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), contenus = await sous('contenus');
  const chiffrer = (cle: string, o: Uint8Array) => { const n = hasard(24), r = new Uint8Array(24 + o.length + 16); r.set(n); xchacha20poly1305(contenus, n, enc.encode(cle)).encrypt(o, r.subarray(24)); return versBase64(r); };
  const dechiffrer = (cle: string, t: string) => { const o = depuisBase64(t); return xchacha20poly1305(contenus, o.subarray(0, 24), enc.encode(cle)).decrypt(o.subarray(24)) as Octets; };
  return {
    nommer: async (id: string) => versBase64url(new Uint8Array(await crypto.subtle.sign('HMAC', noms, enc.encode(id))).subarray(0, 16)),
    chiffrer, dechiffrer,
    /** La longueur est arrondie : elle en dit moins sur le contenu. */
    chiffrerObjet: (cle: string, v: unknown) => { const o = enc.encode(JSON.stringify(v)), plein = new Uint8Array(Math.ceil((o.length + 1) / 256) * 256).fill(32); plein.set(o); return chiffrer(cle, plein); },
    dechiffrerObjet: (cle: string, t: string) => JSON.parse(dec.decode(dechiffrer(cle, t))) as unknown,
  };
}
export type Outils = Awaited<ReturnType<typeof outilsCompte>>;
