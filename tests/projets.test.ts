import { expect, it } from 'vitest';
import { agenda } from '../src/partage/agenda.ts';
import { avancement, deplacer, ecrirePropositions, enOrdre, etapesDe, groupe, lirePropositions, lireSousTaches, parPriorite, resteAFinancer, themeDe } from '../src/partage/projets.ts';
import type { Etape, OptionProjet, Projet } from '../src/partage/types-fiches.ts';

const e = (id: string, parentId: string, x: Partial<Etape> = {}) => ({ id, champs: { parentId, titre: id, creeLe: '2026-12-01T08:00:00.000Z', ...x } as Etape });
const p = (id: string, x: Partial<Projet> = {}) => ({ id, champs: { nom: id, statut: 'actif', creeLe: '2026-12-01T08:00:00.000Z', ...x } as Projet });
const o = (id: string, genre: OptionProjet['genre'], x: Partial<OptionProjet> = {}) => ({ id, champs: { parentId: 'x', genre, nom: id, creeLe: '2026-12-01T08:00:00.000Z', ...x } as OptionProjet });
const noms = (l: { id: string }[]) => l.map((x) => x.id);

it('garde l’ordre des étapes choisi, et celui des anciennes étapes sans place', () => {
  const l = [e('b', 'x', { creeLe: '2026-12-02T08:00:00.000Z' }), e('a', 'x'), e('tard', 'x', { jour: '2027-02-01' }), e('tôt', 'x', { jour: '2026-12-30' }), e('ailleurs', 'y')];
  expect(noms(etapesDe('x', l))).toEqual(['tôt', 'tard', 'a', 'b']);
  expect(noms(etapesDe('x', [...l, e('placée', 'x', { rang: 0 })]))).toEqual(['placée', 'tôt', 'tard', 'a', 'b']);
});

it('ne donne pas de pourcentage à un projet sans étape, ni 100 % avant la fin', () => {
  expect(avancement([])).toBeNull();
  expect(avancement([e('a', 'x', { faite: true }), e('b', 'x'), e('c', 'x')])).toEqual({ faites: 1, total: 3, part: 33 });
  expect(avancement(Array.from({ length: 300 }, (_, i) => e(`${i}`, 'x', { faite: i > 0 })))?.part).toBe(99);
  expect(avancement([e('a', 'x', { faite: true })])?.part).toBe(100);
  // Des sous-tâches faites ne terminent pas l'étape à la place de la personne.
  expect(avancement([e('a', 'x', { sousTaches: [{ titre: 's', faite: true }] })])?.part).toBe(0);
});

it('ne range jamais les projets par budget, date ou avancement', () => {
  const l = [p('cher', { budgetCentimes: 9_000_000, creeLe: '2026-12-03T08:00:00.000Z' }), p('urgent', { fin: '2026-12-25', creeLe: '2026-12-02T08:00:00.000Z' }), p('ancien'), p('placé', { rang: 4 })];
  expect(noms(enOrdre(l))).toEqual(['placé', 'ancien', 'urgent', 'cher']);
  expect(noms(parPriorite([p('a', { rang: 0 }), p('b', { rang: 1, priorite: 'basse' }), p('c', { rang: 2, priorite: 'haute' }), p('d', { rang: 3, priorite: 'haute' })]))).toEqual(['c', 'd', 'b', 'a']);
  expect(groupe(p('x', { statut: 'pause' }).champs)).toBe('actif');
});

it('déplace parmi les projets montrés sans bouger les autres', () => {
  expect(deplacer(['a', 'X', 'b', 'Y', 'c'], ['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'X', 'a', 'Y', 'b']);
  expect(deplacer(['a', 'X', 'b', 'Y', 'c'], ['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'X', 'c', 'Y', 'a']);
  expect(deplacer(['a', 'b'], ['a'], 'a', 'b')).toEqual(['a', 'b']);
});

it('garde les coches des sous-tâches quand la liste change', () => {
  expect(lireSousTaches(' vis \n\nplateau\nvis', [{ titre: 'vis', faite: true }, { titre: 'colle', faite: true }])).toEqual([{ titre: 'vis', faite: true }, { titre: 'plateau' }, { titre: 'vis' }]);
  expect(lireSousTaches(null, [{ titre: 'vis' }])).toEqual([]);
});

it('ne calcule un scénario que si tous ses prix sont connus', () => {
  const l = [o('A', 'achat', { prixCentimes: 1_500_000 }), o('sans prix', 'achat'), o('V', 'vente', { prixCentimes: 400_000 }), o('V2', 'vente')];
  expect(resteAFinancer(o('s', 'scenario', { achatId: 'A', venteIds: ['V'] }).champs, l)).toBe(1_100_000);
  expect(resteAFinancer(o('s', 'scenario', { achatId: 'A' }).champs, l)).toBe(1_500_000);
  expect(resteAFinancer(o('s', 'scenario', { achatId: 'A', venteIds: ['V', 'V2'] }).champs, l)).toBeNull();
  expect(resteAFinancer(o('s', 'scenario', { achatId: 'sans prix' }).champs, l)).toBeNull();
  expect(resteAFinancer(o('s', 'scenario', { achatId: 'effacé' }).champs, l)).toBeNull();
});

it('choisit une illustration d’après la catégorie, puis le nom', () => {
  expect([themeDe({ nom: 'Été', categorie: 'Voyage' }), themeDe({ nom: 'Été', categorie: 'Voyage et spiritualité' }), themeDe({ nom: 'Changer de voiture' }), themeDe({ nom: 'Reliure', categorie: 'Maison' }), themeDe({ nom: 'Reliure' })]).toEqual(['voyage', 'spirituel', 'auto', 'maison', 'autre']);
});

it('relit des projets proposés, et refuse tout le reste', () => {
  const l = [{ nom: 'Été au lac', categorie: 'Voyage', etapes: ['Réserver l’hôtel', 'Préparer le sac'] }];
  expect(lirePropositions(ecrirePropositions(l))).toEqual(l);
  expect(lirePropositions('n’importe quoi')).toBeNull();
  expect(lirePropositions('')).toBeNull();
  // Un lien ne peut apporter ni montant ni étape déjà faite.
  expect(lirePropositions(ecrirePropositions([{ nom: 'X', budgetCentimes: 100 } as never]))).toBeNull();
  expect(lirePropositions(ecrirePropositions([{ nom: 'X', etapes: [{ titre: 'a', faite: true }] } as never]))).toBeNull();
});

it('sort du Planning les projets archivés et leurs étapes, et y garde les autres', () => {
  const t = { projet: [p('vu', { fin: '2026-12-30' }), p('rangé', { fin: '2026-12-30', archive: true })], etape: [e('étape vue', 'vu', { jour: '2026-12-29' }), e('étape rangée', 'rangé', { jour: '2026-12-29' })] };
  expect(agenda(t as never, '2026-12-28', '2026-12-31').map((l) => l.titre)).toEqual(['étape vue', 'vu']);
});
