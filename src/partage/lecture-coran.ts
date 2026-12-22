import { de, type Toutes } from './agenda.ts';
import { decaler, idFixe } from './salat.ts';
import type { PageCoran, ReglageCoran } from './types-fiches.ts';

/** Durée d'affichage à partir de laquelle une page est « parcourue ». Avant, elle est seulement « consultée ». */
export const SECONDES_PARCOURUE = 10;
export const ID_REGLAGE_CORAN = idFixe(5, 1);
export const idSignet = (page: number) => idFixe(6, page);
/** Une seule fiche par page et par jour, la même sur tous les appareils. */
export const idPage = (jour: string, page: number) => `${jour.replaceAll('-', '')}-0000-8000-8005-${String(page).padStart(12, '0')}`;

/** Une page indiquée comme lue compte aussi dans l'objectif. */
export const compte = (p: PageCoran) => !!(p.parcourue || p.lue);
export const pagesCoran = (t: Toutes) => de<PageCoran>(t, 'pageCoran').map((p) => p.champs);
/** Pages différentes parcourues sur une période : revenir sur une page ne l'ajoute pas. */
export const parcourues = (l: PageCoran[], debut: string, fin: string) => new Set(l.filter((p) => p.jour >= debut && p.jour <= fin && compte(p)).map((p) => p.page));

export interface ObjectifPages { cle: 'objectifJour' | 'objectifSemaine' | 'objectifMois'; nom: string; vise: number | null; fait: number }
export function objectifsPages(l: PageCoran[], r: ReglageCoran | undefined, jour: string): ObjectifPages[] {
  const lundi = decaler(jour, -((new Date(`${jour}T12:00:00Z`).getUTCDay() + 6) % 7));
  return ([['objectifJour', "Aujourd'hui", jour, jour], ['objectifSemaine', 'Cette semaine', lundi, decaler(lundi, 6)], ['objectifMois', 'Ce mois-ci', `${jour.slice(0, 7)}-01`, `${jour.slice(0, 7)}-31`]] as const)
    .map(([cle, nom, debut, fin]) => ({ cle, nom, vise: r?.[cle] ?? null, fait: parcourues(l, debut, fin).size }));
}

export interface Seance { jour: string; parcourues: number[]; consultees: number[]; lues: number[] }
/** Historique par jour, du plus récent au plus ancien. `consultees` : ouvertes, sans avoir été parcourues. */
export function seances(l: PageCoran[]): Seance[] {
  const jours = new Map<string, Seance>();
  for (const p of [...l].sort((a, b) => a.page - b.page)) {
    const s = jours.get(p.jour) ?? { jour: p.jour, parcourues: [], consultees: [], lues: [] };
    jours.set(p.jour, s);
    (compte(p) ? s.parcourues : s.consultees).push(p.page);
    if (p.lue) s.lues.push(p.page);
  }
  return [...jours.values()].sort((a, b) => b.jour.localeCompare(a.jour));
}

/** « 12 à 16, 20 » */
export function suites(pages: number[]): string {
  const r: [number, number][] = [];
  for (const p of pages) { const d = r.at(-1); if (d && d[1] === p - 1) d[1] = p; else r.push([p, p]); }
  return r.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a} à ${b}`)).join(', ');
}
