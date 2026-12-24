import { TRADUCTIONS, type Traduction } from '../../partage/types-fiches.ts';
import empreintes from './empreintes.json';

/**
 * Contenu coranique : des fichiers à part (public/coran), jamais retouchés par Siloto.
 * Chaque fichier est comparé à son empreinte à chaque ouverture. S'il diffère, il n'est pas affiché.
 */
export class ErreurCoran extends Error {}
const RESERVE = 'siloto-coran';
export const OCTETS = empreintes.mushaf.octets;
export const PAGES_ATTENDUES = empreintes.mushaf.pages;
export const EMPREINTES = { mushaf: empreintes.mushaf.empreinte, french_rashid: empreintes.french_rashid.empreinte, french_hameedullah: empreintes.french_hameedullah.empreinte, tanzil: empreintes.tanzil.empreinte };

const adressePage = (n: number) => `${import.meta.env.BASE_URL}coran/mushaf-1441h/${String(n).padStart(3, '0')}.page?v=${PAGES_ATTENDUES[n - 1]!.slice(0, 12)}`;
const adresseTraduction = (t: Traduction) => `${import.meta.env.BASE_URL}coran/traductions/${t}.page?v=${EMPREINTES[t].slice(0, 12)}`;

const adresseTexte = `${import.meta.env.BASE_URL}coran/textes/tanzil-uthmani.page?v=${EMPREINTES.tanzil.slice(0, 12)}`;

export async function empreinte(donnees: ArrayBuffer): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', donnees))].map((o) => o.toString(16).padStart(2, '0')).join('');
}

async function reserve() { try { return await caches.open(RESERVE); } catch { return null; } }

/** Lit un fichier gardé sur l'appareil, sinon le télécharge, et ne le rend que s'il est conforme. */
async function lire(adresse: string, attendue: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const r = await reserve(), garde = await r?.match(adresse);
  if (garde) {
    const d = await garde.arrayBuffer();
    if (await empreinte(d) === attendue) return d;
    await r!.delete(adresse);
  }
  let reponse: Response;
  try { reponse = await fetch(adresse, { cache: garde ? 'reload' : 'default', ...(signal ? { signal } : {}) }); } catch (e) {
    if (signal?.aborted) throw e;
    throw new ErreurCoran("Cette page n'est pas encore sur votre appareil. Elle s'affichera dès que vous aurez du réseau.");
  }
  if (!reponse.ok) throw new ErreurCoran("Cette page n'a pas pu être téléchargée. Réessayez dans un instant.");
  const d = await reponse.arrayBuffer();
  if (await empreinte(d) !== attendue) throw new ErreurCoran("Le fichier reçu ne correspond pas à l'édition officielle. Par prudence, il n'est pas affiché.");
  // Sans place disponible, la page s'affiche quand même : elle sera seulement téléchargée de nouveau.
  await r?.put(adresse, new Response(d.slice(0), { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => {});
  return d;
}

async function ouvrir(donnees: ArrayBuffer): Promise<string> {
  if (typeof DecompressionStream === 'undefined') throw new ErreurCoran('Votre navigateur est trop ancien pour afficher ces pages. Une mise à jour suffit.');
  return new Response(new Blob([donnees]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

const memoire = new Map<number, Promise<string>>();
/** Le dessin d'une page. Les dernières pages ouvertes restent en mémoire. */
export function chargerPage(n: number): Promise<string> {
  let p = memoire.get(n);
  if (!p) {
    p = lire(adressePage(n), PAGES_ATTENDUES[n - 1]!).then(ouvrir);
    p.catch(() => memoire.delete(n));
  }
  memoire.delete(n);
  memoire.set(n, p);
  if (memoire.size > 7) memoire.delete(memoire.keys().next().value!);
  return p;
}

const traductions = new Map<Traduction, Promise<[texte: string, notes: string][]>>();
/** Les 6236 versets traduits, dans l'ordre, avec leurs notes. */
export function chargerTraduction(t: Traduction) {
  let p = traductions.get(t);
  if (!p) {
    p = lire(adresseTraduction(t), EMPREINTES[t]).then(ouvrir).then((x) => JSON.parse(x) as [string, string][]);
    p.catch(() => traductions.delete(t));
    traductions.set(t, p);
  }
  return p;
}

export interface VersetTexte { texte: string; /** Basmala placée avant le premier verset, telle que Tanzil la fournit. */ basmala: string | null }
let texte: Promise<VersetTexte[]> | undefined;
/** Texte de Tanzil, verset par verset, pour la page Mémorisation. Le fichier d'origine est lu tel quel, avec sa notice. */
export function chargerTexte(): Promise<VersetTexte[]> {
  if (!texte) {
    texte = lire(adresseTexte, EMPREINTES.tanzil).then(ouvrir)
      .then((x) => [...new DOMParser().parseFromString(x, 'text/xml').querySelectorAll('aya')].map((v) => ({ texte: v.getAttribute('text')!, basmala: v.getAttribute('bismillah') })));
    texte.catch(() => { texte = undefined; });
  }
  return texte;
}

/** Nombre de pages déjà gardées sur l'appareil. */
export async function pagesGardees(): Promise<number> {
  const r = await reserve();
  if (!r) return 0;
  const ici = new Set((await r.keys()).map((k) => { const u = new URL(k.url); return u.pathname + u.search; }));
  return PAGES_ATTENDUES.filter((_, i) => ici.has(adressePage(i + 1))).length;
}
const TEXTES = [...TRADUCTIONS.map((t) => [adresseTraduction(t), EMPREINTES[t]] as const), [adresseTexte, EMPREINTES.tanzil] as const];
/** Vrai quand les traductions et le texte verset par verset sont sur l'appareil. */
export async function textesGardes(): Promise<boolean> {
  const r = await reserve();
  return !!r && (await Promise.all(TEXTES.map(([a]) => r.match(a)))).every(Boolean);
}
/** Télécharge les textes et les pages manquantes, quatre à la fois. Peut être interrompu et repris. */
export async function toutGarder(avance: (n: number) => void, signal: AbortSignal) {
  const r = await reserve();
  if (!r) throw new ErreurCoran('Ce navigateur ne permet pas de garder les pages hors ligne.');
  for (const [a, attendue] of TEXTES) if (!await r.match(a)) await lire(a, attendue, signal);
  let suivante = 1, faites = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let n = suivante++; n <= PAGES_ATTENDUES.length; n = suivante++) {
      signal.throwIfAborted();
      const a = adressePage(n);
      if (!await r.match(a)) {
        await lire(a, PAGES_ATTENDUES[n - 1]!, signal);
        if (!await r.match(a)) throw new ErreurCoran("Il n'y a plus assez de place sur cet appareil pour garder toutes les pages.");
      }
      avance(++faites);
    }
  }));
}
export async function retirerPages() {
  const r = await reserve();
  await Promise.all(((await r?.keys()) ?? []).filter((k) => k.url.includes('/mushaf-1441h/')).map((k) => r!.delete(k)));
}
