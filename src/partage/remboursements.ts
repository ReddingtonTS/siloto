import type { Mouvement } from './types-fiches.ts';

type A<T> = { id: string; champs: T };

/** Remboursements liés à chaque achat encore présent. Un remboursement dont l'achat a été supprimé n'est déduit de rien. */
export function remboursementsPar<M extends A<Mouvement>>(mouvements: M[]): Map<string, M[]> {
  const achats = new Set(mouvements.filter((m) => m.champs.sens === 'depense').map((m) => m.id)), l = new Map<string, M[]>();
  for (const m of mouvements) { const a = m.champs.sens === 'avoir' && m.champs.rembourseId; if (a && achats.has(a)) l.set(a, [...(l.get(a) ?? []), m]); }
  return l;
}

export interface CoutAchat { achat: number; rembourse: number; net: number; /** Reçu en plus du montant de l'achat. */ enTrop: number; nombre: number }
/** Coût réel d'un achat. Il ne descend pas sous zéro : ce qui est reçu en plus est dit à part. */
export function coutAchat(achat: A<Mouvement>, remboursements: A<Mouvement>[] = []): CoutAchat {
  const c = achat.champs.montantCentimes, rembourse = remboursements.reduce((t, m) => t + m.champs.montantCentimes, 0);
  return { achat: c, rembourse, net: Math.max(0, c - rembourse), enTrop: Math.max(0, rembourse - c), nombre: remboursements.length };
}

/**
 * Les mêmes opérations, avec chaque achat compté à son coût net. Le remboursement réduit la dépense à la date de l'achat, donc dans le budget et le mois de cet achat.
 * Rien n'est modifié dans les fiches : ne sert qu'à compter les dépenses, jamais le solde.
 */
export function auNet<M extends A<Mouvement>>(mouvements: M[]): M[] {
  const liens = remboursementsPar(mouvements);
  return liens.size ? mouvements.map((m) => { const r = liens.get(m.id); return r ? { ...m, champs: { ...m.champs, montantCentimes: coutAchat(m, r).net } } : m; }) : mouvements;
}

/** Ce qu'il reste à rembourser d'un achat, sans compter le remboursement `sauf` que l'on est en train de corriger. */
export const resteARembourser = (achat: A<Mouvement>, mouvements: A<Mouvement>[], sauf?: string) => Math.max(0, achat.champs.montantCentimes - mouvements.filter((m) => m.id !== sauf && m.champs.sens === 'avoir' && m.champs.rembourseId === achat.id).reduce((t, m) => t + m.champs.montantCentimes, 0));
