import { expect, it } from 'vitest';
import { calculer } from '../src/partage/bilans.ts';

const creeLe = '2026-12-01T08:00:00.000Z';
const f = (id: string, champs: object) => ({ id, champs: { creeLe, ...champs } });

it('compte les moments réalisés, sans y mêler les contacts, les autres événements ni ce qui reste prévu', () => {
  const evenement = (['famille', 'couple', 'sport'] as const).map((genre) => f(genre, { titre: genre, jour: '2026-12-20', genre, repetition: 'jamais' }));
  const suivi = (id: string, jour: string, fait = true) => f(id + jour, { evenementId: id, jour, fait });
  const t = {
    evenement: [...evenement, f('contact', { titre: 'Appeler', jour: '2026-12-20', genre: 'famille', repetition: 'jamais', contact: 'appel', procheIds: ['p'] })],
    suivi: [suivi('famille', '2026-12-20'), suivi('couple', '2026-12-31'), suivi('sport', '2026-12-20'), suivi('contact', '2026-12-20'), suivi('famille', '2026-12-21', false), suivi('famille', '2027-01-01')],
    echange: [f('e', { procheId: 'p', jour: '2026-12-20', genre: 'appel' })],
  };
  const b = calculer(t, '2026-12-01', '2026-12-31', '2026-12-31');
  expect([b.moments, b.echanges]).toEqual([2, 1]);
});
