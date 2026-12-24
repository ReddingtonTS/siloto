import { describe, expect, it } from 'vitest';
import { doublonDe, echeances, kilometrage, peseeVoisine, pesees, periode, poidsInhabituel, dateFiable, sportDuFichier, statistiques, suiviPoids, veloCertain, velosPour } from '../src/partage/sport.ts';
import { verifierFiche, type Activite, type Entretien, type Mesure, type PlanEntretien, type Velo } from '../src/partage/types-fiches.ts';

const creeLe = '2026-12-01T08:00:00.000Z';
let n = 0;
const f = <T>(id: string, champs: object) => ({ id, champs: { creeLe, ...champs } as T });
const act = (jour: string, distanceM: number | null, veloId: string | null = 'vtt', x: Partial<Activite> = {}) => f<Activite>(`a${n++}`, { sport: 'vtt', jour, distanceM, dureeS: 3600, veloId, ...x });
const VTT = f<Velo>('vtt', { nom: 'VTT', genre: 'vtt', departM: 100_000 }), ROUTE = f<Velo>('route', { nom: 'Route', genre: 'veloRoute', departM: 200_000 }), SANS = f<Velo>('ancien', { nom: 'Ancien' });
const pese = (jour: string, poidsG: number | null, noteLe?: string) => f<Mesure>(`p${n++}`, { jour, poidsG, noteLe });

describe('kilométrage', () => {
  it('ajoute le départ et chaque sortie liée, jamais celles d’un autre vélo', () => {
    const l = [act('2026-12-02', 20_000), act('2026-12-03', 30_000, 'route', { sport: 'veloRoute' }), act('2026-12-04', null), act('2026-12-05', 5_000, null)];
    expect(kilometrage(VTT, l)).toEqual({ totalM: 120_000, sorties: 2, sansDistance: 1 });
    expect(kilometrage(ROUTE, l).totalM).toBe(230_000);
    expect(kilometrage(VTT, l.slice(1)).totalM).toBe(100_000);
    expect(kilometrage(VTT, l, '2026-12-01').totalM).toBe(100_000);
  });
  it('reste inconnu sans départ ni distance', () => expect(kilometrage(SANS, [act('2026-12-02', null, 'ancien')]).totalM).toBeNull());
  it('ne choisit un vélo que sans aucun doute', () => {
    expect(veloCertain([VTT, ROUTE], 'vtt')).toBe('vtt');
    expect(veloCertain([VTT, ROUTE, SANS], 'vtt')).toBeNull();
    expect(veloCertain([VTT, { ...VTT, id: 'vtt2' }], 'vtt')).toBeNull();
    expect(veloCertain([SANS], 'vtt')).toBeNull();
    expect(veloCertain([VTT], '')).toBeNull();
    expect(velosPour([VTT, ROUTE, SANS], 'veloRoute').map((v) => v.id)).toEqual(['route', 'ancien']);
  });
});

describe('entretiens', () => {
  const plan = f<PlanEntretien>('plan', { veloId: 'vtt', nom: 'Révision générale', intervalleM: 500_000 });
  const fait = (jour: string, compteurM: number | null, x: Partial<Entretien> = {}) => f<Entretien>(`e${n++}`, { veloId: 'vtt', planId: 'plan', jour, quoi: 'Révision', compteurM, ...x });
  it('compte ce qui reste, puis repart du kilométrage de l’entretien', () => {
    expect(echeances(VTT, [plan], [], 380_000)[0]).toMatchObject({ dueM: 500_000, resteM: 120_000 });
    expect(echeances(VTT, [plan], [fait('2026-12-10', 500_000)], 500_000)[0]).toMatchObject({ dueM: 1_000_000, resteM: 500_000 });
  });
  it('laisse une échéance dépassée tant que rien n’est noté', () => expect(echeances(VTT, [plan], [], 620_000)[0]).toMatchObject({ dueM: 500_000, resteM: -120_000 }));
  it('suit le dernier en date, et ignore les autres vélos et interventions', () => {
    const l = [fait('2026-12-10', 500_000), fait('2026-06-10', 300_000), fait('2026-12-20', 900_000, { planId: null }), fait('2026-12-21', 950_000, { veloId: 'route' })];
    expect(echeances(VTT, [plan], l, 510_000)[0]!.dueM).toBe(1_000_000);
    expect(l.map((e) => e.champs.compteurM)).toEqual([500_000, 300_000, 900_000, 950_000]);
  });
  it('ne calcule rien si le dernier entretien n’a pas de kilométrage', () => expect(echeances(VTT, [plan], [fait('2026-12-10', null)], 510_000)[0]).toMatchObject({ dueM: null, resteM: null }));
  it('part du dernier entretien fait avant Siloto, et place le plus proche en premier', () => {
    const autre = f<PlanEntretien>('p2', { veloId: 'vtt', nom: 'Chaîne', intervalleM: 200_000, departM: 350_000 });
    expect(echeances(VTT, [plan, autre], [], 380_000).map((e) => [e.plan.id, e.resteM])).toEqual([['plan', 120_000], ['p2', 170_000]]);
  });
});

describe('import', () => {
  const connue = act('2026-06-21', 35_000, 'vtt', { debutLe: '2026-06-21T07:00:00.000Z', dureeS: 5400, empreinte: 'ab'.repeat(32) });
  const s = { sport: 'vtt' as const, jour: '2026-06-21', debutLe: null, distanceM: 35_000, dureeS: 5400 };
  it('reconnaît le même fichier, le même départ, et une sortie semblable', () => {
    expect(doublonDe({ ...s, jour: '2026-01-01', distanceM: 1, empreinte: 'ab'.repeat(32) }, [connue])).toMatchObject({ certain: true });
    expect(doublonDe({ ...s, debutLe: '2026-06-21T07:00:40.000Z', distanceM: 34_000 }, [connue])).toMatchObject({ certain: true });
    expect(doublonDe({ ...s, distanceM: 35_400 }, [connue])).toMatchObject({ certain: false });
    expect(doublonDe({ ...s, sport: '' }, [connue])).toMatchObject({ certain: false });
  });
  it('garde deux sorties vraiment différentes', () => {
    for (const x of [{ jour: '2026-06-22' }, { distanceM: 20_000 }, { sport: 'veloRoute' as const }, { debutLe: '2026-06-21T15:00:00.000Z' }, { distanceM: null, dureeS: null }]) expect(doublonDe({ ...s, ...x }, [connue])).toBeNull();
  });
  it('ne devine ni le vélo ni une date impossible', () => {
    expect(['mountain_biking', 'road cycling', 'cycling', 'running', null].map(sportDuFichier)).toEqual(['vtt', 'veloRoute', '', '', '']);
    const ici = Date.parse('2026-12-24T12:00:00Z');
    expect(dateFiable(Date.UTC(1989, 11, 31), ici)).toBeNull();
    expect(dateFiable(Date.UTC(2031, 0, 1), ici)).toBeNull();
    expect(dateFiable(Date.UTC(2019, 4, 2), ici)).toBe('2019-05-02T00:00:00.000Z');
  });
});

describe('poids', () => {
  const l = [pese('2026-12-22', 110_000), pese('2026-12-01', 117_000), pese('2026-12-10', null)];
  it('prend la dernière pesée, sans additionner, et compte depuis la première', () => {
    expect(suiviPoids(l, 100_000)).toMatchObject({ actuelG: 110_000, premierG: 117_000, perdusG: 7_000, nombre: 2 });
    expect(suiviPoids([...l, pese('2026-12-23', 108_000)])).toMatchObject({ actuelG: 108_000, perdusG: 9_000, part: null });
    // Une ancienne pesée ajoutée après coup ne devient pas le poids actuel.
    expect(suiviPoids([...l, pese('2026-12-05', 115_000, '2026-12-24T08:00:00.000Z')])).toMatchObject({ actuelG: 110_000 });
    expect(suiviPoids([])).toBeNull();
  });
  it('départage deux pesées du même jour par le moment de saisie', () => expect(pesees([pese('2026-12-22', 109_000, '2026-12-22T20:00:00.000Z'), pese('2026-12-22', 110_000, '2026-12-22T07:00:00.000Z')]).at(-1)!.champs.poidsG).toBe(109_000));
  it('fait confirmer un écart inhabituel', () => {
    expect([poidsInhabituel(110_000, 117_000), poidsInhabituel(110_000, 108_500), poidsInhabituel(60_000, 63_500)]).toEqual([true, false, true]);
    expect(peseeVoisine(l, '2026-12-15')!.champs.poidsG).toBe(117_000);
  });
});

describe('statistiques', () => {
  it('borne les périodes, d’une année à l’autre', () => {
    expect(periode('mois', '2026-12-24')).toEqual({ debut: '2026-12-01', fin: '2026-12-31' });
    expect(periode('moisPrecedent', '2027-01-05')).toEqual({ debut: '2026-12-01', fin: '2026-12-31' });
    expect(periode('moisPrecedent', '2028-03-31')).toEqual({ debut: '2028-02-01', fin: '2028-02-29' });
    expect(periode('anneePrecedente', '2026-12-24')).toEqual({ debut: '2025-01-01', fin: '2025-12-31' });
  });
  it('sépare les activités et ne transforme pas l’inconnu en zéro', () => {
    const l = [act('2026-12-01', 20_000), act('2026-12-31', 30_000, 'route', { sport: 'veloRoute' }), act('2026-11-30', 9_000), act('2026-12-05', null, null, { sport: 'renforcement', dureeS: null }), act('2026-12-06', null, null, { sport: 'autre', titre: 'Natation' }), act('2026-12-07', 800, null, { sport: 'autre', titre: 'natation' })];
    const s = statistiques(l, '2026-12-01', '2026-12-31');
    expect([s.velo.distanceM, s.vtt.distanceM, s.veloRoute.distanceM, s.tout.distanceM, s.velo.nombre]).toEqual([50_000, 20_000, 30_000, 50_800, 2]);
    expect(s.renforcement).toMatchObject({ nombre: 1, dureeS: null, sansDuree: 1 });
    expect(s.autres).toMatchObject([{ nom: 'Natation', nombre: 2, distanceM: 800 }]);
    expect(statistiques(l, '2020-01-01', '2020-12-31').tout).toMatchObject({ nombre: 0, distanceM: null, dureeS: null });
  });
});

it('accepte les fiches d’avant sans rien y ajouter', () => {
  for (const [type, champs] of [['velo', { nom: 'Ancien', departM: null, creeLe }], ['activite', { sport: 'marche', jour: '2026-05-01', creeLe }], ['mesure', { jour: '2026-05-01', poidsG: 70_000, sommeilMin: 430 }], ['entretien', { veloId: '7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f0001', jour: '2026-05-01', quoi: 'Chaîne', creeLe }]] as const) {
    const r = verifierFiche(type, champs);
    expect(r.ok, type).toBe(true);
  }
});
