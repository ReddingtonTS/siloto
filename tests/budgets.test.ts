import { expect, it } from 'vitest';
import { cycleAu, etatBudget, periodesPassees, reglageAu, reglageDe } from '../src/partage/budgets.ts';
import { pourcents, repartition, categorieDe } from '../src/partage/categories.ts';
import { situation, type Donnees } from '../src/partage/finances.ts';
import { decaler } from '../src/partage/salat.ts';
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

it('période choisie qui recommence seule : du 5 au 4, historique et anciens montants gardés', () => {
  const e = budget({ periode: 'personnalise', debut: '2026-01-05', fin: '2026-02-04', renouvele: true, budgetCentimes: 60_000, creeLe: '2026-01-05T08:00:00Z' });
  const m = [dep(10, 15_000, '2026-01-05'), dep(11, 5_000, '2026-02-04'), dep(12, 7_000, '2026-02-05'), dep(13, 1_000, '2026-03-04')], avant = structuredClone(m);
  expect(etatBudget(e, [], [m[0]!], '2026-01', '2026-01-20')).toMatchObject({ debut: '2026-01-05', fin: '2026-02-04', depense: 15_000, reste: 45_000, enCours: true });
  expect(etatBudget(e, [], m, '2026-02', '2026-02-04')).toMatchObject({ debut: '2026-01-05', depense: 20_000, reste: 40_000 });
  expect(etatBudget(e, [], m, '2026-02', '2026-02-05')).toMatchObject({ debut: '2026-02-05', fin: '2026-03-04', depense: 8_000, reste: 52_000 });
  // Un changement de montant vaut pour le cycle en cours et les suivants, jamais pour les anciens.
  const change = { ...e, champs: { ...e.champs, budgetCentimes: 70_000 } }, r = reglageDe(e.champs), a = [aj(20, '2026-02-10', r, { ...r, budgetCentimes: 70_000 })];
  expect(etatBudget(change, a, m, '2026-02', '2026-02-20')!.budget).toBe(70_000);
  expect(periodesPassees(change, a, m, '2026-03-05').map((p) => [p.debut, p.fin, p.budget, p.depense, p.mouvements.length])).toEqual([['2026-02-05', '2026-03-04', 70_000, 8_000, 2], ['2026-01-05', '2026-02-04', 60_000, 20_000, 2]]);
  expect(m).toEqual(avant);
  // Sans renouvellement, comme avant : une seule période.
  expect(cycleAu({ ...r, renouvele: null }, '2026-02-05')).toBeNull();
});

it('cycles : mois courts, nombre de jours libre, et année suivante', () => {
  const c = (debut: string, fin: string, jour: string) => { const x = cycleAu(regle(1, { periode: 'personnalise', debut, fin, renouvele: true }), jour); return x && `${x.debut} ${x.fin}`; };
  expect(c('2026-01-31', '2026-02-27', '2026-03-01')).toBe('2026-02-28 2026-03-30');
  expect(c('2026-01-31', '2026-02-27', '2026-04-15')).toBe('2026-03-31 2026-04-29');
  expect(c('2026-01-05', '2026-02-04', '2027-01-04')).toBe('2026-12-05 2027-01-04');
  expect(c('2026-01-01', '2026-01-10', '2026-01-31')).toBe('2026-01-31 2026-02-09');
  expect(c('2026-01-05', '2026-02-04', '2026-01-04')).toBeNull();
  // Les cycles se suivent sans trou ni chevauchement pendant trois ans.
  for (const [d, f] of [['2026-01-31', '2026-02-27'], ['2026-01-05', '2026-02-04'], ['2026-01-05', '2026-01-18'], ['2026-01-30', '2026-04-29']] as const) {
    const g = regle(1, { periode: 'personnalise', debut: d, fin: f, renouvele: true }); let x = cycleAu(g, d)!;
    for (let i = 0; i < 36; i++) { const s = cycleAu(g, decaler(x.fin, 1))!; expect(s.debut).toBe(decaler(x.fin, 1)); expect(cycleAu(g, s.fin)).toEqual(s); x = s; }
  }
});

it('périodes passées au mois et à la semaine, chaque consommation dans une seule', () => {
  const m = [dep(10, 1_000, '2026-01-12'), dep(11, 2_000, '2026-02-03'), dep(12, 3_000, '2026-03-31'), dep(13, 4_000, '2026-04-02')];
  expect(periodesPassees(budget(), [], m, '2026-04-01').map((p) => [p.debut, p.depense, p.budget])).toEqual([['2026-03-01', 3_000, 10_000], ['2026-02-01', 2_000, 10_000], ['2026-01-01', 1_000, 10_000]]);
  const s = periodesPassees(budget({ periode: 'hebdomadaire' }), [], m, '2026-04-06', 99);
  expect(s.reduce((t, p) => t + p.depense, 0)).toBe(10_000);
  expect(s[0]).toMatchObject({ debut: '2026-03-30', fin: '2026-04-05', depense: 7_000 });
});

it('une consommation compte une fois : budget, dépenses, répartition, solde ; un remboursement la réduit', () => {
  const conso = (n: number, c: number, jour: string) => dep(n, c, jour, { consommation: true, categorie: 'Trajets' });
  const d: Donnees = { soldes: [{ id: id(90), champs: { montantCentimes: 100_000, jour: '2026-12-01', creeLe: '2026-12-01T08:00:00Z' } }], enveloppes: [budget({ budgetCentimes: 60_000 })], recurrents: [{ id: id(40), champs: { nom: 'Train', genre: 'abonnement', montantCentimes: 3_000, debut: '2026-01-28', frequence: 'mensuel', creeLe: '2026-01-01T00:00:00Z' } as Recurrent }], mouvements: [] };
  // Un budget n'est pas une dépense, et ne retire rien au solde.
  expect(situation(d, '2026-12', '2026-12-20')).toMatchObject({ depense: null, solde: 100_000, enveloppes: [{ depense: 0, reste: 60_000 }] });
  d.mouvements = [conso(10, 10_000, '2026-12-05'), conso(11, 5_000, '2026-12-12'), dep(12, 2_000, '2026-12-13', { enveloppeId: null, categorie: 'Loisirs' })];
  expect(situation(d, '2026-12', '2026-12-20')).toMatchObject({ depense: 17_000, solde: 83_000, enveloppes: [{ depense: 15_000, reste: 45_000, nombre: 2 }] });
  expect(repartition(d.mouvements, d.enveloppes, d.recurrents).map((p) => [p.nom, p.montant])).toEqual([['Trajets', 15_000], ['Loisirs', 2_000]]);
  d.mouvements.push(dep(13, 4_000, '2026-12-14', { sens: 'avoir', enveloppeId: null, rembourseId: id(10) }));
  expect(situation(d, '2026-12', '2026-12-20')).toMatchObject({ depense: 13_000, rembourse: 4_000, solde: 87_000, enveloppes: [{ depense: 11_000, reste: 49_000 }] });
  // Renommé, le budget donne son nouveau nom ; supprimé, la consommation garde l'ancien.
  expect(categorieDe(d.mouvements[0]!.champs, [budget({ nom: 'Déplacements' })], [])).toBe('Déplacements');
  expect(categorieDe(d.mouvements[0]!.champs, [], [])).toBe('Trajets');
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
