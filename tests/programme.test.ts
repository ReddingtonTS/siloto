import { expect, it } from 'vitest';
import type { Toutes } from '../src/partage/agenda.ts';
import { avancement, programme } from '../src/partage/programme.ts';
import { verifierFiche, type Champs } from '../src/partage/types-fiches.ts';

const J = '2026-12-22', creeLe = '2026-12-01T08:00:00Z';
const f = (id: string, champs: Champs) => ({ id, champs: { creeLe, ...champs } });
const ev = (id: string, champs: Champs) => f(id, { titre: id, jour: J, genre: 'personnel', repetition: 'jamais', ...champs });
const act = (id: string, champs: Champs) => f(id, { sport: 'veloRoute', jour: J, ...champs });
const lu = (jour: string, sourate: number, verset: number, h = '08') => f(jour + h + verset, { jour, sourate, verset, creeLe: `${jour}T${h}:00:00Z` });
const vue = (t: Toutes, jour = J) => programme(t, jour).map((p) => [p.id, avancement(p), p.etat]);

it('ne montre que ce qui est prévu, au bon jour', () => {
  expect(programme({}, J)).toEqual([]);
  const t: Toutes = { evenement: [ev('mardi', { repetition: 'semaine' }), ev('jeudi', { jour: '2026-12-24' }), ev('chaque jour', { repetition: 'jour' })] };
  const noms = (j: string) => programme(t, j).map((p) => p.id);
  expect(noms('2026-12-21')).toEqual([]);
  expect(noms(J)).toEqual(['mardi', 'chaque jour']);
  expect(noms('2026-12-24')).toEqual(['jeudi', 'chaque jour']);
  expect(noms('2026-12-29')).toEqual(['mardi', 'chaque jour']);
});

it('lit le sport dans les activités notées, sans compter une sortie deux fois', () => {
  const velo = ev('velo', { genre: 'sport', sport: 'veloRoute', quantite: 25, unite: 'km' }), libre = ev('libre', { genre: 'sport', heure: '07:00' });
  expect(vue({ evenement: [velo, libre] })).toEqual([['libre', '', 'aFaire'], ['velo', '25 km', 'aFaire']]);
  expect(vue({ evenement: [velo, libre], activite: [act('a', { distanceM: 12_000 }), act('hier', { jour: '2026-12-21', distanceM: 90_000 })] })).toEqual([['libre', '', 'aFaire'], ['velo', '12 sur 25 km', 'enCours']]);
  expect(vue({ evenement: [velo, libre], activite: [act('a', { distanceM: 26_000 }), act('b', { sport: 'marche' })] })).toEqual([['libre', '', 'realise'], ['velo', '26 sur 25 km', 'realise']]);
  // Une distance inconnue n'est pas un zéro.
  expect(vue({ evenement: [velo], activite: [act('a', {})] })).toEqual([['velo', '25 km', 'enCours']]);
  // Deux séances identiques : une seule sortie n'en remplit qu'une.
  expect(vue({ evenement: [ev('s1', { genre: 'sport' }), ev('s2', { genre: 'sport' })], activite: [act('a', {})] })).toEqual([['s1', '', 'realise'], ['s2', '', 'aFaire']]);
});

it('mesure la lecture entre deux repères', () => {
  const versets = ev('v', { genre: 'coran', quantite: 10, unite: 'versets' }), pages = ev('p', { genre: 'coran', quantite: 2, unite: 'pages' });
  expect(vue({ evenement: [versets], lecture: [lu('2026-12-20', 2, 5), lu(J, 2, 9), lu(J, 2, 12, '20')] })).toEqual([['v', '7 sur 10 versets', 'enCours']]);
  expect(vue({ evenement: [pages], lecture: [lu('2026-12-20', 1, 7), lu(J, 2, 16)] })).toEqual([['p', '2 sur 2 pages', 'realise']]);
  // Premier repère, ou retour au début : la quantité reste inconnue.
  expect(vue({ evenement: [versets], lecture: [lu(J, 2, 12)] })).toEqual([['v', '10 versets', 'enCours']]);
  expect(vue({ evenement: [versets], lecture: [lu('2026-12-20', 114, 6), lu(J, 1, 7)] })).toEqual([['v', '10 versets', 'enCours']]);
  // Deux lectures prévues se partagent les mêmes versets.
  expect(vue({ evenement: [versets, ev('w', { genre: 'coran', quantite: 10, unite: 'versets' })], lecture: [lu('2026-12-20', 2, 1), lu(J, 2, 13)] })).toEqual([['v', '10 sur 10 versets', 'realise'], ['w', '2 sur 10 versets', 'enCours']]);
});

it('suit le reste à la main, jour par jour', () => {
  const pompes = ev('pompes', { genre: 'sport', quantite: 40, unite: 'répétitions', repetition: 'semaine' }), joumoua = ev('joumoua', { genre: 'priere' });
  const suivi = [f('s', { evenementId: 'pompes', jour: J, quantite: 15 }), f('u', { evenementId: 'joumoua', jour: J, fait: true })];
  expect(vue({ evenement: [pompes, joumoua], suivi, activite: [act('a', {})] })).toEqual([['pompes', '15 sur 40 répétitions', 'enCours'], ['joumoua', '', 'realise']]);
  expect(vue({ evenement: [pompes], suivi }, '2026-12-29')).toEqual([['pompes', '40 répétitions', 'aFaire']]);
});

it('réunit habitudes et tâches, sans montrer un ancien objectif lié', () => {
  const t: Toutes = {
    evenement: [ev('rouler', { objectifId: 'o' })], objectif: [f('o', { nom: 'Cap 500', horizon: 'libre', debut: J, statut: 'actif', cible: 500, unite: 'km' })], avancee: [f('x', { objectifId: 'o', jour: J, valeur: 120 })],
    habitude: [f('h', { nom: 'Lire', rythme: 'jour' }), f('pause', { nom: 'Non', rythme: 'jour', pause: true }), f('semaine', { nom: 'Non', rythme: 'semaine' })], pointage: [f('k', { habitudeId: 'h', jour: J, fait: true })],
    tache: [f('t', { titre: 'Ampoule', jour: J, faite: true }), f('demain', { titre: 'Non', jour: '2026-12-23' })],
  };
  expect(programme(t, J).map((p) => [p.id, p.detail, p.etat])).toEqual([['rouler', 'Personnel', 'aFaire'], ['h', 'Habitude', 'realise'], ['t', 'Foyer', 'realise']]);
});

it('un objectif souple se propose jusqu’à ce qu’il soit atteint', () => {
  const t = (...jours: string[]): Toutes => ({ habitude: [f('h', { nom: 'Lire', rythme: 'jour', foisParSemaine: 2 })], pointage: jours.map((jour) => f(jour, { habitudeId: 'h', jour, fait: true })) });
  const lignes = (x: Toutes, jour = '2026-12-24') => programme(x, jour).map((p) => [p.detail, p.etat]);
  expect(lignes(t('2026-12-20', J))).toEqual([['Habitude, 1 sur 2 cette semaine', 'aFaire']]);
  expect(lignes(t('2026-12-21', J))).toEqual([]);
  expect(lignes(t('2026-12-21', J), J)).toEqual([['Habitude, 2 sur 2 cette semaine', 'realise']]);
  expect(lignes(t('2026-12-21', J), '2026-12-28')).toEqual([['Habitude, 0 sur 2 cette semaine', 'aFaire']]);
});

it('garde les événements déjà enregistrés et refuse une unité inconnue', () => {
  const ancien = { titre: 'Dentiste', jour: J, heure: '16:30', genre: 'rendezVous', repetition: 'jamais', creeLe };
  expect(verifierFiche('evenement', ancien).ok).toBe(true);
  expect(verifierFiche('evenement', { ...ancien, quantite: 5, unite: 'pages' }).ok).toBe(true);
  expect(verifierFiche('evenement', { ...ancien, unite: 'lieues' }).ok).toBe(false);
});
