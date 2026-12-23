import { expect, it } from 'vitest';
import type { Toutes } from '../src/partage/agenda.ts';
import { calculer } from '../src/partage/bilans.ts';
import { apresMois, carnet, dernierDon, prochainRappel, rappelDon } from '../src/partage/dons.ts';
import { situation } from '../src/partage/finances.ts';
import { chercher, lister } from '../src/partage/recherche.ts';
import { verifierFiche } from '../src/partage/types-fiches.ts';

const creeLe = '2026-01-01T08:00:00.000Z';
const t = {
  don: [
    { id: 'a', champs: { creeLe, jour: '2026-03-02', beneficiaire: 'Une école', commentaire: 'Pour les livres' } },
    { id: 'b', champs: { creeLe } },
    { id: 'c', champs: { creeLe, jour: '2026-03-05', montantCentimes: 1_500 } },
  ],
  mouvement: [
    { id: 'm', champs: { creeLe, sens: 'depense', jour: '2026-03-04', montantCentimes: 2_000, don: 'zakat', libelle: 'Mosquée' } },
    { id: 'x', champs: { creeLe, sens: 'depense', jour: '2026-03-06', montantCentimes: 900 } },
  ],
} as Toutes;

it('tout est facultatif, mais une valeur saisie reste vérifiée', () => {
  expect(verifierFiche('don', { creeLe }).ok).toBe(true);
  expect(verifierFiche('don', { creeLe, jour: null, montantCentimes: null, beneficiaire: null, commentaire: null }).ok).toBe(true);
  expect(verifierFiche('don', { creeLe, montantCentimes: 0 }).ok).toBe(false);
  expect(verifierFiche('reglageDon', { mois: 0 }).ok).toBe(true);
  expect(verifierFiche('reglageDon', { mois: 4 }).ok).toBe(false);
});

it('réunit les nouveaux dons et ceux de la première version, sans date en dernier', () => {
  expect(carnet(t).map((d) => d.id)).toEqual(['c', 'm', 'a', 'b']);
  expect(carnet(t).find((d) => d.id === 'm')).toMatchObject({ type: 'mouvement', beneficiaire: 'Mosquée', genre: 'zakat', montantCentimes: 2_000 });
  expect(dernierDon(carnet(t), '2026-03-31')).toBe('2026-03-05');
  expect(dernierDon(carnet(t), '2026-03-03')).toBe('2026-03-02');
  expect(dernierDon(carnet({ don: [t.don![1]!] }), '2026-03-31')).toBeNull();
});

it('les bilans comptent tous les dons, les finances seulement les anciens', () => {
  expect(calculer(t, '2026-03-02', '2026-03-08', '2026-03-08').dons).toEqual({ nombre: 3, montant: 3_500, sansMontant: 1, enDepense: 1 });
  expect(calculer({ don: [t.don![0]!] }, '2026-03-02', '2026-03-08', '2026-03-08').dons).toEqual({ nombre: 1, montant: null, sansMontant: 1, enDepense: 0 });
  expect(situation({ mouvements: t.mouvement as never, recurrents: [], enveloppes: [], soldes: [] }, '2026-03').depense).toBe(2_900);
});

it('rappel : trois mois au départ, réglable, repoussé ou coupé', () => {
  expect(prochainRappel(undefined, '2026-03-05')).toBe('2026-06-05');
  expect(rappelDon(undefined, '2026-03-05', '2026-06-04')).toBe(false);
  expect(rappelDon(undefined, '2026-03-05', '2026-06-05')).toBe(true);
  expect(prochainRappel({ mois: 1 }, '2026-01-31')).toBe('2026-02-28');
  expect(apresMois('2026-11-30', 3)).toBe('2027-02-28');
  expect(rappelDon({ mois: 0 }, '2020-01-01', '2026-06-05')).toBe(false);
  expect(rappelDon(undefined, null, '2026-06-05')).toBe(false);
  expect(prochainRappel({ repousseLe: '2026-06-10' }, '2026-03-05')).toBe('2026-09-10');
  // Un don noté après coup repart de sa propre date.
  expect(prochainRappel({ repousseLe: '2026-06-10' }, '2026-07-01')).toBe('2026-10-01');
});

it('un don se retrouve par son bénéficiaire ou son commentaire', () => {
  expect(chercher(lister(t), 'livres').map((x) => x.page)).toEqual(['religion/dons']);
});
