import { de, type Toutes } from './agenda.ts';
import { decalerMois } from './finances.ts';
import { idFixe } from './salat.ts';
import type { Don, Mouvement, ReglageDon } from './types-fiches.ts';

export const ID_REGLAGE_DON = idFixe(10, 1);
/** Un don du carnet, ou un don compté comme une dépense. */
export interface DonNote { id: string; type: 'don' | 'mouvement'; jour: string | null; montantCentimes: number | null; beneficiaire: string | null; commentaire: string | null; genre: Mouvement['don']; creeLe: string; /** La dépense qui porte ce don. `null` : seulement dans le carnet. */ depenseId: string | null }

/** Tout le carnet, du plus récent au plus ancien. Les dons sans date viennent après. Rien n'est recopié d'un type à l'autre. */
export function carnet(t: Pick<Toutes, 'don' | 'mouvement'>): DonNote[] {
  const mouvements = new Map(de<Mouvement>(t, 'mouvement').filter((m) => m.champs.sens === 'depense').map((m) => [m.id, m.champs])), lies = new Set<string>();
  const notes = de<Don>(t, 'don').map(({ id, champs: c }): DonNote => {
    // Une dépense ne porte qu'un don. Son montant et sa date font foi : ce sont ceux qui sont comptés.
    const m = c.mouvementId && !lies.has(c.mouvementId) ? mouvements.get(c.mouvementId) : undefined;
    if (m) lies.add(c.mouvementId!);
    return { id, type: 'don', depenseId: m ? c.mouvementId! : null, jour: m?.jour ?? c.jour ?? null, montantCentimes: m?.montantCentimes ?? c.montantCentimes ?? null, beneficiaire: c.beneficiaire ?? null, commentaire: c.commentaire ?? null, genre: c.genre ?? null, creeLe: c.creeLe };
  });
  const anciens = de<Mouvement>(t, 'mouvement').filter((m) => m.champs.don && !lies.has(m.id)).map(({ id, champs: c }): DonNote => ({ id, type: 'mouvement', depenseId: id, jour: c.jour, montantCentimes: c.montantCentimes, beneficiaire: c.libelle ?? null, commentaire: c.commentaire ?? null, genre: c.don, creeLe: c.creeLe }));
  return [...notes, ...anciens].sort((a, b) => (b.jour ?? '').localeCompare(a.jour ?? '') || b.creeLe.localeCompare(a.creeLe));
}

/** Jour du dernier don daté, sans compter une date à venir. `null` : aucun, ou aucune date connue. */
export const dernierDon = (dons: Pick<DonNote, 'jour'>[], aujourdhui: string) => dons.map((d) => d.jour).filter((j): j is string => !!j && j <= aujourdhui).sort().at(-1) ?? null;

/** Même jour, quelques mois plus tard. Le 31 devient le dernier jour des mois plus courts. */
export function apresMois(jour: string, n: number): string {
  const mois = decalerMois(jour.slice(0, 7), n), [a, m] = mois.split('-').map(Number) as [number, number];
  return `${mois}-${String(Math.min(Number(jour.slice(8)), new Date(Date.UTC(a, m, 0)).getUTCDate())).padStart(2, '0')}`;
}

/** Jour à partir duquel le rappel se montre. `null` : rappel non demandé, ou aucun don daté, donc rien à compter. */
export function prochainRappel(r: ReglageDon | undefined, dernier: string | null): string | null {
  const mois = r?.mois;
  if (!dernier || !mois) return null;
  return apresMois(r?.repousseLe && r.repousseLe > dernier ? r.repousseLe : dernier, mois);
}
export const rappelDon = (r: ReglageDon | undefined, dernier: string | null, aujourdhui: string) => { const j = prochainRappel(r, dernier); return !!j && j <= aujourdhui; };

/** Total d'une liste de dons. `montant` à `null` : aucun montant connu. Un don sans montant est compté dans `sansMontant`, jamais comme zéro. */
export function totalDons(dons: DonNote[]) {
  const chiffres = dons.filter((d) => d.montantCentimes !== null), somme = (l: DonNote[]) => l.reduce((t, d) => t + d.montantCentimes!, 0), dedans = chiffres.filter((d) => d.depenseId);
  return { nombre: dons.length, montant: chiffres.length ? somme(chiffres) : null, sansMontant: dons.length - chiffres.length, enDepense: somme(dedans), hors: somme(chiffres.filter((d) => !d.depenseId)) };
}
