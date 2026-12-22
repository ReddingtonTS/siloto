import { de, type Toutes } from './agenda.ts';
import { decaler, idFixe, jourDe } from './salat.ts';
import type { PageCoran, ReglageCoran } from './types-fiches.ts';

/** Durée d'affichage à partir de laquelle une page est « parcourue ». Avant, elle est seulement « consultée ». */
export const SECONDES_PARCOURUE = 10;
export const ID_REGLAGE_CORAN = idFixe(5, 1);
export const idSignet = (page: number) => idFixe(6, page);
/** Une seule fiche par page et par jour, la même sur tous les appareils. */
export const idPage = (jour: string, page: number) => `${jour.replaceAll('-', '')}-0000-8000-8005-${String(page).padStart(12, '0')}`;

/** Seule une page confirmée par la personne compte dans les objectifs, le programme et les bilans. */
export const compte = (p: PageCoran) => !!p.lue;
/** Parcourue, mais sans réponse : ni confirmée, ni écartée. `lue: false` est une réponse. */
export const aConfirmer = (p: PageCoran) => !!p.parcourue && p.lue === undefined;
export const pagesCoran = (t: Toutes) => de<PageCoran>(t, 'pageCoran').map((p) => p.champs);
/** Pages différentes confirmées sur une période : revenir sur une page ne l'ajoute pas. */
export const confirmees = (l: PageCoran[], debut: string, fin: string) => new Set(l.filter((p) => p.jour >= debut && p.jour <= fin && compte(p)).map((p) => p.page));

export interface ObjectifPages { cle: 'objectifJour' | 'objectifSemaine' | 'objectifMois'; nom: string; vise: number | null; fait: number }
export function objectifsPages(l: PageCoran[], r: ReglageCoran | undefined, jour: string): ObjectifPages[] {
  const lundi = decaler(jour, -((new Date(`${jour}T12:00:00Z`).getUTCDay() + 6) % 7));
  return ([['objectifJour', "Aujourd'hui", jour, jour], ['objectifSemaine', 'Cette semaine', lundi, decaler(lundi, 6)], ['objectifMois', 'Ce mois-ci', `${jour.slice(0, 7)}-01`, `${jour.slice(0, 7)}-31`]] as const)
    .map(([cle, nom, debut, fin]) => ({ cle, nom, vise: r?.[cle] ?? null, fait: confirmees(l, debut, fin).size }));
}

/**
 * Où reprendre : la dernière page confirmée. `null` tant qu'aucune ne l'est.
 * Le réglage garde la dernière confirmation. Il est vérifié, car les premières versions y notaient la dernière page ouverte,
 * et une copie reprise peut apporter une confirmation d'un jour plus récent.
 */
export function pageReprise(l: PageCoran[], r: Pick<ReglageCoran, 'page' | 'pageLe'> | undefined): number | null {
  const lues = l.filter(compte).sort((a, b) => b.jour.localeCompare(a.jour) || b.creeLe.localeCompare(a.creeLe) || b.page - a.page), derniere = lues[0];
  if (!derniere) return null;
  return r?.page && r.pageLe && lues.some((p) => p.page === r.page) && derniere.jour <= jourDe(new Date(r.pageLe)) ? r.page : derniere.page;
}

/** Pages à confirmer du jour le plus récent, aujourd'hui ou hier. Au-delà, Siloto ne pose plus la question. */
export function enAttente(l: PageCoran[], jour: string): { jour: string; pages: number[] } | null {
  const r = l.filter((p) => aConfirmer(p) && p.jour <= jour && p.jour >= decaler(jour, -1)), dernier = r.map((p) => p.jour).sort().at(-1);
  return dernier ? { jour: dernier, pages: r.filter((p) => p.jour === dernier).map((p) => p.page).sort((a, b) => a - b) } : null;
}

export interface Seance { jour: string; parcourues: number[]; consultees: number[]; lues: number[] }
/** Historique par jour, du plus récent au plus ancien. `consultees` : ouvertes, sans avoir été parcourues. */
export function seances(l: PageCoran[]): Seance[] {
  const jours = new Map<string, Seance>();
  for (const p of [...l].sort((a, b) => a.page - b.page)) {
    const s = jours.get(p.jour) ?? { jour: p.jour, parcourues: [], consultees: [], lues: [] };
    jours.set(p.jour, s);
    (p.parcourue || p.lue ? s.parcourues : s.consultees).push(p.page);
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
