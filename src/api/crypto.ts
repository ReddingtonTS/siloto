const enc = new TextEncoder();

export function base64url(o: Uint8Array): string {
  return btoa(String.fromCharCode(...o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function depuisBase64url(t: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}

export const aleatoire = (octets: number) => base64url(crypto.getRandomValues(new Uint8Array(octets)));

export async function empreinte(texte: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(texte))));
}

const cle = (secret: string) =>
  crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function signer(secret: string, contenu: object): Promise<string> {
  const corps = base64url(enc.encode(JSON.stringify(contenu)));
  const s = await crypto.subtle.sign('HMAC', await cle(secret), enc.encode(corps));
  return `${corps}.${base64url(new Uint8Array(s))}`;
}

export async function lireSigne<T>(secret: string, jeton: string): Promise<T | null> {
  const [corps, s] = jeton.split('.');
  if (!corps || !s) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await cle(secret), depuisBase64url(s), enc.encode(corps));
    return ok ? (JSON.parse(new TextDecoder().decode(depuisBase64url(corps))) as T) : null;
  } catch {
    return null;
  }
}

/** Comparaison par empreintes : la durée ne révèle rien du secret attendu. */
export async function memeSecret(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([empreinte(a), empreinte(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // sans 0, 1, I, L et O, faciles à confondre

/** 20 caractères, soit environ 99 bits : impossible à deviner par essais successifs. */
export function nouveauCodeSecours(): string {
  let c = '';
  while (c.length < 20) {
    const o = crypto.getRandomValues(new Uint8Array(1))[0]!;
    if (o < ALPHABET.length * 8) c += ALPHABET[o % ALPHABET.length];
  }
  return c.match(/.{5}/g)!.join('-');
}

export const normaliserCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
