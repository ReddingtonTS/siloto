import { expect, it } from 'vitest';
import { avancement, etapesDe, prochaine, ranger } from '../src/partage/projets.ts';
import type { Etape, Projet } from '../src/partage/types-fiches.ts';

const e = (id: string, parentId: string, x: Partial<Etape> = {}) => ({ id, champs: { parentId, titre: id, creeLe: '2026-12-01T08:00:00.000Z', ...x } as Etape });
const p = (id: string, x: Partial<Projet> = {}) => ({ id, champs: { nom: id, statut: 'actif', creeLe: '2026-12-01T08:00:00.000Z', ...x } as Projet });
const noms = (l: { id: string }[]) => l.map((x) => x.id);

it('range les étapes datées, puis dans l’ordre d’écriture', () => {
  const l = [e('b', 'x', { creeLe: '2026-12-02T08:00:00.000Z' }), e('a', 'x'), e('tard', 'x', { jour: '2027-02-01' }), e('tôt', 'x', { jour: '2026-12-30' }), e('ailleurs', 'y')];
  expect(noms(etapesDe('x', l))).toEqual(['tôt', 'tard', 'a', 'b']);
  expect(prochaine(etapesDe('x', [...l, e('faite', 'x', { jour: '2026-12-01', faite: true })]))?.id).toBe('tôt');
});

it('ne donne pas de pourcentage à un projet sans étape, ni 100 % avant la fin', () => {
  expect(avancement([])).toBeNull();
  expect(avancement([e('a', 'x', { faite: true }), e('b', 'x'), e('c', 'x')])).toEqual({ faites: 1, total: 3, part: 33 });
  expect(avancement(Array.from({ length: 300 }, (_, i) => e(`${i}`, 'x', { faite: i > 0 })))?.part).toBe(99);
  expect(avancement([e('a', 'x', { faite: true })])?.part).toBe(100);
});

it('montre d’abord le projet dont la date est la plus proche', () => {
  const l = [p('ancien'), p('récent', { creeLe: '2026-12-20T08:00:00.000Z' }), p('fin', { fin: '2027-01-10' }), p('étape', { fin: '2027-06-01' })];
  expect(noms(ranger(l, [e('s', 'étape', { jour: '2026-12-28' })]))).toEqual(['étape', 'fin', 'récent', 'ancien']);
});
