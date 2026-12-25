import { base64url, depuisBase64url } from '../crypto.ts';

/**
 * Envoi d'une notification à un appareil par le service de son navigateur (Google, Apple, Microsoft ou Mozilla).
 * Le contenu est chiffré pour cet appareil (RFC 8291) et l'envoi signé (RFC 8292). Ni compte, ni abonnement, ni bibliothèque.
 */
type Octets = Uint8Array<ArrayBuffer>;
export interface Abonnement { adresse: string; cle: string; secret: string }
export interface Signature { publique: string; privee: string }

const enc = new TextEncoder(), P256 = { name: 'ECDH', namedCurve: 'P-256' } as const, ES256 = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const coller = (...l: Uint8Array[]): Octets => { const r = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { r.set(x, i); i += x.length; } return r; };

/** Seuls les services des navigateurs connus : une adresse choisie par un appareil ne doit pas mener la porte ailleurs. */
const SERVICES = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com|([\w-]+\.)*push\.services\.mozilla\.com)$/;
export function adresseAcceptee(a: string): boolean {
  try { const u = new URL(a); return u.protocol === 'https:' && !u.port && !u.username && !u.password && SERVICES.test(u.hostname); } catch { return false; }
}

export async function nouvelleSignature(): Promise<Signature> {
  const k = (await crypto.subtle.generateKey(ES256, true, ['sign', 'verify'])) as CryptoKeyPair;
  return { publique: base64url(new Uint8Array((await crypto.subtle.exportKey('raw', k.publicKey)) as ArrayBuffer)), privee: JSON.stringify(await crypto.subtle.exportKey('jwk', k.privateKey)) };
}

/** Prouve au service de notification que l'envoi vient bien de ce Siloto. `contact` est l'adresse du site, jamais celle d'une personne. */
export async function signerEnvoi(s: Signature, adresse: string, contact: string, maintenant: number): Promise<string> {
  const texte = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(adresse).origin, exp: Math.floor(maintenant / 1000) + 12 * 3600, sub: contact }].map((x) => base64url(enc.encode(JSON.stringify(x)))).join('.');
  const k = await crypto.subtle.importKey('jwk', JSON.parse(s.privee) as JsonWebKey, ES256, false, ['sign']);
  return `vapid t=${texte}.${base64url(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(texte))))}, k=${s.publique}`;
}

async function hkdf(sel: Octets, brut: Octets, info: Uint8Array, octets: number): Promise<Octets> {
  const k = await crypto.subtle.importKey('raw', brut, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sel, info: info as Octets }, k, octets * 8));
}

/** `essai` : clés et sel fixés, seulement pour vérifier l'exemple de la norme. */
export async function chiffrerPour(a: Pick<Abonnement, 'cle' | 'secret'>, texte: string, essai?: { cles: CryptoKeyPair; sel: Octets }): Promise<Octets> {
  const cles = essai?.cles ?? ((await crypto.subtle.generateKey(P256, false, ['deriveBits'])) as CryptoKeyPair), sel = essai?.sel ?? crypto.getRandomValues(new Uint8Array(16));
  const appareil = depuisBase64url(a.cle), ici = new Uint8Array((await crypto.subtle.exportKey('raw', cles.publicKey)) as ArrayBuffer);
  const commun = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', appareil, P256, false, []) }, cles.privateKey, 256));
  const brut = await hkdf(depuisBase64url(a.secret), commun, coller(enc.encode('WebPush: info\0'), appareil, ici), 32);
  const [cle, iv] = await Promise.all([hkdf(sel, brut, enc.encode('Content-Encoding: aes128gcm\0'), 16), hkdf(sel, brut, enc.encode('Content-Encoding: nonce\0'), 12)]);
  const k = await crypto.subtle.importKey('raw', cle, 'AES-GCM', false, ['encrypt']);
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, coller(enc.encode(texte), Uint8Array.of(2))));
  return coller(sel, Uint8Array.of(0, 0, 16, 0, ici.length), ici, chiffre);
}
