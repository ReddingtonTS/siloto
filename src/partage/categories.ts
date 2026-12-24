import type { Enveloppe, Mouvement, Recurrent } from './types-fiches.ts';

type A<T> = { id: string; champs: T };

/** Comparer deux noms sans tenir compte des accents, des majuscules ni des espaces. */
export const plat = (x: string) => x.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Icônes proposées pour un budget. Le nom est enregistré : ne pas le changer. */
export const ICONES_BUDGET = ['maison', 'courses', 'voiture', 'sante', 'passeport', 'energie', 'internet', 'telephone', 'loisirs', 'restaurant', 'vetements', 'voyage', 'enfant', 'ecole', 'cadeau', 'don', 'outil', 'sport', 'carburant', 'especes', 'facture', 'etiquette'] as const;
export type IconeBudget = (typeof ICONES_BUDGET)[number];

/** Catégories suggérées. La liste reste ouverte : tout autre nom est accepté. */
export const SUGGESTIONS: readonly (readonly [nom: string, icone: IconeBudget])[] = [
  ['Logement', 'maison'], ['Courses', 'courses'], ['Trajets', 'voiture'], ['Santé', 'sante'], ['Énergie', 'energie'], ['Internet et téléphone', 'internet'], ['Loisirs', 'loisirs'], ['Restaurants', 'restaurant'],
  ['Vêtements', 'vetements'], ['Voyages', 'voyage'], ['Enfants', 'enfant'], ['Études', 'ecole'], ['Cadeaux', 'cadeau'], ['Dons', 'don'], ['Assurances', 'facture'], ['Abonnements', 'facture'], ['Espèces', 'especes'],
];
const CONNUES = new Map<string, IconeBudget>([...SUGGESTIONS.map(([n, i]) => [plat(n), i] as const), ['transport', 'voiture'], ['transports', 'voiture'], ['trajet', 'voiture'], ['essence', 'carburant'], ['carburant', 'carburant'], ['passeport', 'passeport'], ['loyer', 'maison'], ['sport', 'sport'], ['telephone', 'telephone'], ['internet', 'internet'], ['electricite', 'energie'], ['charges fixes', 'facture'], ['factures', 'facture'], ['credits', 'facture']]);

/** Icône d'une catégorie : celle du budget du même nom si elle a été choisie, sinon une icône connue, sinon une étiquette. */
export function iconeCategorie(nom: string, enveloppes: { champs: Pick<Enveloppe, 'nom' | 'icone'> }[] = []): IconeBudget {
  const p = plat(nom), choisie = enveloppes.find((e) => plat(e.champs.nom) === p)?.champs.icone;
  return ICONES_BUDGET.find((i) => i === choisie) ?? CONNUES.get(p) ?? 'etiquette';
}

/** Budget rattaché à une catégorie : celui qui porte le même nom, sinon aucun. */
export const budgetDe = (categorie: string | null | undefined, enveloppes: A<Enveloppe>[]) => (categorie && enveloppes.find((e) => plat(e.champs.nom) === plat(categorie))?.id) || null;

export const A_CLASSER = 'À classer';
const GENRES: Partial<Record<Recurrent['genre'], string>> = { charge: 'Charges fixes', abonnement: 'Abonnements', facture: 'Factures' };

/** Catégorie d'une opération, d'après ce qui a été renseigné : elle-même, son budget, son échéance ou son don. `null` : rien ne le dit. */
export function categorieDe(m: Mouvement, enveloppes: A<Enveloppe>[], recurrents: A<Recurrent>[]): string | null {
  const e = m.enveloppeId && enveloppes.find((x) => x.id === m.enveloppeId);
  if (e) return e.champs.nom;
  // Une consommation garde le nom de son budget, même après la suppression de celui-ci.
  if (m.categorie) return m.categorie;
  const r = m.recurrentId ? recurrents.find((x) => x.id === m.recurrentId)?.champs : undefined;
  if (r?.categorie) return r.categorie;
  if (m.don) return 'Dons';
  if (m.sens === 'remboursement') return 'Crédits';
  return (r && GENRES[r.genre]) ?? null;
}

export interface Part { nom: string; montant: number; nombre: number; part: number }

/** Dépenses réelles par catégorie, de la plus grande à la plus petite. La somme des parts est exactement le total des dépenses. */
export function repartition(depenses: A<Mouvement>[], enveloppes: A<Enveloppe>[], recurrents: A<Recurrent>[]): Part[] {
  const l = new Map<string, Part>();
  for (const m of depenses) {
    const nom = categorieDe(m.champs, enveloppes, recurrents) ?? A_CLASSER, k = plat(nom), p = l.get(k) ?? { nom, montant: 0, nombre: 0, part: 0 };
    p.montant += m.champs.montantCentimes; p.nombre++;
    l.set(k, p);
  }
  const total = [...l.values()].reduce((t, p) => t + p.montant, 0);
  // Une catégorie entièrement remboursée n'a plus de part.
  return [...l.values()].filter((p) => p.montant > 0).map((p) => ({ ...p, part: p.montant / total })).sort((a, b) => b.montant - a.montant || a.nom.localeCompare(b.nom, 'fr'));
}

/** Pourcentages entiers dont la somme fait toujours 100 (plus forts restes). */
export function pourcents(parts: number[]): number[] {
  const r = parts.map((p) => Math.floor(p * 100 + 1e-9)), manque = parts.length ? 100 - r.reduce((a, b) => a + b, 0) : 0;
  parts.map((p, i) => [p * 100 - r[i]!, i] as const).sort((a, b) => b[0] - a[0]).slice(0, manque).forEach(([, i]) => { r[i]!++; });
  return r;
}
