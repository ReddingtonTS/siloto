import { auNet } from './remboursements.ts';
import { decaler, lundi } from './salat.ts';
import type { Ajustement, Enveloppe, Mouvement, ReglageBudget } from './types-fiches.ts';

type A<T> = { id: string; champs: T };

export const finDeMois = (mois: string) => { const [a, m] = mois.split('-').map(Number) as [number, number]; return `${mois}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`; };
export const reglageDe = (e: Enveloppe): ReglageBudget => ({ budgetCentimes: e.budgetCentimes ?? null, periode: e.periode ?? 'mensuel', debut: e.debut ?? null, fin: e.fin ?? null, renouvele: e.renouvele ?? null });

const ordre = (a: A<Ajustement>, b: A<Ajustement>) => a.champs.jour.localeCompare(b.champs.jour) || a.champs.creeLe.localeCompare(b.champs.creeLe);
export const ajustementsDe = (id: string, l: A<Ajustement>[]) => l.filter((a) => a.champs.enveloppeId === id).sort(ordre);

/** Réglage durable à la fin de ce jour : celui d'avant le premier changement qui l'a suivi, sinon le réglage actuel. */
export function reglageAu(e: A<Enveloppe>, ajustements: A<Ajustement>[], jour: string): ReglageBudget {
  return ajustementsDe(e.id, ajustements).find((a) => !a.champs.exceptionnel && a.champs.jour > jour)?.champs.avant ?? reglageDe(e.champs);
}

/** Budget d'une période : le réglage durable à sa fin, sauf ajustement exceptionnel fait depuis dans cette même période. */
function montantDe(e: A<Enveloppe>, ajustements: A<Ajustement>[], debut: string, fin: string): { budget: number | null; ajuste: boolean } {
  const dedans = ajustementsDe(e.id, ajustements).filter((a) => a.champs.jour >= debut && a.champs.jour <= fin), dernier = [...dedans].sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe)).at(-1);
  if (dernier?.champs.exceptionnel) return { budget: dernier.champs.apres.budgetCentimes ?? null, ajuste: true };
  return { budget: reglageAu(e, ajustements, fin).budgetCentimes ?? null, ajuste: dedans.length > 0 };
}

/** Le même jour, `n` mois plus tard. Le 31 devient le dernier jour des mois plus courts. */
function decalerJourMois(jour: string, n: number): string {
  const [a, m, j] = jour.split('-').map(Number) as [number, number, number], t = a * 12 + m - 1 + n, mois = `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`, fin = finDeMois(mois);
  return `${mois}-${String(j).padStart(2, '0')}` > fin ? fin : `${mois}-${String(j).padStart(2, '0')}`;
}
/** Combien de mois entiers couvre une période, du 5 janvier au 4 février par exemple. `null` : elle se compte en jours. */
function moisEntiers(debut: string, fin: string): number | null {
  const suite = decaler(fin, 1), [a, m] = debut.split('-').map(Number) as [number, number], [b, n] = suite.split('-').map(Number) as [number, number], ecart = (b - a) * 12 + n - m;
  return ecart > 0 && decalerJourMois(debut, ecart) === suite ? ecart : null;
}
/** Le cycle qui contient ce jour, pour une période personnalisée. `null` : avant la première, ou après la seule qui existe. */
export function cycleAu(r: ReglageBudget, jour: string): { debut: string; fin: string } | null {
  if (!r.debut || !r.fin || r.fin < r.debut || jour < r.debut) return null;
  if (jour <= r.fin) return { debut: r.debut, fin: r.fin };
  if (!r.renouvele) return null;
  const pas = moisEntiers(r.debut, r.fin);
  if (pas) {
    // Toujours compté depuis la première date : un cycle qui commence le 31 retrouve son 31 après un mois court.
    const debut = (k: number) => decalerJourMois(r.debut!, k * pas), [a, m] = r.debut.split('-').map(Number) as [number, number], [b, n] = jour.split('-').map(Number) as [number, number];
    let k = Math.floor(((b - a) * 12 + n - m) / pas); if (debut(k) > jour) k--;
    return { debut: debut(k), fin: decaler(debut(k + 1), -1) };
  }
  const duree = ecartJours(r.debut, r.fin) + 1, d = decaler(r.debut, Math.floor(ecartJours(r.debut, jour) / duree) * duree);
  return { debut: d, fin: decaler(d, duree - 1) };
}
const ecartJours = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export interface EtatBudget {
  periode: 'mensuel' | 'hebdomadaire' | 'personnalise'; debut: string; fin: string;
  /** Périodes réunies, quand plusieurs commencent dans un autre mois que le mois en cours. */
  semaines: number | null;
  budget: number | null; depense: number; reste: number | null; nombre: number;
  /** Modifié pendant cette période. */
  ajuste: boolean;
  /** La période contient aujourd'hui. */
  enCours: boolean;
}

/**
 * Situation d'une enveloppe pour un mois affiché. `null` : elle n'existait pas encore, ou sa période personnalisée ne touche pas ce mois.
 * Un budget n'est jamais une dépense : seules les opérations rattachées à l'enveloppe comptent.
 */
export function etatBudget(e: A<Enveloppe>, ajustements: A<Ajustement>[], mouvements: A<Mouvement>[], mois: string, aujourdhui: string): EtatBudget | null {
  const courant = aujourdhui.slice(0, 7) === mois, finMois = finDeMois(mois), nee = e.champs.creeLe.slice(0, 10);
  const r = reglageAu(e, ajustements, courant ? aujourdhui : finMois), periode = r.periode ?? 'mensuel';
  // Un achat remboursé ne consomme que son coût net.
  const siennes = auNet(mouvements).filter((m) => m.champs.enveloppeId === e.id && m.champs.sens === 'depense');
  const entre = (debut: string, fin: string) => { const l = siennes.filter((m) => m.champs.jour >= debut && m.champs.jour <= fin); return { depense: l.reduce((t, m) => t + m.champs.montantCentimes, 0), nombre: l.length }; };
  const etat = (debut: string, fin: string, semaines: number | null, budget: number | null, ajuste: boolean): EtatBudget => {
    const { depense, nombre } = entre(debut, fin);
    return { periode, debut, fin, semaines, budget, depense, nombre, reste: budget === null ? null : budget - depense, ajuste, enCours: debut <= aujourdhui && aujourdhui <= fin };
  };
  if (periode === 'personnalise' && r.debut && r.fin) {
    const montre = (c: { debut: string; fin: string }) => { const { budget, ajuste } = montantDe(e, ajustements, c.debut, c.fin); return etat(c.debut, c.fin, null, budget, ajuste); };
    if (!r.renouvele) return r.debut > finMois || r.fin < `${mois}-01` ? null : montre({ debut: r.debut, fin: r.fin });
    if (courant) { const c = cycleAu(r, aujourdhui) ?? (r.debut <= finMois ? cycleAu(r, r.debut) : null); return c && montre(c); }
    // Un autre mois : les cycles qui y commencent, sinon celui qui le traverse.
    const cycles: { debut: string; fin: string }[] = [];
    for (let c = cycleAu(r, `${mois}-01`) ?? cycleAu(r, r.debut); c && c.debut <= finMois; c = cycleAu(r, decaler(c.fin, 1))) if (c.debut >= `${mois}-01`) cycles.push(c);
    if (cycles.length < 2) { const c = cycles[0] ?? cycleAu(r, `${mois}-01`); return c && montre(c); }
    const l = cycles.map((c) => montantDe(e, ajustements, c.debut, c.fin));
    return etat(cycles[0]!.debut, cycles.at(-1)!.fin, cycles.length, l.every((b) => b.budget !== null) ? l.reduce((t, b) => t + b.budget!, 0) : null, l.some((b) => b.ajuste));
  }
  if (periode === 'hebdomadaire') {
    if (courant) { const d = lundi(aujourdhui), f = decaler(d, 6), { budget, ajuste } = montantDe(e, ajustements, d, f); return etat(d, f, null, budget, ajuste); }
    // Un autre mois : les semaines qui y commencent, chacune avec son propre budget.
    let d = lundi(`${mois}-01`); if (d < `${mois}-01`) d = decaler(d, 7);
    let debut: string | null = null; const budgets: ReturnType<typeof montantDe>[] = [];
    for (; d <= finMois; d = decaler(d, 7)) {
      // Les semaines d'avant la création, ou d'avant le passage à la semaine, n'ont pas de budget hebdomadaire.
      if (decaler(d, 6) < nee || reglageAu(e, ajustements, decaler(d, 6)).periode !== 'hebdomadaire') continue;
      debut ??= d; budgets.push(montantDe(e, ajustements, d, decaler(d, 6)));
    }
    if (!debut) { const x = etat(`${mois}-01`, finMois, null, null, false); return x.nombre ? x : null; }
    return etat(debut, decaler(d, -1), budgets.length, budgets.every((b) => b.budget !== null) ? budgets.reduce((t, b) => t + b.budget!, 0) : null, budgets.some((b) => b.ajuste));
  }
  // Le budget n'existait pas encore : il n'est pas inventé après coup.
  const { budget, ajuste } = finMois < nee ? { budget: null, ajuste: false } : montantDe(e, ajustements, `${mois}-01`, finMois);
  const x = etat(`${mois}-01`, finMois, null, budget, ajuste);
  return finMois < nee && !x.nombre ? null : x;
}

/** La période en cours d'un budget à un jour donné. `null` : aucune à cette date. */
export function periodeAu(e: A<Enveloppe>, ajustements: A<Ajustement>[], jour: string): { debut: string; fin: string } | null {
  const r = reglageAu(e, ajustements, jour), periode = r.periode ?? 'mensuel';
  if (periode === 'personnalise' && r.debut && r.fin) return cycleAu(r, jour);
  if (periode === 'hebdomadaire') { const d = lundi(jour); return { debut: d, fin: decaler(d, 6) }; }
  return { debut: `${jour.slice(0, 7)}-01`, fin: finDeMois(jour.slice(0, 7)) };
}
export interface PeriodePassee { debut: string; fin: string; budget: number | null; depense: number; mouvements: A<Mouvement>[] }
/** Les périodes terminées avant ce jour, dès la première choisie pour un budget personnalisé et dès la création du budget sinon, de la plus récente à la plus ancienne, avec le budget qu'elles avaient. Chaque consommation paraît dans une seule. */
export function periodesPassees(e: A<Enveloppe>, ajustements: A<Ajustement>[], mouvements: A<Mouvement>[], avant: string, combien = 24): PeriodePassee[] {
  const siennes = auNet(mouvements).filter((m) => m.champs.enveloppeId === e.id && m.champs.sens === 'depense').sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe));
  const nee = e.champs.creeLe.slice(0, 10), origine = [nee, ...siennes.map((m) => m.champs.jour)].sort()[0]!, l: PeriodePassee[] = [];
  for (let jour = decaler(avant, -1); jour >= origine && l.length < combien;) {
    const p = periodeAu(e, ajustements, jour);
    // Hors de toute période : on saute à la dernière consommation plus ancienne, réunie avec celles de son mois.
    if (!p) { const m = siennes.find((x) => x.champs.jour <= jour); if (!m) break; const debut = `${m.champs.jour.slice(0, 7)}-01`, dedans = siennes.filter((x) => x.champs.jour >= debut && x.champs.jour <= jour); l.push({ debut, fin: m.champs.jour, budget: null, depense: dedans.reduce((t, x) => t + x.champs.montantCentimes, 0), mouvements: dedans }); jour = decaler(debut, -1); continue; }
    const fin = p.fin < jour ? p.fin : jour, dedans = siennes.filter((x) => x.champs.jour >= p.debut && x.champs.jour <= fin);
    if (dedans.length || fin >= nee) l.push({ debut: p.debut, fin, budget: fin < nee && reglageAu(e, ajustements, jour).periode !== 'personnalise' ? null : montantDe(e, ajustements, p.debut, fin).budget, depense: dedans.reduce((t, x) => t + x.champs.montantCentimes, 0), mouvements: dedans });
    jour = decaler(p.debut, -1);
  }
  return l;
}
