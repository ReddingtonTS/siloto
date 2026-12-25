import { dansAndroid, demanderAndroid } from '../android.ts';
import type { BaseLocale } from '../base-locale.ts';
import { oublierCle } from '../rappels-cle.ts';
import { cleOuverte, LIGNE_CONFIANCE } from './chiffrement.ts';

/**
 * Un appareil « qui reste ouvert » rouvre Siloto sans mot de passe, même après des jours. La clé des données y est gardée, toujours chiffrée
 * avec un secret propre à l'appareil :
 * - application Android : une clé d'Android Keystore, impossible à extraire ;
 * - iPhone, iPad et Mac, dans Safari : une clé du navigateur, qu'il chiffre lui-même avec le trousseau d'Apple ;
 * - Chrome et Edge sur ordinateur : une clé du navigateur et une moitié rangée dans un cookie, chiffré par Windows ou macOS ;
 * - Chrome et ses proches sur Android : les deux mêmes moitiés, mais le système n'en chiffre aucune à part. Seuls l'espace privé du navigateur
 *   et le chiffrement général du téléphone les protègent.
 * Ailleurs, rien n'est gardé et le mot de passe est redemandé.
 * Rien de cela ne protège contre qui tient l'appareil déverrouillé.
 */
type Sorte = 'android' | 'trousseau' | 'cookie' | 'telephone';
type Octets = Uint8Array<ArrayBuffer>;
interface Scelle { iv: Octets; donnees: ArrayBuffer }
interface Confiance { sorte: Sorte; android?: string; garde?: CryptoKey; scelle?: Scelle }

interface Marques { platform: string; mobile: boolean; brands: { brand: string }[] }
export function sorteDAppareil(n: { vendor: string; maxTouchPoints: number; userAgentData?: Marques } = navigator as never, android = dansAndroid()): Sorte | null {
  if (android) return 'android';
  if (n.vendor === 'Apple Computer, Inc.') return 'trousseau';
  const u = n.userAgentData;
  if (!u?.brands.some((b) => b.brand === 'Chromium')) return null;
  // Un téléphone ou une tablette Android qui demande « la version pour ordinateur » se dit sous Linux, mais garde son écran tactile.
  if (u.platform === 'Android' || (u.platform === 'Linux' && n.maxTouchPoints > 0)) return 'telephone';
  return !u.mobile && /^(Windows|macOS|Chrome ?OS|Chromium OS|Linux)$/.test(u.platform) ? 'cookie' : null;
}

const cadre = new TextEncoder().encode('siloto-confiance'), hasard = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const enTexte = (o: Uint8Array) => btoa(String.fromCharCode(...o)), enOctets = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
async function sceller(cle: CryptoKey, donnees: BufferSource): Promise<Scelle> {
  const iv = hasard(12);
  return { iv, donnees: await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: cadre }, cle, donnees) };
}
const desceller = (cle: CryptoKey, s: Scelle) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv, additionalData: cadre }, cle, s.donnees);

/* La moitié en cookie part aussi vers le serveur avec chaque demande. Seule, elle ne sert à rien : l'autre moitié et les données ne quittent pas l'appareil. */
const enMoities = (s: Sorte | null) => s === 'cookie' || s === 'telephone';
const COOKIE = '__Secure-siloto-moitie', DUREE = 400 * 86_400;
const poserMoitie = (v: string, duree = DUREE) => { document.cookie = `${COOKIE}=${v}; Path=/; Max-Age=${duree}; Secure; SameSite=Strict`; };
const lireMoitie = () => document.cookie.split('; ').find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
async function cleDeMoitie(v: string) {
  const brute = await crypto.subtle.importKey('raw', enOctets(decodeURIComponent(v)), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: cadre }, brute, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

const lire = async (b: BaseLocale) => (await b.meta.get(LIGNE_CONFIANCE))?.valeur as Confiance | undefined;
export const resteOuvert = async (b: BaseLocale) => (await lire(b)) !== undefined;

export async function oublierConfiance(b: BaseLocale) {
  await b.meta.delete(LIGNE_CONFIANCE);
  // Verrouillé, l'appareil ne montre plus le texte des rappels.
  await oublierCle().catch(() => {});
  const s = sorteDAppareil();
  if (enMoities(s)) poserMoitie('', 0);
  if (s === 'android') await demanderAndroid('oublier').catch(() => {});
}

/** À appeler une fois Siloto ouvert. Faux si cet appareil ne peut pas protéger la clé. */
export async function garderOuvert(b: BaseLocale): Promise<boolean> {
  const cle = cleOuverte(), sorte = sorteDAppareil();
  if (!cle) throw new Error('Siloto est verrouillé.');
  if (!sorte) return false;
  let valeur: Confiance;
  if (sorte === 'android') valeur = { sorte, android: await demanderAndroid('sceller', { donnees: enTexte(cle) }) };
  else {
    const garde = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    let donnees: BufferSource = new Uint8Array(cle);
    if (enMoities(sorte)) {
      const moitie = encodeURIComponent(enTexte(hasard(32)));
      poserMoitie(moitie);
      if (lireMoitie() !== moitie) return false;
      const s = await sceller(await cleDeMoitie(moitie), donnees), tout = new Uint8Array(12 + s.donnees.byteLength);
      tout.set(s.iv);
      tout.set(new Uint8Array(s.donnees), 12);
      donnees = tout;
    }
    valeur = { sorte, garde, scelle: await sceller(garde, donnees) };
  }
  await b.meta.put({ cle: LIGNE_CONFIANCE, valeur });
  return true;
}

/** La clé gardée, ou rien. Elle n'ouvre rien par elle-même : voir `rouvrir`. */
export async function cleDeConfiance(b: BaseLocale): Promise<Uint8Array | null> {
  try {
    const c = await lire(b);
    if (!c) return null;
    if (c.sorte === 'android') return enOctets(await demanderAndroid('ouvrir', { donnees: c.android! }));
    const o = new Uint8Array(await desceller(c.garde!, c.scelle!));
    if (c.sorte === 'trousseau') return o;
    const moitie = lireMoitie();
    if (!moitie) return null;
    const cle = new Uint8Array(await desceller(await cleDeMoitie(moitie), { iv: o.slice(0, 12), donnees: o.slice(12).buffer }));
    // Les navigateurs oublient un cookie après 400 jours : chaque ouverture le fait repartir.
    poserMoitie(moitie);
    return cle;
  } catch {
    return null;
  }
}

/** Choix de la personne, vrai au départ. Rien de secret : il reste même après une déconnexion. */
const CHOIX = 'siloto-rester-ouvert';
export const veutRester = () => localStorage.getItem(CHOIX) !== 'non';
export async function choisirRester(b: BaseLocale, oui: boolean) {
  localStorage.setItem(CHOIX, oui ? 'oui' : 'non');
  await (oui ? garderOuvert : oublierConfiance)(b);
}
/** Après chaque mot de passe accepté. Un échec ne doit pas empêcher d'entrer : le mot de passe sera seulement redemandé. */
export const retenir = async (b: BaseLocale) => { if (veutRester()) await garderOuvert(b).catch(() => false); };
