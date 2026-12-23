import { expect, it } from 'vitest';
import { calculer } from '../src/partage/bilans.ts';
import { etatBudget } from '../src/partage/budgets.ts';
import { pourcents, repartition } from '../src/partage/categories.ts';
import { situation, type Donnees } from '../src/partage/finances.ts';
import { analyser, deviner, extraire, lireCsv, preparer, tropRembourses } from '../src/partage/import-bancaire.ts';
import { auNet, coutAchat, remboursementsPar, resteARembourser } from '../src/partage/remboursements.ts';
import { verifierFiche, type Enveloppe, type Mouvement } from '../src/partage/types-fiches.ts';

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const mv = (n: number, sens: Mouvement['sens'], centimes: number, jour: string, plus: Partial<Mouvement> = {}) => ({ id: id(n), champs: { sens, montantCentimes: centimes, jour, creeLe: `${jour}T12:00:00.000Z`, ...plus } as Mouvement });
const courses = { id: id(1), champs: { nom: 'Courses', budgetCentimes: 20_000, creeLe: '2026-01-01T00:00:00Z' } as Enveloppe };
const achat = mv(10, 'depense', 10_000, '2026-12-03', { enveloppeId: id(1) }), r = (n: number, c: number, jour = '2026-12-10', plus: Partial<Mouvement> = {}) => mv(n, 'avoir', c, jour, { rembourseId: id(10), ...plus });
const base = (mouvements: Donnees['mouvements']): Donnees => ({ mouvements, recurrents: [], enveloppes: [courses], soldes: [{ id: id(90), champs: { montantCentimes: 50_000, jour: '2026-12-01', creeLe: '2026-12-01T00:00:00Z' } }] });
const vue = (m: Donnees['mouvements'], mois = '2026-12') => situation(base(m), mois, '2026-12-20');

it('100 € remboursés de 20 puis 10 : 70 € de coût net, partout', () => {
  const m = [achat, r(11, 2_000), r(12, 1_000, '2026-12-12')], avant = structuredClone(m);
  expect(coutAchat(achat, remboursementsPar(m).get(achat.id))).toEqual({ achat: 10_000, rembourse: 3_000, net: 7_000, enTrop: 0, nombre: 2 });
  const s = vue(m);
  expect(s).toMatchObject({ depense: 7_000, rembourse: 3_000, revenus: null, solde: 43_000 });
  expect(s.enveloppes[0]).toMatchObject({ depense: 7_000, reste: 13_000, nombre: 1 });
  expect(repartition(auNet(m).filter((x) => x.champs.sens === 'depense'), [courses], [])).toMatchObject([{ nom: 'Courses', montant: 7_000, part: 1 }]);
  expect(calculer({ mouvement: m } as never, '2026-12-01', '2026-12-31', '2026-12-31').finances).toMatchObject({ depense: 7_000, rembourse: 3_000, revenus: null });
  expect(resteARembourser(achat, m)).toBe(7_000);
  expect(resteARembourser(achat, m, id(12))).toBe(8_000);
  // Le disponible ne dépend pas de l'ordre : le remboursement rend l'argent et le budget.
  expect(s.disponible).toBe(43_000 - 13_000);
  expect(m).toEqual(avant);
});

it('remboursement intégral : coût nul, mais l’achat reste noté', () => {
  const s = vue([achat, r(11, 10_000)]);
  expect(s).toMatchObject({ depense: 0, rembourse: 10_000, solde: 50_000 });
  expect(s.enveloppes[0]).toMatchObject({ depense: 0, reste: 20_000, nombre: 1 });
  expect(s.duMois).toHaveLength(2);
  const p = repartition(auNet([achat, r(11, 10_000)]).filter((x) => x.champs.sens === 'depense'), [courses], []);
  expect(p).toEqual([]);
  expect(pourcents(p.map((x) => x.part))).toEqual([]);
});

it('un remboursement reçu le mois suivant réduit le budget de l’achat, pas celui du mois suivant', () => {
  const autre = mv(20, 'depense', 1_000, '2027-01-05', { enveloppeId: id(1) }), m = [achat, r(11, 4_000, '2027-01-08'), autre];
  expect(etatBudget(courses, [], m, '2026-12', '2027-01-20')).toMatchObject({ depense: 6_000, reste: 14_000 });
  expect(etatBudget(courses, [], m, '2027-01', '2027-01-20')).toMatchObject({ depense: 1_000 });
  expect(vue(m, '2027-01')).toMatchObject({ depense: 1_000, revenus: null });
});

it('au-delà du montant : jamais de dépense négative, et l’excédent est dit', () => {
  const m = [achat, r(11, 9_000), r(12, 3_000, '2026-12-12', { auDela: true })];
  expect(coutAchat(achat, remboursementsPar(m).get(achat.id))).toMatchObject({ net: 0, rembourse: 12_000, enTrop: 2_000 });
  expect(vue(m)).toMatchObject({ depense: 0, revenus: null, solde: 52_000 });
  expect(resteARembourser(achat, m)).toBe(0);
});

it('sans achat précis, achat supprimé ou devenu autre chose : rien n’est déduit', () => {
  expect(vue([achat, mv(11, 'avoir', 2_000, '2026-12-10')])).toMatchObject({ depense: 10_000, rembourse: 0, solde: 42_000 });
  expect(vue([r(11, 2_000)])).toMatchObject({ depense: null, revenus: null, solde: 52_000 });
  expect(auNet([{ ...achat, champs: { ...achat.champs, sens: 'virementSortant' } }, r(11, 2_000)])[0]!.champs.montantCentimes).toBe(10_000);
  // Sans aucun remboursement, les mêmes fiches sont rendues telles quelles.
  const anciennes = [achat]; expect(auNet(anciennes)).toBe(anciennes);
  expect(verifierFiche('mouvement', r(11, 1).champs)).toEqual({ ok: true });
});

it('import : relie un remboursement à un achat, sans choisir seul ni dépasser', () => {
  const lignes = lireCsv('Date;Libellé;Montant\n10/12/2026;REMBOURSEMENT CB BOUTIQUE;60,00\n11/12/2026;REMBOURSEMENT CB BOUTIQUE;50,00'), { lues } = extraire(lignes, deviner(lignes)!);
  const p = analyser(lues, { mouvements: [achat], supprimes: [], recurrents: [], enveloppes: [], coffres: [], compte: 'c' });
  expect(p.map((x) => [x.sens, x.rembourseId])).toEqual([['avoir', null], ['avoir', null]]);
  for (const x of p) Object.assign(x, { choix: 'ajouter', rembourseId: achat.id });
  expect([...tropRembourses(p, [achat])]).toEqual([p[1]]);
  p[1]!.rembourseId = null;
  expect(tropRembourses(p, [achat]).size).toBe(0);
  const f = preparer(p, [], { importId: id(80), nomFichier: 'r.csv', compte: 'c', horsSolde: false, le: '2026-12-20T10:00:00.000Z' });
  expect(f.map((x) => x.champs.rembourseId)).toEqual([achat.id, undefined, undefined]);
  expect(verifierFiche('mouvement', f[0]!.champs)).toEqual({ ok: true });
});
