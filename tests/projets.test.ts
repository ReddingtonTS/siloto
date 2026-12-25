import { expect, it } from 'vitest';
import { agenda } from '../src/partage/agenda.ts';
import { avancement, comptes, deplacer, ecrirePropositions, enOrdre, etapesDe, groupe, lirePropositions, lireSousTaches, noterBudget, parPriorite, resteAFinancer, suitBudget, themeDe } from '../src/partage/projets.ts';
import { verifierFiche, type Coffre, type Etape, type Mouvement, type OptionProjet, type Projet } from '../src/partage/types-fiches.ts';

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

const coffre = (id: string, x: Partial<Coffre> = {}) => ({ id, champs: { nom: id, genre: 'epargne', departCentimes: 420_000, objectifCentimes: 700_000, creeLe: '2026-12-01T08:00:00.000Z', ...x } as Coffre });
const op = (id: string, sens: Mouvement['sens'], montantCentimes: number, x: Partial<Mouvement> = {}) => ({ id, champs: { sens, montantCentimes, jour: '2026-12-10', creeLe: '2026-12-10T08:00:00.000Z', ...x } as Mouvement });
const quatre = ({ budget, epargne, depense, reste }: ReturnType<typeof comptes>) => [budget, epargne, depense, reste];

it('tient à part budget, épargne, dépenses et reste à financer', () => {
  const l = [op('d', 'depense', 145_000), op('non reliée', 'depense', 99_900)], projet = p('x', { budgetCentimes: 700_000, coffreId: 'E', mouvementIds: ['d'] });
  expect(quatre(comptes(projet, [coffre('E')], l))).toEqual([700_000, 420_000, 145_000, 135_000]);
  // Changer le budget ne touche ni l'épargne ni les dépenses.
  expect(quatre(comptes(p('x', { ...projet.champs, budgetCentimes: 500_000 }), [coffre('E')], l))).toEqual([500_000, 420_000, 145_000, 0]);
  expect(comptes(p('x', { ...projet.champs, budgetCentimes: 100_000 }), [coffre('E')], l)).toMatchObject({ reste: 0, depassement: 45_000 });
});

it('ne compte pas deux fois une dépense payée avec l’épargne', () => {
  const projet = p('x', { budgetCentimes: 700_000, coffreId: 'E', mouvementIds: ['d'] }), retrait = op('r', 'retrait', 145_000, { coffreId: 'E' }), d = op('d', 'depense', 145_000);
  const avant = comptes(projet, [coffre('E')], []), apres = comptes(projet, [coffre('E')], [retrait, d]);
  expect(apres.epargne).toBe(275_000);
  expect(apres.reste).toBe(avant.reste);
  // Un achat remboursé compte à son coût réel, et un même lien répété une seule fois.
  expect(comptes(p('x', { ...projet.champs, mouvementIds: ['d', 'd'] }), [], [d, op('a', 'avoir', 45_000, { rembourseId: 'd' })]).depense).toBe(100_000);
});

it('fait vivre un budget sans Finances, et ne prend jamais un vide pour zéro', () => {
  expect(quatre(comptes(p('x', { budgetSuivi: true, budgetCentimes: 200_000, misDeCoteCentimes: 120_000 }), [], []))).toEqual([200_000, 120_000, null, 80_000]);
  expect(quatre(comptes(p('x', { budgetCentimes: 200_000 }), [], []))).toEqual([200_000, null, null, 200_000]);
  expect(quatre(comptes(p('x'), [], []))).toEqual([null, null, null, null]);
  expect(quatre(comptes(p('x', { budgetSuivi: false, budgetCentimes: 200_000 }), [], []))).toEqual([null, null, null, null]);
  // Avec une épargne associée, la somme notée à la main ne s'ajoute pas. Une épargne supprimée n'est pas remplacée par elle.
  expect(comptes(p('x', { budgetCentimes: 700_000, coffreId: 'E', misDeCoteCentimes: 120_000 }), [coffre('E')], []).epargne).toBe(420_000);
  expect(comptes(p('x', { budgetCentimes: 700_000, coffreId: 'E', misDeCoteCentimes: 120_000 }), [], []).epargne).toBeNull();
  expect(comptes(p('x', { coffreId: 'P' }), [coffre('P', { genre: 'pret' })], []).coffre).toBeUndefined();
});

it('garde l’historique du budget, et lit les projets d’avant', () => {
  const ancien = p('x', { budgetCentimes: 200_000 }).champs, le = '2026-12-25T00:00:00.000Z';
  expect(suitBudget(ancien)).toBe(true);
  expect(suitBudget(p('x').champs)).toBe(false);
  expect(noterBudget(ancien, 200_000, le)).toEqual({});
  const un = { ...ancien, ...noterBudget(ancien, 300_000, le), budgetCentimes: 300_000 }, deux = { ...un, ...noterBudget(un, null, le), budgetCentimes: null };
  expect(deux.budgetHistorique).toEqual([{ le, avant: 200_000, apres: 300_000 }, { le, avant: 300_000, apres: null }]);
  for (const c of [ancien, un, deux, { ...un, budgetSuivi: false }]) expect(verifierFiche('projet', c as never).ok).toBe(true);
  let c = ancien;
  for (let i = 1; i <= 250; i++) c = { ...c, ...noterBudget(c, i, le), budgetCentimes: i };
  expect(c.budgetHistorique).toHaveLength(200);
  expect(c.budgetHistorique!.at(-1)).toEqual({ le, avant: 249, apres: 250 });
});
