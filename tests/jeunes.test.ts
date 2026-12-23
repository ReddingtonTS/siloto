import { expect, it } from 'vitest';
import { fichierIcs } from '../src/partage/agenda.ts';
import { direHeure, evenementsRappels, ID_REGLAGE_JEUNE, parMois, suggestion, totalAnnee } from '../src/partage/jeunes.ts';
import { ID_REGLAGE_CORAN } from '../src/partage/lecture-coran.ts';
import { ID_REGLAGE_MEMO } from '../src/partage/memorisation.ts';
import { verifierFiche } from '../src/partage/types-fiches.ts';

const le = (jour: string, heure: string) => new Date(`${jour}T${heure}:00`);

it('compte les jeûnes volontaires seulement, une fois par jour, sans mois à zéro', () => {
  const m = parMois([
    { jour: '2026-12-07', genre: 'volontaire' }, { jour: '2026-12-07', genre: 'volontaire' }, { jour: '2026-10-01', genre: 'volontaire' }, { jour: '2025-12-31', genre: 'volontaire' },
    { jour: '2026-03-01', genre: 'ramadan' }, { jour: '2026-04-01', genre: 'rattrapage' }, { jour: '2026-05-01', genre: null },
  ]);
  expect([...m]).toEqual([['2025-12', 1], ['2026-10', 1], ['2026-12', 1]]);
  expect([totalAnnee(m, '2026'), totalAnnee(m, '2025'), totalAnnee(m, '2024')]).toEqual([2, 1, 0]);
});

it("ne propose rien sans choix explicite, ni avant l'heure, ni après minuit", () => {
  // Le 20 décembre 2026 est un dimanche, le 23 un mercredi.
  expect(suggestion(undefined, le('2026-12-20', '22:30'))).toBeNull();
  expect(suggestion({}, le('2026-12-20', '22:30'))).toBeNull();
  const r = { dimanche: true, mercredi: true, mercrediHeure: '20:15' };
  expect(suggestion(r, le('2026-12-20', '21:59'))).toBeNull();
  expect(suggestion(r, le('2026-12-20', '22:00'))).toMatchObject({ cle: 'dimanche', jour: '2026-12-20', texte: expect.stringContaining('lundi') });
  expect(suggestion(r, le('2026-12-21', '00:01'))).toBeNull();
  expect(suggestion(r, le('2026-12-23', '20:15'))).toMatchObject({ cle: 'mercredi', texte: expect.stringContaining('jeudi') });
  expect(suggestion({ ...r, mercredi: false }, le('2026-12-23', '22:00'))).toBeNull();
  expect(suggestion({ ...r, pause: true }, le('2026-12-20', '22:30'))).toBeNull();
});

it("écrit les rappels actifs pour l'agenda, au prochain jour voulu", () => {
  const maintenant = le('2026-12-22', '10:00'), e = evenementsRappels({ dimanche: true, mercredi: true, mercrediHeure: '21:30' }, maintenant);
  expect(e.map((x) => [x.champs.jour, x.champs.heure])).toEqual([['2026-12-27', '22:00'], ['2026-12-23', '21:30']]);
  for (const x of e) expect(verifierFiche('evenement', x.champs)).toEqual({ ok: true });
  const l = fichierIcs(e, maintenant).split('\r\n');
  for (const x of ['DTSTART:20261227T220000', 'DTSTART:20261223T213000', 'TRIGGER:-PT0M']) expect(l).toContain(x);
  expect([l.filter((x) => x === 'BEGIN:VCALENDAR').length, l.filter((x) => x === 'BEGIN:VEVENT').length, l.filter((x) => x === 'RRULE:FREQ=WEEKLY').length]).toEqual([1, 2, 2]);
  expect(evenementsRappels({ mercredi: true }, maintenant)).toHaveLength(1);
});

it('a son propre réglage, et lit toujours les notes anciennes', () => {
  expect(new Set([ID_REGLAGE_JEUNE, ID_REGLAGE_CORAN, ID_REGLAGE_MEMO]).size).toBe(3);
  expect(verifierFiche('reglageJeune', { dimanche: true, dimancheHeure: '21:30', pause: false }).ok).toBe(true);
  expect(verifierFiche('reglageJeune', { dimancheHeure: '25:00' }).ok).toBe(false);
  for (const genre of ['ramadan', 'rattrapage', 'volontaire', null]) expect(verifierFiche('jeune', { jour: '2026-03-01', genre }).ok).toBe(true);
  expect([direHeure('22:00'), direHeure('09:05')]).toEqual(['22 h', '9 h 05']);
});
