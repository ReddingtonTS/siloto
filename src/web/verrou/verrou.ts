import type { BaseLocale } from '../base-locale.ts';
import { cle as cleDePhrase } from '../derivation.ts';
import { cleOuverte, donnerCle, LIGNE_VERROU } from './chiffrement.ts';

/** Pour un nouveau mot de passe. Une phrase plus courte, choisie avant, ouvre toujours. */
export const LONGUEUR_MIN = 15;
const ITERATIONS = 600_000;
/** Message destiné à la personne. */
export class ErreurVerrou extends Error {}

interface Verrou { iterations: number; sel: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer>; cle: ArrayBuffer }
/** Compte qui a ouvert cet appareil en dernier. Il ne protège rien : il sert à prévenir qu'on est devant les données de l'autre. */
const LIGNE_COMPTE = 'compteAppareil';
const cadre = new TextEncoder().encode('siloto-verrou');
const lire = async (b: BaseLocale) => (await b.meta.get(LIGNE_VERROU))?.valeur as Verrou | undefined;

export const aUnVerrou = async (b: BaseLocale) => (await lire(b)) !== undefined;

/** La phrase ne chiffre que la clé des données : changer de phrase ne réécrit donc aucune donnée. */
async function enregistrer(b: BaseLocale, phrase: string, donnees: Uint8Array<ArrayBuffer>) {
  if (phrase.length < LONGUEUR_MIN) throw new ErreurVerrou(`Le mot de passe doit contenir au moins ${LONGUEUR_MIN} caractères.`);
  const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const cle = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: cadre }, await cleDePhrase(phrase, sel, ITERATIONS), donnees);
  await b.meta.put({ cle: LIGNE_VERROU, valeur: { iterations: ITERATIONS, sel, iv, cle } satisfies Verrou });
}

async function retrouver(b: BaseLocale, phrase: string) {
  const v = await lire(b);
  if (!v) throw new ErreurVerrou('Aucun mot de passe n’est enregistré sur cet appareil.');
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: v.iv, additionalData: cadre }, await cleDePhrase(phrase, v.sel, v.iterations), v.cle));
  } catch {
    throw new ErreurVerrou('Ce mot de passe n’est pas le bon.');
  }
}

export async function creerVerrou(b: BaseLocale, phrase: string) {
  // Remplacer un verrou rendrait illisible tout ce qu'il protège.
  if (await aUnVerrou(b)) throw new ErreurVerrou('Un mot de passe existe déjà sur cet appareil.');
  const donnees = crypto.getRandomValues(new Uint8Array(32));
  await enregistrer(b, phrase, donnees);
  donnerCle(donnees);
}
export const ouvrirVerrou = async (b: BaseLocale, phrase: string) => donnerCle(await retrouver(b, phrase));
/** Siloto doit être ouvert. Les données ne sont pas réécrites. */
export async function remplacerPhrase(b: BaseLocale, nouvelle: string) {
  const cle = cleOuverte();
  if (!cle) throw new ErreurVerrou('Siloto est verrouillé.');
  await enregistrer(b, nouvelle, new Uint8Array(cle));
}

/** À appeler une fois l'appareil ouvert par sa phrase : c'est elle, et non le compte, qui prouve que ces données sont les siennes. */
export const lierCompte = (b: BaseLocale, compte: string) => b.meta.put({ cle: LIGNE_COMPTE, valeur: compte });
export const compteLie = async (b: BaseLocale) => (await b.meta.get(LIGNE_COMPTE))?.valeur as string | undefined;

const HORS_ECRAN = 15 * 60_000, SANS_GESTE = 30 * 60_000;

/** Signale 15 minutes en arrière-plan, ou 30 minutes sans toucher l'écran. Une récitation en cours n'est pas interrompue. */
export function surveiller(verrouiller: () => void) {
  let geste = Date.now(), cache = 0;
  const verifier = () => {
    if (navigator.mediaSession?.playbackState === 'playing') { geste = Date.now(); if (cache) cache = geste; return; }
    if ((cache && Date.now() - cache > HORS_ECRAN) || Date.now() - geste > SANS_GESTE) verrouiller();
  };
  const toucher = () => { geste = Date.now(); };
  const visibilite = () => { if (document.hidden) cache = Date.now(); else { verifier(); cache = 0; } };
  const gestes = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const, m = setInterval(verifier, 30_000);
  gestes.forEach((g) => addEventListener(g, toucher, { passive: true }));
  document.addEventListener('visibilitychange', visibilite);
  return () => { clearInterval(m); gestes.forEach((g) => removeEventListener(g, toucher)); document.removeEventListener('visibilitychange', visibilite); };
}
