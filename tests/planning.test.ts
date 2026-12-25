import { expect, it } from 'vitest';
import { creneauxLibres, direDuree, direHoraire, dureeMinutes, erreurHoraire, type Toutes } from '../src/partage/agenda.ts';
import { habitudesSemaine, montants, planning, quotidien, regrouper } from '../src/partage/planning.ts';

const creeLe = '2026-12-01T08:00:00.000Z', J = '2026-12-24';
const f = (id: string, champs: object) => ({ id, champs: { creeLe, ...champs } });
const rec = (id: string, plus: object = {}) => f(id, { nom: id, genre: 'charge', debut: '2026-01-04', frequence: 'mensuel', ...plus });
const vue = (t: Toutes, a: string, z: string) => regrouper(planning(t, a, z, J)).map((e) => [e.jour, e.titre, e.elements.length]);

it('range chaque date dans sa catégorie, sans copie', () => {
  const t: Toutes = {
    evenement: (['personnel', 'rendezVous', 'famille', 'couple', 'foyer', 'sport', 'coran', 'priere'] as const).map((genre) => f(genre, { titre: genre, jour: J, genre, repetition: 'jamais' })),
    recurrent: [rec('Loyer', { debut: J })], proche: [f('p', { nom: 'Sacha', anniversaire: '1990-12-24', frequenceJours: 10 })], echange: [f('e', { procheId: 'p', jour: '2026-12-14', genre: 'appel' })],
    projet: [f('x', { nom: 'Jardin', statut: 'actif', fin: J })], tache: [f('t', { titre: 'Ampoule', jour: J })], document: [f('d', { nom: 'Passeport', echeance: J })],
    rappelJeune: [f('j', { jour: J, heure: '21:30' }), f('retire', { jour: J, heure: null }), f('passe', { jour: '2026-12-20', heure: '22:00' })],
  };
  const avant = JSON.stringify(t), l = planning(t, '2026-12-01', '2026-12-31', J), de = (c: string) => l.filter((x) => x.categorie === c).map((x) => x.titre).sort();
  expect(de('personnel')).toEqual(['Jardin', 'Passeport', 'personnel', 'rendezVous']);
  expect(de('famille')).toEqual(['Ampoule', 'Anniversaire de Sacha', 'Prendre des nouvelles de Sacha', 'couple', 'famille', 'foyer']);
  expect(de('religion')).toEqual(['Jour de jeûne choisi', 'coran', 'priere']);
  expect(de('sport')).toEqual(['sport']);
  expect(de('finances')).toEqual(['Loyer']);
  expect(l.find((x) => x.titre === 'Jardin')?.origine).toBe('Projets');
  expect(JSON.stringify(t)).toBe(avant);
});

it('réunit les échéances du même jour, versements à part', () => {
  const t: Toutes = { recurrent: [rec('Loyer', { montantCentimes: 65_000 }), rec('Eau', { montantCentimes: 3_050 }), rec('Internet'), rec('Salaire', { genre: 'revenu', montantCentimes: 180_000 }), rec('Assurance', { debut: '2027-02-04', frequence: 'annuel' })], evenement: [f('s', { titre: 'Salle', jour: '2027-01-04', heure: '15:00', genre: 'sport', repetition: 'semaine' })] };
  expect(vue(t, '2027-01-01', '2027-01-31')).toEqual([['2027-01-04', 'Échéances mensuelles (3 opérations)', 3], ['2027-01-04', 'Salaire', 1], ['2027-01-04', 'Salle', 1], ['2027-01-11', 'Salle', 1], ['2027-01-18', 'Salle', 1], ['2027-01-25', 'Salle', 1]]);
  expect(vue(t, '2027-02-04', '2027-02-04')[0]).toEqual(['2027-02-04', 'Échéances (4 opérations)', 4]);
  const groupe = regrouper(planning(t, '2027-01-04', '2027-01-04', J))[0]!;
  expect(groupe.elements.map((x) => x.titre)).toEqual(['Eau', 'Internet', 'Loyer']);
  // Un montant inconnu ne vaut pas zéro.
  expect(montants(groupe.elements)).toEqual({ total: 68_050, inconnus: 1 });
  expect(montants(groupe.elements.slice(1, 2))).toEqual({ total: null, inconnus: 1 });
  // Une échéance réglée ou suspendue quitte le groupe, et une seule ne se regroupe pas.
  const reglee: Toutes = { recurrent: [rec('Loyer'), rec('Eau')], mouvement: [f('m', { sens: 'depense', montantCentimes: 1, jour: '2027-01-04', recurrentId: 'Eau', echeance: '2027-01-04' })] };
  expect(vue(reglee, '2027-01-04', '2027-02-04')).toEqual([['2027-01-04', 'Loyer', 1], ['2027-02-04', 'Échéances mensuelles (2 opérations)', 2]]);
});

it('reconnaît ce qui revient chaque jour', () => {
  const t: Toutes = { evenement: [f('a', { titre: 'a', jour: J, genre: 'coran', repetition: 'jour' }), f('b', { titre: 'b', jour: J, genre: 'coran', repetition: 'semaine' })] };
  expect(planning(t, J, J, J).map(quotidien)).toEqual([true, false]);
});

it('compte les habitudes de la semaine, un jour une seule fois', () => {
  const p = (id: string, habitudeId: string, jour: string, fait = true) => f(id, { habitudeId, jour, fait });
  const t: Toutes = {
    habitude: [f('h', { nom: 'Lire', rythme: 'jour' }), f('s', { nom: 'Bilan', rythme: 'semaine' }), f('z', { nom: 'Pause', rythme: 'jour', pause: true })],
    pointage: [p('1', 'h', '2026-12-21'), p('2', 'h', '2026-12-21'), p('3', 'h', J), p('4', 'h', '2026-12-20'), p('5', 'h', '2026-12-22', false), p('6', 's', '2026-12-21')],
  };
  expect(habitudesSemaine(t, J)).toEqual([{ id: 'h', nom: 'Lire', jour: J, fait: true, fois: 2, sur: 7, duJour: true }, { id: 's', nom: 'Bilan', jour: '2026-12-21', fait: true, fois: 1, sur: 1, duJour: false }]);
  // Le même suivi, avec un objectif choisi : les jours déjà cochés comptent tels quels.
  const souple = { ...t, habitude: [f('h', { nom: 'Lire', rythme: 'jour', foisParSemaine: 3 })] };
  expect(habitudesSemaine(souple, J)).toEqual([{ id: 'h', nom: 'Lire', jour: J, fait: true, fois: 2, sur: 3, duJour: true }]);
});

it('trouve les moments libres sans supposer une fin inconnue', () => {
  const e = (titre: string, heure: string | null, heureFin?: string | null, plus: object = {}) => f(titre, { titre, jour: J, heure, heureFin, genre: 'personnel', repetition: 'jamais', ...plus });
  const libres = (l: ReturnType<typeof e>[], ...x: string[]) => { const c = creneauxLibres({ evenement: l }, J, ...x); return c && [c.libres.map((y) => `${y.de}-${y.a}`), c.sansFin]; };
  expect(libres([])).toBeNull();
  expect(libres([e('Courses', null)])).toBeNull();
  expect(libres([e('a', '10:00', '11:30'), e('b', '11:00', '12:00'), e('c', '12:20', '14:00')])).toEqual([['08:00-10:00', '14:00-22:00'], []]);
  // Un ancien événement, sans fin : la suite reste inconnue jusqu'à la fin d'un événement suivant.
  expect(libres([e('a', '10:00')])).toEqual([['08:00-10:00'], ['a']]);
  expect(libres([e('a', '10:00'), e('b', '15:00', '16:00')])).toEqual([['08:00-10:00', '16:00-22:00'], ['a']]);
  // Commencé la veille, fini ce matin.
  expect(libres([e('Nuit', '21:00', '09:00', { jour: '2026-12-23' })])).toEqual([['09:00-22:00'], []]);
  expect(libres([e('Soirée', '21:00', '00:30')])).toEqual([['08:00-21:00'], []]);
  expect(libres([e('a', '10:00', '11:00')], '14:10')).toEqual([['14:10-22:00'], []]);
  expect(libres([e('a', '10:00', '11:00', { pause: true, repetition: 'jour' })])).toBeNull();
});

it('dit la durée, et refuse une fin sans début', () => {
  expect([['15:00', '16:30'], ['22:00', '00:15'], ['09:00', '09:45'], ['09:00', '11:00']].map(([heure, heureFin]) => direDuree(dureeMinutes({ heure, heureFin })!))).toEqual(['1 h 30', '2 h 15', '45 min', '2 h']);
  expect([direHoraire({ heure: '15:00', heureFin: '16:30' }), direHoraire({ heure: '15:00' }), direHoraire({ heureFin: '16:30' })]).toEqual(['15 h 00 à 16 h 30', '15 h 00', '']);
  expect([erreurHoraire({ heure: '15:00' }), erreurHoraire({ heure: '15:00', heureFin: '16:00' })]).toEqual([null, null]);
  expect(erreurHoraire({ heureFin: '16:00' })).toMatch('heure de début');
  expect(erreurHoraire({ heure: '16:00', heureFin: '16:00' })).toMatch('identique');
});
