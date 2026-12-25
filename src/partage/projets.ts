import { z } from 'zod';
import { estDepense, etatCoffre } from './finances.ts';
import { auNet } from './remboursements.ts';
import type { Coffre, Etape, Mouvement, OptionProjet, Projet } from './types-fiches.ts';

type A<T> = { id: string; champs: T };
export const STATUTS = [['actif', 'En cours'], ['avenir', 'À venir'], ['termine', 'Terminé']] as const;
export const nomStatut = (s: Projet['statut']) => (s === 'pause' ? 'En pause' : STATUTS.find(([k]) => k === s)![1]);
export const PRIORITES = [['haute', 'Haute'], ['normale', 'Normale'], ['basse', 'Basse']] as const;
/** Un projet mis en pause par une ancienne version reste parmi les projets en cours, et le dit. */
export const groupe = (p: Projet): 'actif' | 'avenir' | 'termine' => (p.statut === 'pause' ? 'actif' : p.statut);

const place = (a: A<{ rang?: number | null | undefined }>) => a.champs.rang ?? Infinity;
const compare = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
/** L'ordre de la personne. Ce qui n'a pas encore de place suit, du plus ancien au plus récent. */
export const enOrdre = <T extends A<Projet>>(l: T[]): T[] => [...l].sort((a, b) => compare(place(a), place(b)) || a.champs.creeLe.localeCompare(b.champs.creeLe));
/** Une vue demandée par la personne. L'ordre enregistré ne change pas. */
export const parPriorite = <T extends A<Projet>>(l: T[]): T[] => { const p = (x: T) => { const i = PRIORITES.findIndex(([k]) => k === x.champs.priorite); return i < 0 ? 9 : i; }; return enOrdre(l).sort((a, b) => p(a) - p(b)); };

/** L'ordre de la personne. Les étapes d'une ancienne version, sans place, restent rangées par date. */
export const etapesDe = <T extends A<Etape>>(id: string, l: T[]): T[] => l.filter((e) => e.champs.parentId === id).sort((a, b) => compare(place(a), place(b)) || (a.champs.jour ?? '9').localeCompare(b.champs.jour ?? '9') || a.champs.creeLe.localeCompare(b.champs.creeLe));

/** `null` sans étape : un projet sans étape n'est pas « à 0 % », rien n'y est simplement noté. Seules les étapes cochées comptent, pas leurs sous-tâches. */
export function avancement(etapes: A<Etape>[]): { faites: number; total: number; part: number } | null {
  if (!etapes.length) return null;
  const faites = etapes.filter((e) => e.champs.faite).length;
  return { faites, total: etapes.length, part: Math.floor((faites / etapes.length) * 100) };
}

/** Déplace `id` à la place de `cible`, parmi les éléments montrés. Les autres, cachés par un filtre, gardent leur place. */
export function deplacer(tous: string[], montres: string[], id: string, cible: string): string[] {
  const l = montres.filter((x) => x !== id), i = montres.indexOf(cible);
  if (i < 0 || !montres.includes(id)) return tous;
  l.splice(i, 0, id);
  let n = 0;
  return tous.map((x) => (montres.includes(x) ? l[n++]! : x));
}

/** Une ligne par sous-tâche. Une ligne inchangée garde sa coche. */
export function lireSousTaches(texte: string | null, avant: Etape['sousTaches']): NonNullable<Etape['sousTaches']> {
  const restantes = [...(avant ?? [])];
  return (texte ?? '').split('\n').map((t) => t.trim()).filter(Boolean).map((titre) => { const i = restantes.findIndex((s) => s.titre === titre), [s] = i < 0 ? [] : restantes.splice(i, 1); return { titre, ...(s?.faite && { faite: true }) }; });
}

/** Une première version n'avait que le montant : il suffit alors à dire que le budget est suivi. */
export const suitBudget = (p: Projet) => p.budgetSuivi ?? p.budgetCentimes != null;
/** Le changement du budget cible, ajouté à l'historique. Un montant inchangé n'y ajoute rien. */
export function noterBudget(p: Projet | undefined, apres: number | null, le: string): Pick<Projet, 'budgetHistorique'> {
  const avant = p?.budgetCentimes ?? null;
  return avant === apres ? {} : { budgetHistorique: [...(p?.budgetHistorique ?? []), { le, avant, apres }].slice(-200) };
}

/**
 * Les quatre montants d'un projet, chacun de son côté. L'épargne et les dépenses sont lues dans Finances, au moment où l'on regarde.
 * L'épargne est ce qui reste disponible : un retrait noté dans Finances la fait baisser. Ce qui est dépensé est donc compté une seule fois.
 */
export function comptes(p: A<Projet>, coffres: A<Coffre>[], mouvements: A<Mouvement>[]) {
  const c = p.champs, ids = new Set(c.mouvementIds ?? []), coffre = coffres.find((x) => x.id === c.coffreId && x.champs.genre === 'epargne'), depenses = auNet(mouvements).filter((m) => ids.has(m.id) && estDepense(m.champs));
  const budget = suitBudget(c) ? c.budgetCentimes ?? null : null, epargne = coffre ? etatCoffre(coffre, mouvements).montant : c.coffreId ? null : c.misDeCoteCentimes ?? null, depense = depenses.length ? depenses.reduce((t, m) => t + m.champs.montantCentimes, 0) : null;
  const ecart = budget === null ? null : budget - (depense ?? 0) - Math.max(0, epargne ?? 0);
  return { budget, coffre, epargne, depenses, depense, /** Négatif : plus que le budget. */ ecart, reste: ecart === null ? null : Math.max(0, ecart), depassement: budget !== null && depense !== null ? Math.max(0, depense - budget) : 0 };
}

export type Theme = 'spirituel' | 'voyage' | 'auto' | 'maison' | 'autre';
/** L'illustration proposée tant qu'il n'y a pas de photo, d'après la catégorie, sinon d'après le nom. */
export function themeDe(p: Pick<Projet, 'nom' | 'categorie'>): Theme {
  const trouver = (t: string): Theme | null => (/hajj|omra|umra|spirit|p[èe]lerin|mecque/i.test(t) ? 'spirituel' : /voyage|vacance|s[ée]jour/i.test(t) ? 'voyage' : /auto|voiture|v[ée]hicule|moto/i.test(t) ? 'auto' : /maison|appartement|travaux|chantier|r[ée]nov|jardin|bricol/i.test(t) ? 'maison' : null);
  return trouver(p.categorie ?? '') ?? trouver(p.nom) ?? 'autre';
}

/** Ce qu'il resterait à financer dans un scénario. `null` dès qu'un prix manque : un prix inconnu n'est pas zéro. */
export function resteAFinancer(s: OptionProjet, options: A<OptionProjet>[]): number | null {
  const prix = (id: string) => options.find((o) => o.id === id)?.champs.prixCentimes ?? null, achat = s.achatId ? prix(s.achatId) : null, ventes = (s.venteIds ?? []).map(prix);
  return achat === null || ventes.includes(null) ? null : achat - ventes.reduce<number>((t, v) => t + v!, 0);
}

const mot = z.string().trim().min(1).max(200);
const schemaPropositions = z.array(z.strictObject({ nom: mot, categorie: z.string().trim().max(60).optional(), description: z.string().trim().max(2_000).optional(), etapes: z.array(mot).max(60).optional() })).min(1).max(20);
export type Proposition = z.infer<typeof schemaPropositions>[number];
/** Des projets proposés par un lien : du texte seulement, lu sur l'appareil. Rien n'est enregistré avant l'accord de la personne. */
export function lirePropositions(code: string): Proposition[] | null {
  try { return schemaPropositions.parse(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))))); } catch { return null; }
}
export const ecrirePropositions = (l: Proposition[]) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(l)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
