import type { Coffre, Enveloppe, Mouvement, Recurrent, Solde } from './types-fiches.ts';

type A<T> = { id: string; champs: T };
export interface Echeance { recurrent: A<Recurrent>; jour: string; reglee: A<Mouvement> | undefined }

const PAS = { mensuel: 1, trimestriel: 3, annuel: 12 } as const;
const somme = (m: { champs: { montantCentimes: number } }[]) => m.reduce((t, x) => t + x.champs.montantCentimes, 0);

/** Effet d'un mouvement sur le compte courant. */
export const effet = (m: Mouvement) => (m.sens === 'revenu' || m.sens === 'retrait' ? m.montantCentimes : -m.montantCentimes);

export function decalerMois(mois: string, n: number): string {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  const t = a * 12 + m - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

/** Jour de l'échéance dans ce mois, s'il y en a une. Le 31 devient le dernier jour des mois plus courts. */
export function occurrence(r: Recurrent, mois: string): string | null {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  const [da, dm, dj] = r.debut.split('-').map(Number) as [number, number, number];
  const ecart = (a - da) * 12 + m - dm;
  if (r.frequence === 'unique' ? ecart !== 0 : ecart < 0 || ecart % PAS[r.frequence] !== 0) return null;
  const jour = `${mois}-${String(Math.min(dj, new Date(Date.UTC(a, m, 0)).getUTCDate())).padStart(2, '0')}`;
  return r.fin && jour > r.fin ? null : jour;
}

/** Le même identifiant à chaque appui : une échéance ne peut pas être réglée deux fois. */
export const idReglement = (recurrentId: string, jour: string) => `${jour.replaceAll('-', '')}${recurrentId.slice(8)}`;

export function echeances(recurrents: A<Recurrent>[], mouvements: A<Mouvement>[], mois: string): Echeance[] {
  return recurrents.flatMap((r) => {
    const jour = occurrence(r.champs, mois);
    return jour ? [{ recurrent: r, jour, reglee: mouvements.find((m) => m.champs.recurrentId === r.id && m.champs.echeance === jour) }] : [];
  }).sort((x, y) => x.jour.localeCompare(y.jour));
}

export interface Donnees { mouvements: A<Mouvement>[]; recurrents: A<Recurrent>[]; enveloppes: A<Enveloppe>[]; soldes: A<Solde>[] }

/**
 * Situation d'un mois. Chaque somme garde son sens :
 * - prévu : échéances à payer, pas encore réglées ;
 * - réservé : ce qui reste dans les enveloppes ;
 * - dépensé : dépenses et remboursements réellement notés ;
 * - solde : dernier solde relevé, plus les mouvements notés depuis ;
 * - disponible : solde moins prévu moins réservé. Sans solde relevé, il part des revenus du mois.
 * `null` signifie « non renseigné » et ne vaut jamais zéro.
 */
export function situation(d: Donnees, mois: string) {
  const duMois = d.mouvements.filter((m) => m.champs.jour.startsWith(mois));
  const de = (...sens: Mouvement['sens'][]) => duMois.filter((m) => sens.includes(m.champs.sens));
  const attente = echeances(d.recurrents, d.mouvements, mois).filter((e) => !e.reglee);
  const total = (l: Echeance[]) => ({
    montant: l.reduce((t, e) => t + (e.recurrent.champs.montantCentimes ?? 0), 0), nombre: l.length,
    inconnus: l.filter((e) => e.recurrent.champs.montantCentimes == null).length,
  });
  const enveloppes = d.enveloppes.map((e) => {
    const depense = somme(de('depense').filter((m) => m.champs.enveloppeId === e.id));
    return { ...e, depense, reste: e.champs.budgetCentimes == null ? null : e.champs.budgetCentimes - depense };
  });
  const prevu = total(attente.filter((e) => e.recurrent.champs.genre !== 'revenu'));
  const reserve = enveloppes.reduce((t, e) => t + Math.max(0, e.reste ?? 0), 0);

  const releve = [...d.soldes].sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe))[0]?.champs;
  // Le jour du relevé, seuls les mouvements notés après lui s'ajoutent : les autres y sont déjà.
  const solde = releve ? releve.montantCentimes + d.mouvements.filter((m) => m.champs.jour > releve.jour || (m.champs.jour === releve.jour && m.champs.creeLe > releve.creeLe)).reduce((t, m) => t + effet(m.champs), 0) : null;
  const base = solde ?? (de('revenu').length ? duMois.reduce((t, m) => t + effet(m.champs), 0) : null);

  return {
    duMois, enveloppes, prevu, reserve, releve, solde,
    attendu: total(attente.filter((e) => e.recurrent.champs.genre === 'revenu')),
    revenus: de('revenu').length ? somme(de('revenu')) : null,
    depense: de('depense', 'remboursement').length ? somme(de('depense', 'remboursement')) : null,
    disponible: base === null ? null : base - prevu.montant - reserve,
  };
}

/** Épargné jusqu'ici, ou restant dû. `null` quand le point de départ d'une dette est inconnu. */
export function etatCoffre(c: A<Coffre>, mouvements: A<Mouvement>[]) {
  const lies = mouvements.filter((m) => m.champs.coffreId === c.id);
  const t = (s: Mouvement['sens']) => somme(lies.filter((m) => m.champs.sens === s));
  if (c.champs.genre === 'epargne') return { montant: (c.champs.departCentimes ?? 0) + t('epargne') - t('retrait'), verse: t('epargne') };
  return { montant: c.champs.departCentimes == null ? null : Math.max(0, c.champs.departCentimes - t('remboursement')), verse: t('remboursement') };
}
