import { expect, it } from 'vitest';
import { decalerMois, echeances, etatCoffre, idReglement, occurrence, situation, type Donnees } from '../src/partage/finances.ts';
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
  expect(situation(vide, M)).toMatchObject({ solde: null, disponible: null, depense: null, revenus: null });
  expect(situation({ ...vide, mouvements: [mv(1, 'depense', 20, '2026-12-03')] }, M)).toMatchObject({ depense: 2000, disponible: null });
  expect(situation({ ...vide, soldes: [{ id: id(1), champs: { montantCentimes: 0, jour: '2026-12-01', creeLe: '2026-12-01T00:00:00Z' } }] }, M)).toMatchObject({ solde: 0, disponible: 0 });
});

it('distingue prévu, réservé, dépensé, solde et disponible', () => {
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
  expect(s.attendu).toEqual({ montant: 150_000, nombre: 1, inconnus: 0 });
  expect(s.reserve).toBe(22_000); // une enveloppe dépassée ne retire rien aux autres
  expect(s.depense).toBe(20_500);
  expect(s.disponible).toBe(93_500 - 4_000 - 22_000);
});

it('sans solde relevé, part des revenus et des sorties du mois', () => {
  expect(situation({ ...vide, recurrents: [rec(1, '2026-12-28')], mouvements: [mv(1, 'revenu', 1500, '2026-12-01'), mv(2, 'depense', 200, '2026-12-02'), mv(3, 'revenu', 900, '2026-11-01')] }, M).disponible).toBe(120_000);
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
