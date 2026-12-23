import { expect, it } from 'vitest';
import { etatBudget, reglageAu } from '../src/partage/budgets.ts';
import { pourcents, repartition, categorieDe } from '../src/partage/categories.ts';
import { situation, type Donnees } from '../src/partage/finances.ts';
import { verifierFiche, type Ajustement, type Enveloppe, type Mouvement, type Recurrent, type ReglageBudget } from '../src/partage/types-fiches.ts';

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const budget = (plus: Partial<Enveloppe> = {}) => ({ id: id(1), champs: { nom: 'Trajets', budgetCentimes: 10_000, creeLe: '2026-01-10T08:00:00Z', ...plus } as Enveloppe });
const dep = (n: number, centimes: number, jour: string, plus: Partial<Mouvement> = {}) => ({ id: id(n), champs: { sens: 'depense', montantCentimes: centimes, jour, enveloppeId: id(1), creeLe: `${jour}T12:00:00Z`, ...plus } as Mouvement });
const regle = (c: number | null, plus: Partial<ReglageBudget> = {}): ReglageBudget => ({ budgetCentimes: c, periode: 'mensuel', debut: null, fin: null, ...plus });
const aj = (n: number, jour: string, avant: ReglageBudget, apres: ReglageBudget, plus: Partial<Ajustement> = {}) => ({ id: id(n), champs: { enveloppeId: id(1), jour, avant, apres, creeLe: `${jour}T10:00:00.000Z`, ...plus } as Ajustement });

it('budget mensuel : consommé, reste et dépassement, au centime', () => {
  const m = [dep(10, 1_234, '2026-12-01'), dep(11, 2_001, '2026-12-31'), dep(12, 999, '2026-11-30'), dep(13, 500, '2026-12-05', { enveloppeId: null }), dep(14, 700, '2026-12-05', { sens: 'epargne' })];
  expect(etatBudget(budget(), [], m, '2026-12', '2026-12-20')).toMatchObject({ periode: 'mensuel', debut: '2026-12-01', fin: '2026-12-31', budget: 10_000, depense: 3_235, reste: 6_765, nombre: 2, enCours: true, ajuste: false });
  expect(etatBudget(budget(), [], [dep(10, 12_050, '2026-12-01')], '2026-12', '2026-12-20')).toMatchObject({ reste: -2_050 });
  // Un budget inconnu n'a pas de reste, et ne vaut pas zéro.
  expect(etatBudget(budget({ budgetCentimes: null }), [], m, '2026-12', '2026-12-20')).toMatchObject({ budget: null, reste: null, depense: 3_235 });
});

it('modifier un budget ne touche ni les périodes passées ni les opérations', () => {
  const e = budget({ budgetCentimes: 15_000 }), a = [aj(20, '2026-12-10', regle(10_000), regle(15_000), { motif: 'Travaux' })], m = [dep(10, 6_000, '2026-11-05'), dep(11, 6_000, '2026-12-05')], avant = structuredClone(m);
  expect(etatBudget(e, a, m, '2026-11', '2026-12-20')).toMatchObject({ budget: 10_000, reste: 4_000, ajuste: false });
  expect(etatBudget(e, a, m, '2026-12', '2026-12-20')).toMatchObject({ budget: 15_000, reste: 9_000, ajuste: true });
  expect(etatBudget(e, a, m, '2027-01', '2027-01-02')).toMatchObject({ budget: 15_000, ajuste: false });
  // Plusieurs changements, y compris le même jour : chaque période retrouve le sien.
  const e2 = budget({ budgetCentimes: 8_000 }), a2 = [...a, aj(21, '2027-02-03', regle(15_000), regle(9_000)), aj(22, '2027-02-03', regle(9_000), regle(8_000), { creeLe: '2027-02-03T11:00:00.000Z' })];
  expect(['2026-11', '2026-12', '2027-01', '2027-02'].map((x) => etatBudget(e2, a2, m, x, '2027-02-20')!.budget)).toEqual([10_000, 15_000, 15_000, 8_000]);
  expect(reglageAu(e2, a2, '2026-12-09').budgetCentimes).toBe(10_000);
  expect(m).toEqual(avant);
});

it('ajustement exceptionnel : seulement la période en cours', () => {
  const a = [aj(20, '2026-12-10', regle(10_000), regle(13_000), { exceptionnel: true })];
  expect(['2026-11', '2026-12', '2027-01'].map((x) => etatBudget(budget(), a, [], x, '2027-01-20')!.budget)).toEqual([10_000, 13_000, 10_000]);
  // Un changement durable fait ensuite, dans le même mois, reprend la main.
  expect(etatBudget(budget({ budgetCentimes: 20_000 }), [...a, aj(21, '2026-12-12', regle(10_000), regle(20_000))], [], '2026-12', '2026-12-20')!.budget).toBe(20_000);
});

it('budget hebdomadaire, du lundi au dimanche, même à cheval sur deux mois', () => {
  const e = budget({ periode: 'hebdomadaire', budgetCentimes: 5_000 }), m = [dep(10, 1_000, '2026-11-30'), dep(11, 1_500, '2026-12-06'), dep(12, 9_000, '2026-12-07')];
  expect(etatBudget(e, [], m, '2026-12', '2026-12-02')).toMatchObject({ debut: '2026-11-30', fin: '2026-12-06', depense: 2_500, reste: 2_500, semaines: null, enCours: true });
  // Un mois passé réunit les semaines qui y commencent, chacune avec son budget.
  expect(etatBudget(e, [], m, '2026-12', '2027-01-15')).toMatchObject({ debut: '2026-12-07', fin: '2027-01-03', semaines: 4, budget: 20_000, depense: 9_000, enCours: false });
  const change = [aj(20, '2026-12-16', regle(4_000, { periode: 'hebdomadaire' }), regle(5_000, { periode: 'hebdomadaire' }))];
  expect(etatBudget(e, change, [], '2026-12', '2027-01-15')!.budget).toBe(4_000 + 5_000 * 3);
});

it('passer du mois à la semaine garde les mois passés au mois', () => {
  const e = budget({ periode: 'hebdomadaire', budgetCentimes: 3_000 }), a = [aj(20, '2026-12-10', regle(10_000), regle(3_000, { periode: 'hebdomadaire' }))];
  expect(etatBudget(e, a, [], '2026-11', '2026-12-20')).toMatchObject({ periode: 'mensuel', budget: 10_000 });
  expect(etatBudget(e, a, [], '2026-12', '2026-12-20')).toMatchObject({ periode: 'hebdomadaire', budget: 3_000 });
});

it('période personnalisée, et budget jamais inventé avant sa création', () => {
  const e = budget({ periode: 'personnalise', debut: '2026-11-15', fin: '2027-01-15' }), m = [dep(10, 1_000, '2026-11-14'), dep(11, 2_000, '2026-11-15'), dep(12, 3_000, '2027-01-15')];
  expect(etatBudget(e, [], m, '2026-12', '2026-12-20')).toMatchObject({ depense: 5_000, reste: 5_000, enCours: true });
  expect(etatBudget(e, [], m, '2027-02', '2027-02-01')).toBeNull();
  expect(etatBudget(budget(), [], [], '2025-12', '2026-12-20')).toBeNull();
  expect(etatBudget(budget(), [], [dep(10, 100, '2025-12-05')], '2025-12', '2026-12-20')).toMatchObject({ budget: null, depense: 100 });
});

it('réserve le reste des budgets, sans déduire deux fois une échéance de la même catégorie', () => {
  const d = (categorie: string | null): Donnees => ({ soldes: [{ id: id(90), champs: { montantCentimes: 100_000, jour: '2026-12-01', creeLe: '2026-12-01T08:00:00Z' } }], enveloppes: [budget()], mouvements: [dep(10, 2_000, '2026-12-05')], recurrents: [{ id: id(40), champs: { nom: 'Abonnement de train', genre: 'abonnement', montantCentimes: 3_000, debut: '2026-01-28', frequence: 'mensuel', categorie, creeLe: '2026-01-01T00:00:00Z' } as Recurrent }] });
  expect(situation(d(null), '2026-12', '2026-12-20')).toMatchObject({ solde: 98_000, reserve: 8_000, disponible: 98_000 - 3_000 - 8_000 });
  const s = situation(d('trajets'), '2026-12', '2026-12-20');
  expect(s).toMatchObject({ reserve: 5_000, disponible: 98_000 - 3_000 - 5_000 });
  // Une fois payée dans ce budget, le disponible ne bouge pas.
  const paye = d('trajets'); paye.mouvements.push(dep(11, 3_000, '2026-12-20', { recurrentId: id(40), echeance: '2026-12-28' }));
  expect(situation(paye, '2026-12', '2026-12-20').disponible).toBe(s.disponible);
});

it('répartit les dépenses réelles, et les pourcentages font toujours 100', () => {
  const e = [budget()], r = [{ id: id(40), champs: { nom: 'Loyer', genre: 'charge' } as Recurrent }];
  const m = [dep(10, 3_333, '2026-12-01'), dep(11, 3_333, '2026-12-02', { enveloppeId: null, categorie: 'TRAJETS' }), dep(12, 3_334, '2026-12-03', { enveloppeId: null, recurrentId: id(40) }), dep(13, 5_000, '2026-12-04', { enveloppeId: id(99) })];
  const p = repartition(m, e, r);
  expect(p.map((x) => [x.nom, x.montant, x.nombre])).toEqual([['Trajets', 6_666, 2], ['À classer', 5_000, 1], ['Charges fixes', 3_334, 1]]);
  expect(p.reduce((t, x) => t + x.montant, 0)).toBe(15_000);
  expect(pourcents([1 / 3, 1 / 3, 1 / 3])).toEqual([34, 33, 33]);
  expect(pourcents([])).toEqual([]);
  expect(pourcents(p.map((x) => x.part)).reduce((a, b) => a + b, 0)).toBe(100);
  expect(categorieDe({ ...m[3]!.champs }, e, r)).toBeNull();
});

it('les fiches de la première version restent valides, et les nouvelles sont vérifiées', () => {
  const creeLe = '2026-01-01T08:00:00.000Z';
  for (const [type, champs] of [['enveloppe', { nom: 'Courses', budgetCentimes: 30_000, creeLe }], ['coffre', { nom: 'Crédit', genre: 'dette', departCentimes: 100, creeLe }], ['recurrent', { nom: 'Loyer', genre: 'charge', montantCentimes: null, debut: '2026-01-01', frequence: 'mensuel', fin: null, creeLe }], ['mouvement', { sens: 'remboursement', montantCentimes: 1, jour: '2026-01-01', coffreId: id(1), creeLe }], ['mouvement', { sens: 'depense', montantCentimes: 1, jour: '2026-01-01', don: 'sadaqa', creeLe }]] as const) expect(verifierFiche(type, champs), type).toEqual({ ok: true });
  expect(verifierFiche('ajustement', aj(1, '2026-12-01', regle(null), regle(100)).champs)).toEqual({ ok: true });
  for (const c of [0, -1, 1.5]) expect(verifierFiche('enveloppe', { nom: 'x', budgetCentimes: c, creeLe }).ok, String(c)).toBe(false);
});
