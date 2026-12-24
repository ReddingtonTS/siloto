import { describe, expect, it } from 'vitest';
import { accomplies, aLaMosquee, basculerMosquee, basculerPriere, etatPriere, dateHegirienne, decaler, horaires, prochaine } from '../src/partage/salat.ts';
import { verifierFiche, type Priere, type ReglagePriere } from '../src/partage/types-fiches.ts';
import { resumer } from '../src/web/gpx.ts';

const sy: ReglagePriere = { lieu: 'Sy', latitude: 49.52, longitude: 4.82, methode: 'angle15', asr: 'standard', ete: 'proportion', ajustements: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 } };
const minutes = (d: Date) => { const [h, m] = d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).split(':').map(Number); return h! * 60 + m!; };

// Calendriers publiés par Al-Kanz pour Sy (08390), angle 15°, consultés le 22 décembre 2026.
// Leur maghrib comprend environ trois minutes de précaution.
it.each([
  ['2025-06-01', '03:39', '05:38', '13:38', '17:54', '21:42', '23:39'],
  ['2025-06-15', '03:37', '05:33', '13:41', '18:00', '21:52', '23:45'],
  ['2025-06-21', '03:38', '05:34', '13:42', '18:01', '21:54', '23:47'],
  ['2026-12-01', '06:38', '08:15', '12:30', '14:25', '16:47', '18:20'],
  ['2026-12-15', '06:51', '08:30', '12:36', '14:24', '16:44', '18:20'],
  ['2026-12-22', '06:56', '08:35', '12:39', '14:27', '16:47', '18:22'],
])('retrouve le calendrier publié du %s', (jour, ...attendus) => {
  const h = horaires(sy, jour);
  [h.fajr, h.lever, h.dhuhr, h.asr, h.maghrib, h.isha].forEach((d, i) => {
    const [a, b] = attendus[i]!.split(':').map(Number);
    expect(Math.abs(minutes(d) - (a! * 60 + b!)), `${jour} n° ${i}`).toBeLessThanOrEqual(i === 4 ? 3 : 2);
  });
});

it('applique les ajustements, et passe au lendemain après isha', () => {
  const plus = { ...sy, ajustements: { ...sy.ajustements, maghrib: 3 } };
  expect(minutes(horaires(plus, '2026-12-22').maghrib) - minutes(horaires(sy, '2026-12-22').maghrib)).toBe(3);
  expect(prochaine(sy, new Date('2026-12-22T21:00:00Z'))).toMatchObject({ nom: 'fajr' });
  expect(prochaine(sy, new Date('2026-12-22T12:00:00Z'))).toMatchObject({ nom: 'asr' });
});

it("ne transforme jamais une prière non renseignée en prière manquée", () => {
  const le = new Date('2026-12-22T12:00:00Z'), avant = new Date('2026-12-22T11:00:00Z'), apres = new Date('2026-12-22T13:00:00Z');
  expect([etatPriere(undefined, le, avant), etatPriere(null, le, apres), etatPriere(undefined, undefined, avant)]).toEqual(['aVenir', 'aNoter', 'aNoter']);
  expect([etatPriere('faite', le, avant), etatPriere('rattrapee', le, apres)]).toEqual(['faite', 'rattrapee']);
  const jour = '2026-12-21';
  expect(accomplies({ jour, fajr: 'faite', dhuhr: 'rattrapee', asr: null })).toBe(2);
  expect(accomplies({ jour, fajr: 'faite', dhuhr: 'faite', asr: 'faite', maghrib: 'faite', isha: 'faite' })).toBe(5);
  // Rien de noté, ou tout effacé : inconnu, et non zéro.
  expect([accomplies(undefined), accomplies({ jour, fajr: null })]).toEqual([null, null]);
});

describe('à la mosquée', () => {
  const suite = (depart: Partial<Priere>, ...gestes: ('accomplie' | 'mosquee' | 'rattrapee')[]) =>
    gestes.reduce<Partial<Priere>>((p, g) => ({ ...p, ...(g === 'mosquee' ? basculerMosquee(p, 'dhuhr') : basculerPriere(p, 'dhuhr', g === 'accomplie' ? 'faite' : 'rattrapee')) }), depart);
  const vu = (p: Partial<Priere>) => [p.dhuhr ?? null, aLaMosquee(p, 'dhuhr')];

  it.each([
    ['accomplie seule, sans rien dire du lieu', ['accomplie'], 'faite', false],
    ["l'icône valide la prière et note le lieu", ['mosquee'], 'faite', true],
    ["un second appui sur l'icône annule aussi la validation qu'elle avait faite", ['mosquee', 'mosquee'], null, false],
    ["l'icône ajoute le lieu à une prière accomplie", ['accomplie', 'mosquee'], 'faite', true],
    ['retirer le lieu garde la prière accomplie', ['accomplie', 'mosquee', 'mosquee'], 'faite', false],
    ['effacer la prière efface aussi le lieu', ['mosquee', 'accomplie'], null, false],
    ['effacer une prière complétée par le lieu', ['accomplie', 'mosquee', 'accomplie'], null, false],
    ["l'origine est oubliée après une annulation", ['accomplie', 'mosquee', 'accomplie', 'mosquee', 'mosquee'], null, false],
    ['une prière rattrapée garde son état', ['rattrapee', 'mosquee', 'mosquee'], 'rattrapee', false],
    ["un choix explicite ne dépend plus de l'icône", ['mosquee', 'rattrapee', 'mosquee'], 'rattrapee', false],
  ] as const)('%s', (_, gestes, etat, lieu) => {
    const p = suite({ jour: '2026-12-22', fajr: 'faite' }, ...gestes);
    expect(vu(p)).toEqual([etat, lieu]);
    expect(p.fajr).toBe('faite');
    expect(verifierFiche('priere', p)).toEqual({ ok: true });
  });

  it('laisse les anciennes prières telles quelles', () => {
    const ancienne: Priere = { jour: '2026-12-01', dhuhr: 'faite', isha: null };
    expect(verifierFiche('priere', ancienne)).toEqual({ ok: true });
    expect(aLaMosquee(ancienne, 'dhuhr')).toBe(false);
    // Sans lieu noté, aucun champ nouveau n'est écrit.
    expect(basculerPriere(ancienne, 'dhuhr', 'faite')).toEqual({ dhuhr: null });
    expect(basculerPriere(ancienne, 'asr', 'faite')).toEqual({ asr: 'faite' });
  });

  it("ignore un lieu resté sans prière, après l'échange entre deux appareils", () => {
    const seul = { jour: '2026-12-22', dhuhr: null, dhuhrMosquee: 'lieu' } as Priere;
    expect(aLaMosquee(seul, 'dhuhr')).toBe(false);
    expect(vu({ ...seul, ...basculerPriere(seul, 'dhuhr', 'faite') })).toEqual(['faite', false]);
    expect(vu(suite(seul, 'mosquee', 'mosquee'))).toEqual([null, false]);
  });
});

it('gère les changements de mois et la date hégirienne', () => {
  expect(decaler('2026-03-01', -1)).toBe('2026-02-28');
  expect(dateHegirienne('2026-12-22')).toBe('13 rajab 1448');
  // Chaque jour d'une année : même texte que le calendrier complet d'Unicode, présent sur ordinateur.
  const complet = new Intl.DateTimeFormat('fr-FR-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  for (let i = 0; i < 360; i++) { const j = decaler('2026-06-20', i); expect(complet.format(new Date(`${j}T12:00:00`))).toContain(dateHegirienne(j)); }
});

it('résume un parcours sans inventer ce qui manque', () => {
  const p = (lat: number, alt: number | null, s: number | null) => ({ lat, lon: 2, alt, le: s === null ? null : s * 1000 });
  const r = resumer([[p(48, 100, 0), p(48.01, 101, 60), p(48.02, 120, 120), p(48.03, 110, 180)], [p(49, 50, 600), p(49.01, 60, 660)]]);
  // Un degré de latitude vaut 111,195 km sur la sphère utilisée. Le saut entre les deux segments ne compte pas.
  expect(r.distanceM).toBeCloseTo(4447.8, -1);
  expect(r).toMatchObject({ dureeS: 660, deniveleM: 30 });
  expect(resumer([[p(48, null, null), p(48.01, null, null)]])).toMatchObject({ dureeS: null, deniveleM: null, debutLe: null });
});
