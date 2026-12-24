import { expect, it } from 'vitest';
import { aSuivre, revenusDuMois, versementMensuel, idMensualite, reglement, totalCredits, aRappeler, decalerMois, echeances, enPause, etatCoffre, etatPret, idReglement, occurrence, occurrences, prochaines, situation, type Donnees } from '../src/partage/finances.ts';
import { verifierFiche, type Mouvement, type Recurrent } from '../src/partage/types-fiches.ts';

const M = '2026-12';
const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const mv = (n: number, sens: Mouvement['sens'], euros: number, jour: string, plus: Partial<Mouvement> = {}) => ({ id: id(n), champs: { sens, montantCentimes: euros * 100, jour, creeLe: `${jour}T12:00:00Z`, ...plus } });
const rec = (n: number, debut: string, plus: Partial<Recurrent> = {}) => ({ id: id(n), champs: { nom: 'x', genre: 'charge', montantCentimes: 10_000, debut, frequence: 'mensuel', creeLe: '2026-01-01T00:00:00Z', ...plus } as Recurrent });
const vide: Donnees = { mouvements: [], recurrents: [], enveloppes: [], soldes: [] };

it('place les échéances au bon jour', () => {
  const r = (debut: string, plus: Partial<Recurrent> = {}) => rec(1, debut, plus).champs;
  expect(occurrence(r('2026-01-31'), '2026-02')).toBe('2026-02-28');
  expect(occurrence(r('2028-01-31'), '2028-02')).toBe('2028-02-29');
  expect(occurrence(r('2026-01-31'), '2026-03')).toBe('2026-03-31');
  expect(occurrence(r('2026-12-05'), '2026-11')).toBeNull();
  expect(occurrence(r('2026-11-05', { frequence: 'trimestriel' }), '2027-02')).toBe('2027-02-05');
  expect(occurrence(r('2026-11-05', { frequence: 'trimestriel' }), '2027-01')).toBeNull();
  expect(occurrence(r('2026-12-05', { frequence: 'annuel' }), '2027-12')).toBe('2027-12-05');
  expect(occurrence(r('2026-12-05', { frequence: 'unique' }), '2027-01')).toBeNull();
  expect(occurrence(r('2026-01-15', { fin: '2026-12-10' }), M)).toBeNull();
  expect([decalerMois('2026-12', 1), decalerMois('2026-01', -1)]).toEqual(['2027-01', '2025-12']);
});

it('ne confond pas absence d’information et zéro', () => {
  expect(situation(vide, M)).toMatchObject({ solde: null, depense: null, revenus: { total: 0, fixes: [], autres: [] } });
  expect(situation({ ...vide, mouvements: [mv(1, 'depense', 20, '2026-12-03')] }, M)).toMatchObject({ depense: 2000, solde: null });
  expect(situation({ ...vide, soldes: [{ id: id(1), champs: { montantCentimes: 0, jour: '2026-12-01', creeLe: '2026-12-01T00:00:00Z' } }] }, M)).toMatchObject({ solde: 0 });
});

it('le solde ne suit que les mouvements notés, jamais un budget ni une échéance à venir', () => {
  const s = situation({
    soldes: [{ id: id(90), champs: { montantCentimes: 100_000, jour: '2026-12-10', creeLe: '2026-12-10T12:00:00Z' } }, { id: id(91), champs: { montantCentimes: 5, jour: '2026-11-10', creeLe: '2026-12-11T12:00:00Z' } }],
    recurrents: [rec(1, '2026-12-05'), rec(2, '2026-12-20', { montantCentimes: 4_000 }), rec(3, '2026-12-28', { montantCentimes: null }), rec(4, '2026-12-30', { genre: 'revenu', montantCentimes: 150_000 })],
    enveloppes: [{ id: id(50), champs: { nom: 'Courses', budgetCentimes: 30_000, creeLe: '2026-01-01T00:00:00Z' } }, { id: id(51), champs: { nom: 'Sorties', budgetCentimes: 1_000, creeLe: '2026-01-01T00:00:00Z' } }],
    mouvements: [
      mv(10, 'depense', 100, '2026-12-05', { recurrentId: id(1), echeance: '2026-12-05' }), // avant le relevé
      mv(11, 'depense', 80, '2026-12-10', { creeLe: '2026-12-10T10:00:00Z', enveloppeId: id(50) }), // même jour, déjà dans le relevé
      mv(12, 'depense', 25, '2026-12-10', { creeLe: '2026-12-10T18:00:00Z', enveloppeId: id(51) }), // même jour, après le relevé
      mv(13, 'epargne', 50, '2026-12-12'), mv(14, 'revenu', 10, '2026-12-13'), mv(15, 'depense', 999, '2026-11-02'),
    ],
  }, M);
  expect(s.solde).toBe(100_000 - 2_500 - 5_000 + 1_000);
  expect(s.prevu).toEqual({ montant: 4_000, nombre: 2, inconnus: 1 });
  expect([s.entrees, s.sorties]).toEqual([1_000, 7_500]);
  expect(s.revenus).toMatchObject({ total: 151_000, recu: 1_000 }); // salaire fixe et revenu noté
  expect(s.depense).toBe(20_500);
});

it('un revenu fixe s’affiche quelle que soit la date, sans jamais compter deux fois', () => {
  const salaire = rec(1, '2026-10-28', { nom: 'Salaire', genre: 'revenu', montantCentimes: 200_000 }), r = (m: ReturnType<typeof mv>[], mois = M) => revenusDuMois([salaire], m, mois);
  expect(['2026-09', '2026-10', M, '2027-01'].map((m) => r([], m).total)).toEqual([0, 200_000, 200_000, 200_000]);
  expect(r([])).toMatchObject({ recu: 0, autres: [], fixes: [{ jour: '2026-12-28', prevu: 200_000 }] });
  // Confirmé par un lien, à un autre montant : le montant configuré reste affiché, le reçu est dit à part.
  expect(r([mv(2, 'revenu', 1950, '2026-12-27', { recurrentId: id(1), echeance: '2026-12-28' })])).toMatchObject({ total: 200_000, recu: 195_000, autres: [] });
  // Noté ou importé sans lien, au même montant : reconnu. Un autre revenu s'ajoute.
  expect(r([mv(2, 'revenu', 2000, '2026-12-27'), mv(3, 'revenu', 50, '2026-12-10')])).toMatchObject({ total: 205_000, recu: 205_000, autres: [{ id: id(3) }] });
  // Versé début janvier pour décembre : il reste celui de décembre.
  const tard = [mv(2, 'revenu', 2000, '2027-01-02', { recurrentId: id(1), echeance: '2026-12-28' })];
  expect([r(tard).recu, r(tard, '2027-01').recu, r(tard, '2027-01').total]).toEqual([200_000, 0, 200_000]);
  expect(revenusDuMois([rec(1, '2026-12-01', { genre: 'revenu', montantCentimes: null })], [mv(2, 'revenu', 900, '2026-12-02', { recurrentId: id(1), echeance: '2026-12-01' })], M).total).toBe(90_000);
});

it('un versement le 31 garde son jour, même configuré pendant un mois court', () => {
  const lire = (mois: string, jour: number) => { const r = rec(1, '', { ...versementMensuel(mois, jour) }).champs; return ['2027-01', '2027-02', '2027-03'].map((m) => occurrence(r, m)); };
  expect(lire('2027-02', 31)).toEqual([null, '2027-02-28', '2027-03-31']);
  expect(lire('2027-02', 5)).toEqual([null, '2027-02-05', '2027-03-05']);
  expect(verifierFiche('recurrent', { ...rec(1, '', versementMensuel('2027-02', 30)).champs, creeLe: '2027-02-01T00:00:00.000Z' })).toEqual({ ok: true });
});

it('un règlement a toujours le même identifiant valide pour une échéance', () => {
  const r = '9f8b3c1e-5a4d-4c2b-8e7f-0123456789ab', i = idReglement(r, '2026-12-05');
  expect(i).toBe('20261205-5a4d-4c2b-8e7f-0123456789ab');
  expect(verifierFiche('mouvement', { ...mv(1, 'depense', 1, '2026-12-05').champs, enveloppeId: i })).toEqual({ ok: true });
  expect(echeances([{ ...rec(1, '2026-12-05'), id: r }], [mv(1, 'depense', 1, '2026-12-06', { recurrentId: r, echeance: '2026-12-05' })], M)[0]?.reglee).toBeDefined();
});

it('suit une épargne et une dette', () => {
  const c = (genre: 'epargne' | 'dette', departCentimes: number | null) => ({ id: id(70), champs: { nom: 'x', genre, departCentimes, creeLe: '2026-01-01T00:00:00Z' } });
  const m = [mv(1, 'epargne', 100, '2026-12-01', { coffreId: id(70) }), mv(2, 'retrait', 30, '2026-12-02', { coffreId: id(70) }), mv(3, 'remboursement', 60, '2026-12-02', { coffreId: id(70) })];
  expect(etatCoffre(c('epargne', 5_000), m).montant).toBe(12_000);
  expect(etatCoffre(c('dette', 20_000), m).montant).toBe(14_000);
  expect(etatCoffre(c('dette', null), m)).toEqual({ montant: null, verse: 6_000 });
});

it('échéances de chaque semaine, tous les deux ou six mois', () => {
  expect(occurrences(rec(1, '2026-12-03', { frequence: 'hebdomadaire' }).champs, M)).toEqual(['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31']);
  expect(occurrences(rec(1, '2026-11-26', { frequence: 'hebdomadaire', fin: '2026-12-15' }).champs, M)).toEqual(['2026-12-03', '2026-12-10']);
  expect(occurrences(rec(1, '2026-12-03', { frequence: 'hebdomadaire' }).champs, '2026-11')).toEqual([]);
  expect(['2026-11', M, '2027-01'].map((m) => occurrence(rec(1, '2026-10-31', { frequence: 'bimestriel' }).champs, m))).toEqual([null, '2026-12-31', null]);
  expect(['2027-03', '2027-04'].map((m) => occurrence(rec(1, '2026-10-31', { frequence: 'semestriel' }).champs, m))).toEqual([null, '2027-04-30']);
});

it('suspendre, réactiver, puis arrêter une échéance, sans perdre ce qui a été payé', () => {
  const r = rec(1, '2026-10-05', { pauses: [{ debut: '2026-11-01', fin: '2026-11-30' }] }), paye = mv(9, 'depense', 1, '2026-11-05', { recurrentId: id(1), echeance: '2026-11-05' });
  expect(['2026-10', '2026-11', M].map((m) => occurrences(r.champs, m).length)).toEqual([1, 0, 1]);
  expect(echeances([r], [paye], '2026-11')).toMatchObject([{ jour: '2026-11-05', reglee: { id: id(9) } }]);
  expect(enPause(rec(1, '2026-10-05', { pauses: [{ debut: '2026-11-01', fin: null }] }).champs, '2027-05-01')).toBe(true);
  // Arrêtée avant même sa première date : plus rien.
  expect(occurrences(rec(1, '2026-12-05', { fin: '2026-12-04' }).champs, M)).toEqual([]);
});

it('rappelle seulement les échéances choisies, à temps, et jamais une passée', () => {
  const l = [rec(1, '2026-12-23', { rappelJours: 3 }), rec(2, '2026-12-24', { rappelJours: 3 }), rec(3, '2026-12-21'), rec(4, '2026-12-19', { rappelJours: 3 })];
  expect(aRappeler(l, [], '2026-12-20').map((e) => e.recurrent.id)).toEqual([id(1)]);
  expect(aRappeler(l, [mv(9, 'depense', 1, '2026-12-20', { recurrentId: id(1), echeance: '2026-12-23' })], '2026-12-20')).toEqual([]);
  expect(prochaines([l[0]!], [], '2026-12-20').map((e) => e.jour)).toEqual(['2026-12-23', '2027-01-23', '2027-02-23']);
});

it('suit un prêt, partiellement puis entièrement remboursé, sans compter deux fois', () => {
  const c = { id: id(70), champs: { nom: 'Sami', genre: 'pret', creeLe: '2026-01-01T00:00:00Z' } as const }, p = mv(1, 'pret', 100, '2026-12-01', { coffreId: id(70) }), a = mv(2, 'rendu', 40, '2026-12-10', { coffreId: id(70) }), b = mv(3, 'rendu', 60, '2026-12-12', { coffreId: id(70) });
  expect(etatPret(c, [p])).toMatchObject({ prete: 10_000, rendu: 0, reste: 10_000, statut: 'enCours', jour: '2026-12-01' });
  expect(etatPret(c, [p, a])).toMatchObject({ reste: 6_000, statut: 'partiel' });
  expect(etatPret(c, [p, a, b])).toMatchObject({ reste: 0, statut: 'rembourse', enTrop: 0 });
  expect(etatPret(c, [p, a, b, mv(4, 'rendu', 5, '2026-12-13', { coffreId: id(70) })])).toMatchObject({ reste: 0, enTrop: 500 });
  // Montant prêté inconnu : le reste n'est pas zéro.
  expect(etatPret(c, [a])).toMatchObject({ prete: null, reste: null });
  // Un simple carnet : aucun calcul ne change, avec ou sans ces prêts.
  const s = situation({ ...vide, soldes: [{ id: id(90), champs: { montantCentimes: 50_000, jour: '2026-11-30', creeLe: '2026-11-30T00:00:00Z' } }], mouvements: [p, a] }, M);
  expect(s).toMatchObject({ depense: null, revenus: { total: 0 }, entrees: 0, sorties: 0, solde: 50_000, duMois: [] });
});

it('virement interne, remboursement reçu et autre compte gardent leur sens', () => {
  const s = situation({ ...vide, soldes: [{ id: id(90), champs: { montantCentimes: 50_000, jour: '2026-11-30', creeLe: '2026-11-30T00:00:00Z' } }], mouvements: [
    mv(1, 'virementSortant', 100, '2026-12-01'), mv(2, 'virementEntrant', 30, '2026-12-01'), mv(3, 'avoir', 20, '2026-12-02'), mv(4, 'depense', 50, '2026-12-02', { horsSolde: true }), mv(5, 'depense', 10, '2026-12-03'),
  ] }, M);
  expect(s).toMatchObject({ depense: 6_000, revenus: { total: 0 }, solde: 50_000 - 10_000 + 3_000 + 2_000 - 1_000 });
});

it('supprimer une opération la retire de tous les totaux', () => {
  const m = [mv(1, 'depense', 10, '2026-12-03'), mv(2, 'depense', 5, '2026-12-04')];
  expect([situation({ ...vide, mouvements: m }, M).depense, situation({ ...vide, mouvements: m.slice(1) }, M).depense, situation({ ...vide, mouvements: [] }, M).depense]).toEqual([1_500, 500, null]);
});

it('crédits : mensualité, dernier paiement et échéances arrêtées', () => {
  const creeLe = '2026-01-01T00:00:00Z', credit = { id: id(70), champs: { nom: 'Voiture', genre: 'dette' as const, departCentimes: 70_000, creeLe } }, cle = idMensualite(credit.id);
  expect(idMensualite(cle)).toBe(credit.id);
  expect(cle).toMatch(/^[0-9a-f]{8}-/);
  const r = [{ id: cle, champs: { nom: 'Voiture', genre: 'charge' as const, montantCentimes: 35_000, debut: '2026-01-15', frequence: 'mensuel' as const, creeLe } }];
  expect(reglement(r[0]!, [credit], [])).toEqual({ sens: 'remboursement', enveloppeId: null, coffreId: credit.id });
  expect(reglement(r[0]!, [], []).sens).toBe('depense');
  const paye = (n: number, jour: string) => ({ id: id(n), champs: { sens: 'remboursement' as const, montantCentimes: 35_000, jour, coffreId: credit.id, recurrentId: cle, echeance: jour, creeLe } });
  const un = [paye(1, '2026-01-15')], deux = [...un, paye(2, '2026-02-15')];
  expect(totalCredits([credit], r, un)).toMatchObject({ nombre: 1, montant: 35_000, mensuel: 35_000 });
  expect(echeances(aSuivre(r, [credit], un), un, '2026-03')).toHaveLength(1);
  expect(totalCredits([credit], r, deux)).toMatchObject({ nombre: 0, montant: 0, mensuel: 0 });
  expect(echeances(aSuivre(r, [credit], deux), deux, '2026-03')).toHaveLength(0);
  expect(echeances(aSuivre(r, [credit], deux), deux, '2026-02')[0]?.reglee).toBeDefined();
});
