import { etatBudget, type EtatBudget } from './budgets.ts';
import { budgetDe } from './categories.ts';
import { auNet } from './remboursements.ts';
import { decaler, jourDe } from './salat.ts';
import type { Ajustement, Coffre, Enveloppe, Mouvement, Recurrent, Solde } from './types-fiches.ts';

type A<T> = { id: string; champs: T };
export interface Echeance { recurrent: A<Recurrent>; jour: string; reglee: A<Mouvement> | undefined }

const PAS = { mensuel: 1, bimestriel: 2, trimestriel: 3, semestriel: 6, annuel: 12 } as const;
const somme = (m: { champs: { montantCentimes: number } }[]) => m.reduce((t, x) => t + x.champs.montantCentimes, 0);

const ENTREES: readonly Mouvement['sens'][] = ['revenu', 'retrait', 'rendu', 'avoir', 'virementEntrant'];
export const entre = (sens: Mouvement['sens']) => ENTREES.includes(sens);
/** Effet d'un mouvement sur le compte qui l'a porté. */
export const effet = (m: Mouvement) => (entre(m.sens) ? m.montantCentimes : -m.montantCentimes);
/** Les prêts à des personnes sont un simple carnet : ils ne comptent dans aucun calcul, ni total, ni solde, ni budget, ni bilan. */
export const estCarnet = (m: Mouvement) => m.sens === 'pret' || m.sens === 'rendu';
/** Effet sur le compte dont le solde est relevé. */
export const effetSolde = (m: Mouvement) => (m.horsSolde || estCarnet(m) ? 0 : effet(m));
/** Dépense de consommation, ou remboursement d'une ancienne dette. Ni épargne, ni prêt, ni virement interne. */
export const estDepense = (m: Mouvement) => m.sens === 'depense' || m.sens === 'remboursement';

export function decalerMois(mois: string, n: number): string {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  const t = a * 12 + m - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

const suspendue = (r: Recurrent, jour: string) => (r.pauses ?? []).some((p) => p.debut <= jour && (!p.fin || jour <= p.fin));
export const enPause = (r: Recurrent, aujourdhui: string) => suspendue(r, aujourdhui);

/** Jours où une échéance tombe dans ce mois, suspensions comprises. Le 31 devient le dernier jour des mois plus courts. */
function jours(r: Recurrent, mois: string): string[] {
  const [a, m] = mois.split('-').map(Number) as [number, number], dernier = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const [da, dm, dj] = r.debut.split('-').map(Number) as [number, number, number], dire = (j: number) => `${mois}-${String(j).padStart(2, '0')}`;
  const garder = (j: string) => j >= r.debut && !(r.fin && j > r.fin);
  if (r.frequence === 'hebdomadaire') {
    const ecart = Math.round((Date.UTC(a, m - 1, 1) - Date.UTC(da, dm - 1, dj)) / 86_400_000), premier = 1 + ((7 - (((ecart % 7) + 7) % 7)) % 7);
    return Array.from({ length: Math.floor((dernier - premier) / 7) + 1 }, (_, i) => dire(premier + i * 7)).filter(garder);
  }
  const ecart = (a - da) * 12 + m - dm;
  if (r.frequence === 'unique' ? ecart !== 0 : ecart < 0 || ecart % PAS[r.frequence] !== 0) return [];
  return [dire(Math.min(dj, dernier))].filter(garder);
}
export const occurrences = (r: Recurrent, mois: string) => jours(r, mois).filter((j) => !suspendue(r, j));
export const occurrence = (r: Recurrent, mois: string): string | null => occurrences(r, mois)[0] ?? null;

/** Le même identifiant à chaque appui : une échéance ne peut pas être réglée deux fois. */
export const idReglement = (recurrentId: string, jour: string) => `${jour.replaceAll('-', '')}${recurrentId.slice(8)}`;

export function echeances(recurrents: A<Recurrent>[], mouvements: A<Mouvement>[], mois: string): Echeance[] {
  return recurrents.flatMap((r) => jours(r.champs, mois).flatMap((jour) => {
    const reglee = mouvements.find((m) => m.champs.recurrentId === r.id && m.champs.echeance === jour);
    // Une échéance déjà réglée reste visible, même si elle a été suspendue ensuite.
    return reglee || !suspendue(r.champs, jour) ? [{ recurrent: r, jour, reglee }] : [];
  })).sort((x, y) => x.jour.localeCompare(y.jour));
}

/** Échéances pas encore réglées : d'abord celles du mois dernier et passées, puis celles à venir, sur `mois` mois. */
export function prochaines(recurrents: A<Recurrent>[], mouvements: A<Mouvement>[], aujourdhui: string, mois = 3): Echeance[] {
  const ici = aujourdhui.slice(0, 7);
  return Array.from({ length: mois + 1 }, (_, i) => decalerMois(ici, i - 1)).flatMap((m) => echeances(recurrents, mouvements, m)).filter((e) => !e.reglee);
}
/** Échéances pas encore réglées à quelques jours d'une date. */
export const prochainesAutour = (recurrents: A<Recurrent>[], mouvements: A<Mouvement>[], jour: string, ecart: number): Echeance[] => {
  const debut = decaler(jour, -ecart), fin = decaler(jour, ecart);
  return [...new Set([debut.slice(0, 7), fin.slice(0, 7)])].flatMap((m) => echeances(recurrents, mouvements, m)).filter((e) => !e.reglee && e.jour >= debut && e.jour <= fin);
};
/** Échéances dont le rappel choisi est arrivé. Une échéance passée n'est pas rappelée ici. */
export const aRappeler = (recurrents: A<Recurrent>[], mouvements: A<Mouvement>[], aujourdhui: string) => prochaines(recurrents, mouvements, aujourdhui).filter((e) => {
  const n = e.recurrent.champs.rappelJours;
  return n != null && e.jour >= aujourdhui && Math.round((Date.parse(e.jour) - Date.parse(aujourdhui)) / 86_400_000) <= n;
});

/**
 * Le calendrier d'un versement mensuel qui compte dès ce mois. Un versement le 31, configuré pendant un mois plus court, part du 31 du mois
 * d'avant, suspendu ce mois-là : il garde ainsi son vrai jour les mois suivants, sans rien ajouter au passé.
 */
export function versementMensuel(mois: string, jour: number): Pick<Recurrent, 'debut' | 'pauses'> {
  const dire = (m: string, j: number) => `${m}-${String(j).padStart(2, '0')}`;
  for (let m = mois; ; m = decalerMois(m, -1)) {
    const [a, n] = m.split('-').map(Number) as [number, number];
    if (new Date(Date.UTC(a, n, 0)).getUTCDate() >= jour) return { debut: dire(m, jour), pauses: m === mois ? null : [{ debut: dire(m, 1), fin: decaler(`${mois}-01`, -1) }] };
  }
}

export interface RevenuFixe { recurrent: A<Recurrent>; jour: string; prevu: number | null; recu: A<Mouvement> | undefined }
/**
 * Revenus d'un mois. Un revenu fixe compte pour son montant configuré, quel que soit le jour où l'on regarde : rien n'est à confirmer.
 * Rien n'est écrit non plus. Le versement réel, s'il est noté ou importé, est rapproché du revenu fixe au lieu de s'y ajouter :
 * par son lien, sinon parce qu'il a exactement le même montant ce mois-là.
 */
export function revenusDuMois(recurrents: A<Recurrent>[], mouvements: A<Mouvement>[], mois: string) {
  const sources = new Set(recurrents.filter((r) => r.champs.genre === 'revenu').map((r) => r.id));
  const lie = (m: A<Mouvement>) => !!m.champs.recurrentId && sources.has(m.champs.recurrentId);
  // Un salaire de décembre versé début janvier reste celui de décembre.
  const reste = mouvements.filter((m) => m.champs.sens === 'revenu' && ((lie(m) && m.champs.echeance) || m.champs.jour).startsWith(mois));
  const prendre = (f: (m: A<Mouvement>) => boolean) => { const i = reste.findIndex(f); return i < 0 ? undefined : reste.splice(i, 1)[0]; };
  const fixes: RevenuFixe[] = recurrents.filter((r) => sources.has(r.id)).flatMap((r) => occurrences(r.champs, mois).map((jour) => ({ recurrent: r, jour, prevu: r.champs.montantCentimes ?? null, recu: prendre((m) => m.champs.recurrentId === r.id && m.champs.echeance === jour) })));
  for (const f of fixes) f.recu ??= prendre((m) => m.champs.recurrentId === f.recurrent.id);
  for (const f of fixes) f.recu ??= prendre(lie) ?? prendre((m) => m.champs.montantCentimes === f.prevu);
  const valeur = (f: RevenuFixe) => f.prevu ?? f.recu?.champs.montantCentimes ?? 0;
  return {
    fixes, autres: reste, total: fixes.reduce((t, f) => t + valeur(f), 0) + somme(reste),
    /** Ce qui a vraiment été noté comme reçu. */
    recu: somme(fixes.flatMap((f) => (f.recu ? [f.recu] : []))) + somme(reste),
  };
}

export interface Donnees { mouvements: A<Mouvement>[]; recurrents: A<Recurrent>[]; enveloppes: A<Enveloppe>[]; soldes: A<Solde>[]; ajustements?: A<Ajustement>[] }

/**
 * Situation d'un mois :
 * - revenus : les revenus fixes configurés, plus les autres revenus notés ;
 * - dépenses : ce qui est vraiment noté, consommations de budget comprises, à son coût net. Jamais une limite de budget, l'épargne, un prêt ni un virement interne ;
 * - solde : dernier solde relevé, plus les mouvements notés depuis. Ni un budget, ni une échéance à venir, ni un prêt ne le change.
 * `null` signifie « non renseigné » et ne vaut jamais zéro.
 */
export function situation(d: Donnees, mois: string, aujourdhui = jourDe(new Date())) {
  const duMois = d.mouvements.filter((m) => m.champs.jour.startsWith(mois) && !estCarnet(m.champs));
  const depenses = duMois.filter((m) => estDepense(m.champs)), nettes = auNet(d.mouvements).filter((m) => estDepense(m.champs) && m.champs.jour.startsWith(mois));
  const attente = echeances(d.recurrents, d.mouvements, mois).filter((e) => !e.reglee && e.recurrent.champs.genre !== 'revenu');
  const enveloppes = d.enveloppes.flatMap((e): (A<Enveloppe> & EtatBudget)[] => { const x = etatBudget(e, d.ajustements ?? [], d.mouvements, mois, aujourdhui); return x ? [{ ...e, ...x }] : []; });
  const releve = [...d.soldes].sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe))[0]?.champs;
  // Le jour du relevé, seuls les mouvements notés à la main après lui s'ajoutent : les autres y sont déjà.
  const depuis = releve ? d.mouvements.filter((m) => m.champs.jour > releve.jour || (m.champs.jour === releve.jour && !m.champs.banque && m.champs.creeLe > releve.creeLe)).map((m) => effetSolde(m.champs)) : [];
  const entrees = depuis.filter((c) => c > 0).reduce((t, c) => t + c, 0), sorties = depuis.filter((c) => c < 0).reduce((t, c) => t - c, 0);
  return {
    duMois, enveloppes, releve, entrees, sorties, solde: releve ? releve.montantCentimes + entrees - sorties : null,
    revenus: revenusDuMois(d.recurrents, d.mouvements, mois),
    /** Coût net : un achat remboursé compte pour ce qu'il a vraiment coûté. */
    depense: nettes.length ? somme(nettes) : null,
    /** Déjà déduit de `depense`. */
    rembourse: somme(depenses) - somme(nettes),
    /** Échéances du mois pas encore confirmées. À titre d'information : elles ne sont déduites de rien. */
    prevu: { montant: attente.reduce((t, e) => t + (e.recurrent.champs.montantCentimes ?? 0), 0), nombre: attente.length, inconnus: attente.filter((e) => e.recurrent.champs.montantCentimes == null).length },
  };
}

/** Épargné jusqu'ici, ou restant dû. `null` quand le point de départ d'une dette est inconnu. */
export function etatCoffre(c: A<Coffre>, mouvements: A<Mouvement>[]) {
  const lies = mouvements.filter((m) => m.champs.coffreId === c.id);
  const t = (s: Mouvement['sens']) => somme(lies.filter((m) => m.champs.sens === s));
  if (c.champs.genre === 'epargne') return { montant: (c.champs.departCentimes ?? 0) + t('epargne') - t('retrait'), verse: t('epargne') };
  return { montant: c.champs.departCentimes == null ? null : Math.max(0, c.champs.departCentimes - t('remboursement')), verse: t('remboursement') };
}

/**
 * La mensualité d'un crédit est une échéance ordinaire, dont l'identifiant se déduit de celui du crédit : aucun champ de plus,
 * et deux appareils qui la créent chacun de leur côté obtiennent la même fiche.
 */
export const idMensualite = (coffreId: string) => ((parseInt(coffreId.slice(0, 8), 16) ^ 0x5c5c5c5c) >>> 0).toString(16).padStart(8, '0') + coffreId.slice(8);
export const creditDe = (recurrentId: string, coffres: A<Coffre>[]) => coffres.find((c) => c.champs.genre === 'dette' && idMensualite(c.id) === recurrentId);
/** Les échéances à suivre : un crédit entièrement remboursé n'en a plus après son dernier paiement. */
export function aSuivre(recurrents: A<Recurrent>[], coffres: A<Coffre>[], mouvements: A<Mouvement>[]): A<Recurrent>[] {
  return recurrents.map((r) => {
    const c = creditDe(r.id, coffres);
    if (!c || etatCoffre(c, mouvements).montant !== 0) return r;
    const dernier = mouvements.filter((m) => m.champs.coffreId === c.id).flatMap((m) => [m.champs.jour, m.champs.echeance ?? '']).sort().at(-1) || decaler(r.champs.debut, -1);
    return { ...r, champs: { ...r.champs, fin: r.champs.fin && r.champs.fin < dernier ? r.champs.fin : dernier } };
  });
}
/** Ce que devient une échéance réglée. Celle d'un crédit réduit aussi ce qu'il reste à rembourser. */
export function reglement(r: A<Recurrent>, coffres: A<Coffre>[], enveloppes: A<Enveloppe>[]): Pick<Mouvement, 'sens' | 'enveloppeId' | 'coffreId'> {
  const credit = creditDe(r.id, coffres);
  if (credit) return { sens: 'remboursement', enveloppeId: null, coffreId: credit.id };
  return r.champs.genre === 'revenu' ? { sens: 'revenu', enveloppeId: null } : { sens: 'depense', enveloppeId: budgetDe(r.champs.categorie, enveloppes) };
}
/** Total des crédits en cours : ce qu'il reste à rembourser, et ce qui part chaque mois. */
export function totalCredits(coffres: A<Coffre>[], recurrents: A<Recurrent>[], mouvements: A<Mouvement>[]) {
  const l = coffres.filter((c) => c.champs.genre === 'dette').map((c) => ({ ...c, etat: etatCoffre(c, mouvements), mensualite: recurrents.find((r) => r.id === idMensualite(c.id)) })), enCours = l.filter((c) => c.etat.montant !== 0);
  return { liste: l, nombre: enCours.length, montant: enCours.reduce((t, c) => t + (c.etat.montant ?? 0), 0), inconnus: enCours.filter((c) => c.etat.montant === null).length, mensuel: enCours.reduce((t, c) => t + (c.mensualite?.champs.montantCentimes ?? 0), 0) };
}

export type StatutPret = 'enCours' | 'partiel' | 'rembourse';
/** Un prêt accordé : ce qui a été prêté, rendu, et ce qu'il reste à récupérer. Tout vient des mouvements, rien n'est noté deux fois. */
export function etatPret(c: A<Coffre>, mouvements: A<Mouvement>[]) {
  const lies = mouvements.filter((m) => m.champs.coffreId === c.id).sort((a, b) => a.champs.jour.localeCompare(b.champs.jour) || a.champs.creeLe.localeCompare(b.champs.creeLe));
  const depart = lies.filter((m) => m.champs.sens === 'pret'), retours = lies.filter((m) => m.champs.sens === 'rendu'), prete = depart.length ? somme(depart) : null, rendu = somme(retours);
  const reste = prete === null ? null : Math.max(0, prete - rendu);
  return { depart, retours, prete, rendu, reste, enTrop: prete === null ? 0 : Math.max(0, rendu - prete), jour: depart[0]?.champs.jour ?? null, statut: (reste === 0 ? 'rembourse' : retours.length ? 'partiel' : 'enCours') as StatutPret };
}
