import { expect, it } from 'vitest';
import { agenda, tombe, versIcs, type Toutes } from '../src/partage/agenda.ts';
import { bornes, calculer, progres, repartir, voisine } from '../src/partage/bilans.ts';
import { avanceeJuz, boiteSuivante, questionnaire, rang, SOURATES, VERSETS } from '../src/partage/coran.ts';
import { chercher, lister } from '../src/partage/recherche.ts';
import { SCHEMAS, type Evenement, type Objectif } from '../src/partage/types-fiches.ts';
import { zakat } from '../src/partage/zakat.ts';

const creeLe = '2026-01-01T08:00:00.000Z';
let n = 0;
const f = (champs: object, id = `f${++n}`) => ({ id, champs: { creeLe, ...champs } });

it('place les répétitions, fins de mois et 29 février compris', () => {
  const e = (jour: string, repetition: Evenement['repetition']) => ({ jour, repetition });
  expect(tombe(e('2026-01-31', 'mois'), '2026-02-28')).toBe(true);
  expect(tombe(e('2026-01-31', 'mois'), '2026-03-30')).toBe(false);
  expect(tombe(e('2024-02-29', 'an'), '2026-02-28')).toBe(true);
  expect(tombe(e('2024-02-29', 'an'), '2028-02-28')).toBe(false);
  expect(tombe(e('2026-03-02', 'semaine'), '2026-03-30')).toBe(true);
  expect(tombe(e('2026-03-02', 'semaine'), '2026-02-23')).toBe(false);
  expect(tombe(e('2026-03-02', 'jamais'), '2026-03-09')).toBe(false);
});

it('réunit les dates de tous les modules, sans ce qui est réglé ou terminé', () => {
  const t: Toutes = {
    evenement: [f({ titre: 'Dentiste', jour: '2026-03-10', heure: '09:30', genre: 'rendezVous', repetition: 'jamais' })],
    proche: [f({ nom: 'Camille', anniversaire: '1990-03-10' })],
    recurrent: [f({ nom: 'Loyer', genre: 'charge', debut: '2026-01-05', frequence: 'mensuel' }, 'loyer'), f({ nom: 'Eau', genre: 'facture', debut: '2026-03-12', frequence: 'unique' }, 'eau')],
    mouvement: [f({ sens: 'depense', montantCentimes: 1, jour: '2026-03-05', recurrentId: 'loyer', echeance: '2026-03-05' })],
    projet: [f({ nom: 'Jardin', statut: 'actif', fin: '2026-03-20' }, 'jardin'), f({ nom: 'Fini', statut: 'termine', fin: '2026-03-20' })],
    etape: [f({ parentId: 'jardin', titre: 'Semer', jour: '2026-03-15' }), f({ parentId: 'jardin', titre: 'Faite', faite: true, jour: '2026-03-15' }), f({ parentId: 'absent', titre: 'Orpheline', jour: '2026-03-15' })],
    document: [f({ nom: 'Passeport', echeance: '2026-03-31' })],
  };
  expect(agenda(t, '2026-03-01', '2026-03-31').map((l) => l.titre)).toEqual(['Anniversaire de Camille', 'Dentiste', 'Eau', 'Semer', 'Jardin', 'Passeport']);
  expect(agenda(t, '2026-03-11', '2026-03-14').map((l) => l.titre)).toEqual(['Eau']);
});

it('écrit un fichier d’agenda conforme', () => {
  const ics = versIcs('abc', { titre: 'Dîner, à deux; chez nous', jour: '2026-03-10', heure: '19:30', genre: 'couple', repetition: 'an', lieu: 'É'.repeat(60), note: 'a\nb', rappelMinutes: 60, creeLe }, new Date('2026-03-01T10:00:00.123Z'));
  for (const l of ['DTSTAMP:20260301T100000Z', 'DTSTART:20260310T193000', 'RRULE:FREQ=YEARLY', 'SUMMARY:Dîner\\, à deux\\; chez nous', 'DESCRIPTION:a\\nb', 'TRIGGER:-PT60M']) expect(ics.split('\r\n')).toContain(l);
  expect(Math.max(...ics.split('\r\n').map((l) => new TextEncoder().encode(l).length))).toBeLessThanOrEqual(75);
  expect(ics.replaceAll('\r\n ', '')).toContain(`LOCATION:${'É'.repeat(60)}`);
});

it('connaît les 114 sourates et pose des questions justes', () => {
  expect(SOURATES).toHaveLength(114);
  expect(SOURATES.reduce((t, s) => t + s.versets, 0)).toBe(VERSETS);
  expect([rang(1, 1), rang(2, 1), rang(114, 6)]).toEqual([1, 8, 6236]);
  const q = questionnaire(114);
  expect(new Set(q.map((x) => x.explication)).size).toBe(114);
  for (const x of q) {
    expect(new Set(x.choix).size).toBe(x.choix.length);
    // La bonne réponse est celle que l'explication annonce.
    expect(x.explication.toLowerCase()).toContain(x.choix[x.bonne]!.toLowerCase());
  }
  expect([boiteSuivante(0, true), boiteSuivante(5, true), boiteSuivante(4, false)]).toEqual([1, 5, 0]);
});

it('calcule la zakat au seuil et au-dessus', () => {
  expect(zakat(849_999, 'or', 10_000)).toEqual({ seuil: 850_000, due: null });
  expect(zakat(850_000, 'or', 10_000)).toEqual({ seuil: 850_000, due: 21_250 });
  expect(zakat(100_000, 'argent', 100)).toEqual({ seuil: 59_500, due: 2_500 });
});

it('fait un bilan qui distingue zéro et non renseigné', () => {
  expect(bornes('semaine', '2026-03-01')).toEqual({ debut: '2026-02-23', fin: '2026-03-01' });
  expect(bornes('mois', '2028-02-10')).toEqual({ debut: '2028-02-01', fin: '2028-02-29' });
  expect([voisine('mois', '2026-01-01', -1), voisine('an', '2026-01-01', 1), voisine('semaine', '2026-02-23', 1)]).toEqual(['2025-12-01', '2027-01-01', '2026-03-02']);
  const vide = calculer({}, '2026-03-02', '2026-03-08', '2026-03-04');
  expect(vide).toMatchObject({ jours: 3, prieres: { faites: 0, sans: 15 }, sport: { distanceM: null }, finances: { depense: null }, corps: { poids: null, sommeil: null }, coran: null });
  expect(calculer({}, '2026-04-01', '2026-04-30', '2026-03-04').prieres.sans).toBe(0);
  const t: Toutes = {
    priere: [f({ jour: '2026-03-02', fajr: 'faite', asr: 'rattrapee', isha: null })],
    activite: [f({ sport: 'vtt', jour: '2026-03-03', distanceM: 12_000 }), f({ sport: 'football', jour: '2026-03-03' }), f({ sport: 'vtt', jour: '2026-03-09', distanceM: 1 })],
    mesure: [f({ jour: '2026-03-02', sommeilMin: 420 }), f({ jour: '2026-03-03', sommeilMin: 481, poidsG: 70_000 })],
  };
  const b = calculer(t, '2026-03-02', '2026-03-08', '2026-03-08');
  expect(b).toMatchObject({ prieres: { faites: 1, rattrapees: 1, sans: 33 }, sport: { activites: 2, distanceM: 12_000, sansDistance: 1, dureeS: null, sansDuree: 2 }, corps: { sommeil: { moyenne: 451, nuits: 2 } } });
  const parJour = repartir(t.activite as never, (a: { distanceM?: number }) => a.distanceM, 'semaine', '2026-03-02', '2026-03-08');
  expect(parJour.map((p) => p.valeur)).toEqual([null, 12_000, null, null, null, null, null]);
  expect(repartir(t.activite as never, (a: { distanceM?: number }) => a.distanceM, 'an', '2026-01-01', '2026-12-31')).toHaveLength(12);
});

it('compte les prières à la mosquée, mois par mois, sans toucher aux totaux', () => {
  const t: Toutes = { priere: [
    f({ jour: '2026-02-28', isha: 'faite', ishaMosquee: 'validation' }),
    f({ jour: '2026-03-01', fajr: 'faite', dhuhr: 'faite', dhuhrMosquee: 'lieu', asr: 'rattrapee', asrMosquee: 'lieu' }),
    f({ jour: '2026-03-31', maghrib: 'faite', maghribMosquee: 'validation', isha: null, ishaMosquee: 'lieu' }),
  ] };
  const mois = (jour: string) => { const { debut, fin } = bornes('mois', jour); return calculer(t, debut, fin, '2026-04-15').prieres; };
  expect(mois('2026-03-10')).toEqual({ faites: 3, rattrapees: 1, mosquee: 3, sans: 151 });
  expect(mois('2026-02-10')).toMatchObject({ faites: 1, mosquee: 1 });
  expect(mois('2026-04-10')).toMatchObject({ faites: 0, mosquee: 0 });
});

it('cherche partout, sans accents, titres d’abord', () => {
  const t: Toutes = {
    projet: [f({ nom: 'Étagères', statut: 'actif' }, 'p')], objectif: [f({ nom: 'Lire', statut: 'actif' }, 'o')],
    etape: [f({ parentId: 'p', titre: 'Percer' }), f({ parentId: 'o', titre: 'Un livre' })],
    idee: [f({ texte: 'Bois', note: 'pour les étagères' })], priere: [f({ jour: '2026-03-02' })],
  };
  expect(chercher(lister(t), 'ETAGERES').map((x) => x.module).sort()).toEqual(['Idées conservées', 'Projets', 'Étapes']);
  expect(chercher(lister(t), 'etageres').at(-1)!.module).toBe('Idées conservées');
  expect(chercher(lister(t), 'percer etageres')).toHaveLength(1);
  expect(chercher(lister(t), 'livre')[0]!.page).toBe('reglages');
  expect(chercher(lister(t), '  ')).toEqual([]);
});

it("un réglage d'accueil de la première version reste valable", () => {
  expect(SCHEMAS.reglageAccueil.parse({ blocs: ['idees', 'jour'] })).toEqual({ blocs: ['idees', 'jour'] });
  expect(SCHEMAS.reglageAccueil.parse({ blocs: ['semaine'], connus: ['semaine'], tailles: { semaine: 'grand' }, raccourcis: ['depense'] })).toMatchObject({ tailles: { semaine: 'grand' } });
});

it("les cartes d'avant « Mes cours », les invocations et l'ancien raccourci restent valables", () => {
  const carte = { matiere: 'tajwid', question: 'q', reponse: 'r', source: 's', boite: 0, prochaine: '2026-01-01', creeLe };
  expect(SCHEMAS.carte.safeParse(carte).success).toBe(true);
  expect(SCHEMAS.carte.safeParse({ ...carte, coursId: '00000000-0000-4000-8000-000000000001' }).success).toBe(true);
  expect(SCHEMAS.dhikr.safeParse({ nom: 'x', compte: 3, source: 's', creeLe }).success).toBe(true);
  expect(SCHEMAS.reglageAccueil.safeParse({ blocs: [], raccourcis: ['adhkar'] }).success).toBe(true);
  expect(SCHEMAS.cours.safeParse({ titre: 'x', creeLe }).success).toBe(false);
});

it('lecture : les parties entamées suivent le dernier verset noté', () => {
  const debut = avanceeJuz(rang(1, 7)), fin = avanceeJuz(rang(114, 6));
  expect(debut).toHaveLength(30);
  expect(debut[0]).toBeGreaterThan(0);
  expect(debut.slice(1).every((x) => x === 0)).toBe(true);
  expect(fin.every((x) => x === 1)).toBe(true);
});

it("avancée d'un objectif : relevé, étapes, ou rien", () => {
  const o = (champs: object) => ({ id: 'o', champs: { nom: 'x', horizon: 'libre', debut: '2026-01-01', statut: 'actif', creeLe: '', ...champs } as Objectif });
  expect(progres(o({ cible: 10 }), [], [])).toBeNull();
  expect(progres(o({ cible: 10 }), [{ champs: { objectifId: 'o', jour: '2026-01-02', valeur: 4, creeLe: '' } }], [])?.part).toBe(0.4);
  expect(progres(o({}), [], [])).toBeNull();
  expect(progres(o({}), [], [{ champs: { parentId: 'o', titre: 'a', faite: true, creeLe: '' } }, { champs: { parentId: 'o', titre: 'b', creeLe: '' } }])?.part).toBe(0.5);
});
