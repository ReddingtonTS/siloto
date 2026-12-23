import { de, type Toutes } from './agenda.ts';
import { decalerMois } from './finances.ts';
import { idFixe } from './salat.ts';
import type { Don, Mouvement, ReglageDon } from './types-fiches.ts';

export const ID_REGLAGE_DON = idFixe(10, 1);
/** Durée proposée au départ. La personne la change ou coupe le rappel quand elle le souhaite. */
export const MOIS_RAPPEL_DON = 3;

/** Un don du carnet, ou un don de la première version, noté alors comme une dépense. */
export interface DonNote { id: string; type: 'don' | 'mouvement'; jour: string | null; montantCentimes: number | null; beneficiaire: string | null; commentaire: string | null; genre: Mouvement['don']; creeLe: string }

/** Tout le carnet, du plus récent au plus ancien. Les dons sans date viennent après. Rien n'est recopié d'un type à l'autre. */
export function carnet(t: Pick<Toutes, 'don' | 'mouvement'>): DonNote[] {
  const notes = de<Don>(t, 'don').map(({ id, champs: c }): DonNote => ({ id, type: 'don', jour: c.jour ?? null, montantCentimes: c.montantCentimes ?? null, beneficiaire: c.beneficiaire ?? null, commentaire: c.commentaire ?? null, genre: null, creeLe: c.creeLe }));
  const anciens = de<Mouvement>(t, 'mouvement').filter((m) => m.champs.don).map(({ id, champs: c }): DonNote => ({ id, type: 'mouvement', jour: c.jour, montantCentimes: c.montantCentimes, beneficiaire: c.libelle ?? null, commentaire: null, genre: c.don, creeLe: c.creeLe }));
  return [...notes, ...anciens].sort((a, b) => (b.jour ?? '').localeCompare(a.jour ?? '') || b.creeLe.localeCompare(a.creeLe));
}

/** Jour du dernier don daté, sans compter une date à venir. `null` : aucun, ou aucune date connue. */
export const dernierDon = (dons: Pick<DonNote, 'jour'>[], aujourdhui: string) => dons.map((d) => d.jour).filter((j): j is string => !!j && j <= aujourdhui).sort().at(-1) ?? null;

/** Même jour, quelques mois plus tard. Le 31 devient le dernier jour des mois plus courts. */
export function apresMois(jour: string, n: number): string {
  const mois = decalerMois(jour.slice(0, 7), n), [a, m] = mois.split('-').map(Number) as [number, number];
  return `${mois}-${String(Math.min(Number(jour.slice(8)), new Date(Date.UTC(a, m, 0)).getUTCDate())).padStart(2, '0')}`;
}

/** Jour à partir duquel le rappel se montre. `null` : rappel coupé, ou aucun don daté, donc rien à compter. */
export function prochainRappel(r: ReglageDon | undefined, dernier: string | null): string | null {
  const mois = r?.mois ?? MOIS_RAPPEL_DON;
  if (!dernier || !mois) return null;
  return apresMois(r?.repousseLe && r.repousseLe > dernier ? r.repousseLe : dernier, mois);
}
export const rappelDon = (r: ReglageDon | undefined, dernier: string | null, aujourdhui: string) => { const j = prochainRappel(r, dernier); return !!j && j <= aujourdhui; };
