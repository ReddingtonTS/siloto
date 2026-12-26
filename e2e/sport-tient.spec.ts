import { expect, test } from '@playwright/test';
import { deposer, id } from './finances-donnees.ts';
import { ouvrir, photo } from './sans-compte.ts';

const MAINTENANT = new Date('2026-12-24T16:20:00Z'), creeLe = '2026-12-01T08:00:00.000Z';
type Fiche = [string, string, object];
const pesee = (n: number, jour: string, poidsG: number): Fiche => [id(100 + n), 'mesure', { jour, poidsG }];
const seance = (n: number, sport: string, jour: string, plus = {}): Fiche => [id(300 + n), 'activite', { sport, jour, titre: null, distanceM: null, dureeS: 5_400, veloId: null, creeLe, ...plus }];
/** Une première pesée et une séance, puis une année fournie. */
const PEU = [pesee(0, '2026-12-22', 80_000), seance(0, 'renforcement', '2026-12-20')];
const BEAUCOUP = [
  ...Array.from({ length: 60 }, (_, i) => pesee(i, new Date(Date.UTC(2026, 11, 24 - i * 6)).toISOString().slice(0, 10), 80_000 + i * 150)),
  ...['vtt', 'veloRoute', 'renforcement', 'football', 'marche', 'autre'].flatMap((sport, s) => Array.from({ length: 12 }, (_, m) => seance(s * 20 + m, sport, `2026-${String(m + 1).padStart(2, '0')}-1${s}`, { distanceM: s < 2 || s === 4 ? 21_400 + m * 900 : null, dureeS: m === 4 ? null : 5_400, titre: sport === 'autre' ? 'Natation' : null }))),
];
/** La page ne défile pas, et rien ne dépasse ni ne passe sous la barre du bas. */
const tient = () => {
  const main = document.querySelector('main.page-sport')!, barre = document.querySelector('nav.barre')!.getBoundingClientRect(), limite = barre.height ? barre.top : innerHeight, vus = [...main.querySelectorAll<HTMLElement>('*')].filter((e) => e.getClientRects().length && !e.closest('.paysage'));
  return {
    defile: document.documentElement.scrollHeight - innerHeight, deborde: document.documentElement.scrollWidth > innerWidth, cache: vus.filter((e) => e.getBoundingClientRect().bottom > limite).map((e) => e.outerHTML.slice(0, 90)),
    sortis: [...main.querySelectorAll<HTMLElement>('.panneau')].filter((p) => [...p.querySelectorAll('*')].some((e) => e.getClientRects().length && e.getBoundingClientRect().bottom > p.getBoundingClientRect().bottom + 1)).map((p) => p.getAttribute('aria-label') ?? p.textContent!.slice(0, 40)),
    superposes: [...main.querySelectorAll('.panneau')].filter((a, i, l) => l.some((b, j) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return j > i && x.left < y.right && y.left < x.right && x.top < y.bottom - 1 && y.top < x.bottom - 1; })).length,
    coupes: vus.filter((e) => e.matches('h2, strong, small, p, span, button, a') && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
    petits: vus.filter((e) => e.matches('button, a, input')).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => e.textContent || e.getAttribute('aria-label')),
  };
};
const RIEN = { defile: 0, deborde: false, cache: [], sortis: [], superposes: 0, coupes: [], petits: [] };

for (const [nom, width, height] of [['telephone-360', 360, 740], ['telephone-407', 407, 807], ['telephone-430', 430, 932], ['tablette-portrait', 820, 1180], ['tablette-paysage', 1180, 820], ['tablette-1024', 1024, 768], ['portable', 1366, 768], ['grand-ecran', 1920, 1080]] as const) {
  for (const [quantite, fiches] of [['peu', PEU], ['beaucoup', BEAUCOUP]] as const) test(`Poids et Statistiques tiennent à l'écran, ${quantite} de données, écran simulé ${nom}`, async ({ browser }) => {
    const { contexte, page, problemes } = await ouvrir(browser, width, height, true), bouton = (name: string) => page.getByRole('button', { name, exact: true });
    await page.getByLabel('Votre prénom').fill('Camille');
    await page.getByRole('button', { name: 'Commencer' }).click();
    await page.getByRole('main').getByRole('heading', { name: /Camille/ }).waitFor();
    await page.clock.setFixedTime(MAINTENANT);
    await deposer(page, fiches);
    const verifier = async (quoi: string) => { await page.waitForTimeout(120); await photo(page, `tient-${quoi}-${quantite}-${nom}`); expect.soft(await page.evaluate(tient), `${quoi} ${nom}`).toEqual(RIEN); };

    await page.goto('./#/sport/poids');
    const lignes = page.getByRole('list', { name: 'Poids notés' }).getByRole('listitem');
    await expect(lignes.first()).toContainText('80 kg');
    await verifier('poids');
    if (quantite === 'beaucoup') {
      expect(await lignes.count()).toBeGreaterThanOrEqual(2);
      // Toutes les pesées restent accessibles, sans saut ni doublon, puis l'on revient au début.
      const lues: string[] = [];
      for (;;) { await expect(lignes.first()).toBeVisible(); lues.push(...await lignes.allTextContents()); if (await bouton('Pesées plus anciennes').isDisabled()) break; await bouton('Pesées plus anciennes').click(); }
      expect(new Set(lues).size).toBe(60);
      expect(lues).toHaveLength(60);
      while (await bouton('Pesées plus récentes').isEnabled()) await bouton('Pesées plus récentes').click();
      await expect(lignes.first()).toContainText('80 kg');
    } else await expect(bouton('Pesées plus anciennes')).toHaveCount(0);

    await page.goto('./#/sport/statistiques');
    const cases = page.getByRole('region', { name: 'Activités de la période' }).getByRole('listitem');
    await expect(cases.first()).toBeVisible();
    await verifier('mois');
    if (quantite === 'beaucoup') {
      await bouton('Cette année').click();
      await verifier('annee');
      const noms: (string | null)[] = [];
      for (;;) { noms.push(...await cases.evaluateAll((l) => l.filter((e) => e.getClientRects().length).map((e) => e.getAttribute('aria-label')))); if (!await bouton('Chiffres suivants').isVisible() || await bouton('Chiffres suivants').isDisabled()) break; await bouton('Chiffres suivants').click(); }
      expect(noms).toEqual(['Distance totale', 'Durée totale', 'Sorties à vélo', 'VTT', 'Vélo de route', 'Renforcement', 'Football', 'Marche', 'Natation']);
      await bouton('Voir les chiffres').click();
      await expect(page.getByRole('dialog', { name: 'Distance par mois' }).getByRole('listitem')).toHaveCount(12);
      await bouton('Fermer').click();
      const poids = page.getByRole('region', { name: 'Poids sur la période' });
      if (await bouton('Poids').isVisible()) { await expect(poids).toHaveCount(0); await bouton('Poids').click(); }
      await expect(poids.getByRole('img')).toBeVisible();
      await verifier('courbe');
    }
    await bouton('Période choisie').click();
    await verifier('dates');
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}
