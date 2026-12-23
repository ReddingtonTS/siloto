import { expect, it } from 'vitest';
import type { Toutes } from '../src/partage/agenda.ts';
import { calculer } from '../src/partage/bilans.ts';
import { totalDons, apresMois, carnet, dernierDon, prochainRappel, rappelDon } from '../src/partage/dons.ts';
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
  expect(verifierFiche('don', { creeLe, genre: 'zakat' }).ok).toBe(true);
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

it('un don du carnet ne change pas les dépenses, un don déjà compté en reste une', () => {
  expect(situation({ mouvements: t.mouvement as never, recurrents: [], enveloppes: [], soldes: [] }, '2026-03').depense).toBe(2_900);
});

it('rappel : seulement s’il est demandé, réglable, repoussé ou coupé', () => {
  expect(prochainRappel(undefined, '2026-03-05')).toBeNull();
  expect(rappelDon({ mois: 0 }, '2020-01-01', '2026-06-05')).toBe(false);
  expect(rappelDon({ mois: 3 }, '2026-03-05', '2026-06-04')).toBe(false);
  expect(rappelDon({ mois: 3 }, '2026-03-05', '2026-06-05')).toBe(true);
  expect(rappelDon({ mois: 3 }, null, '2026-06-05')).toBe(false);
  expect(prochainRappel({ mois: 1 }, '2026-01-31')).toBe('2026-02-28');
  expect(apresMois('2026-11-30', 3)).toBe('2027-02-28');
  expect(prochainRappel({ mois: 3, repousseLe: '2026-06-10' }, '2026-03-05')).toBe('2026-09-10');
  // Un don noté après coup repart de sa propre date.
  expect(prochainRappel({ mois: 3, repousseLe: '2026-06-10' }, '2026-07-01')).toBe('2026-10-01');
});

it('un don se retrouve par son bénéficiaire ou son commentaire', () => {
  expect(chercher(lister(t), 'livres').map((x) => x.page)).toEqual(['finances/dons']);
});

it('un don relié à une dépense n’est compté qu’une fois, au montant de la dépense', () => {
  const lie = { don: [{ id: 'a', champs: { creeLe, jour: '2026-03-02', montantCentimes: 900, beneficiaire: 'Une école', mouvementId: 'x' } }, { id: 'b', champs: { creeLe, jour: '2026-03-02', mouvementId: 'x' } }], mouvement: t.mouvement } as Toutes, l = carnet(lie);
  expect(l.map((d) => [d.id, d.depenseId, d.jour, d.montantCentimes])).toEqual([['a', 'x', '2026-03-06', 900], ['m', 'm', '2026-03-04', 2_000], ['b', null, '2026-03-02', null]]);
  expect(totalDons(l)).toEqual({ nombre: 3, montant: 2_900, sansMontant: 1, enDepense: 2_900, hors: 0 });
  // La dépense supprimée, le don reste dans le carnet.
  expect(carnet({ don: [lie.don![0]!] })[0]).toMatchObject({ depenseId: null, jour: '2026-03-02', montantCentimes: 900 });
});

it('les bilans comptent tout le carnet, sans gonfler les dépenses', () => {
  const b = calculer(t, '2026-03-02', '2026-03-08', '2026-03-08');
  expect(b.dons).toEqual({ nombre: 3, montant: 3_500, sansMontant: 1, enDepense: 2_000, hors: 1_500 });
  expect(b.finances.depense).toBe(2_900);
  // Un don sans montant n'est pas zéro, et rien de noté non plus.
  expect(calculer({ don: [t.don![0]!] }, '2026-03-02', '2026-03-08', '2026-03-08').dons).toMatchObject({ nombre: 1, montant: null, sansMontant: 1 });
  expect(calculer({}, '2026-03-02', '2026-03-08', '2026-03-08').dons).toMatchObject({ nombre: 0, montant: null });
});
