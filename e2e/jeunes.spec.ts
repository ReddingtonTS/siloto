import { expect, test, type Page } from '@playwright/test';
import { commencer, photo } from './sans-compte.ts';

/** Écrit une note telle que la première version l'enregistrait. */
const ancienne = (page: Page, jour: string, genre: string) => page.evaluate(({ jour, genre }) => new Promise<void>((fini, rate) => {
  const o = indexedDB.open('siloto');
  o.onerror = () => rate(o.error);
  o.onsuccess = () => {
    const t = o.result.transaction('fiches', 'readwrite');
    t.objectStore('fiches').put({ id: `${jour.replaceAll('-', '')}-0000-8000-8000-000000000003`, type: 'jeune', champs: { jour, genre }, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: `${jour}T10:00:00.000Z` });
    t.oncomplete = () => { o.result.close(); fini(); };
  };
}), { jour, genre });
const calendrier = (page: Page) => page.getByRole('region', { name: 'Calendrier des jeûnes' });
const jour = (page: Page, nom: string) => calendrier(page).getByRole('button', { name: new RegExp(`\\s${nom}`) });
const ouvrirJeunes = async (page: Page) => { await page.goto('./#/religion/jeunes'); await page.reload(); await expect(page.getByRole('heading', { name: 'Jeûnes', level: 1 })).toBeVisible(); };

test('enregistrer, retrouver et retirer un jeûne, sans toucher aux anciennes notes', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  await expect(page.getByRole('main')).toBeVisible();
  for (const [j, g] of [['2026-12-07', 'volontaire'], ['2026-12-11', 'volontaire'], ['2026-11-05', 'volontaire'], ['2025-06-02', 'volontaire'], ['2026-12-03', 'rattrapage'], ['2026-02-20', 'ramadan']] as const) await ancienne(page, j, g);
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+01:00'));
  await ouvrirJeunes(page);
  const stats = page.locator('.stats-jeunes');
  await expect(stats).toContainText('2 jours');
  await expect(stats).toContainText('3 jours');
  await photo(page, 'j1-telephone');

  // Choisir une date, confirmer, enregistrer.
  await jour(page, '21 décembre').click();
  await calendrier(page).getByRole('button', { name: 'Enregistrer un jeûne' }).click();
  const boite = page.getByRole('dialog');
  await expect(boite.getByLabel('Date du jeûne')).toHaveValue('2026-12-21');
  await photo(page, 'j2-saisie');
  await boite.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(boite).toBeHidden();
  await expect(jour(page, '21 décembre')).toHaveAccessibleName(/jeûne volontaire/);
  await expect(stats).toContainText('4 jours');

  // Un jour déjà noté ne se double pas, une ancienne note ne se remplace pas, un jour à venir ne se choisit pas.
  await calendrier(page).getByRole('button', { name: 'Enregistrer un jeûne' }).click();
  for (const [d, texte] of [['2026-12-21', 'déjà enregistré'], ['2026-12-03', 'Rattrapage'], ['2026-12-24', 'date passée']] as const) {
    await boite.getByLabel('Date du jeûne').fill(d);
    await expect(boite).toContainText(texte);
    await expect(boite.getByRole('button', { name: 'Enregistrer', exact: true })).toBeDisabled();
  }
  await boite.getByRole('button', { name: 'Fermer' }).click();
  await expect(jour(page, '24 décembre')).toBeDisabled();
  await jour(page, '3 décembre').click();
  await expect(calendrier(page)).toContainText('ancienne note conservée');
  await expect(calendrier(page).getByRole('button', { name: 'Retirer' })).toHaveCount(0);

  await jour(page, '21 décembre').click();
  await calendrier(page).getByRole('button', { name: 'Retirer' }).click();
  await expect(stats).toContainText('3 jours');
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(stats).toContainText('4 jours');

  // Historique : mois et années.
  await page.getByRole('button', { name: 'Mon historique' }).click();
  await page.getByRole('button', { name: /^Novembre 2026, 1 jour/ }).click();
  await expect(calendrier(page).getByRole('heading')).toHaveText('Novembre 2026');
  await calendrier(page).getByRole('button', { name: 'Mois suivant' }).click();
  await expect(calendrier(page).getByRole('button', { name: 'Mois suivant' })).toBeDisabled();
  await page.getByRole('button', { name: 'Mon historique' }).click();
  await page.getByRole('button', { name: 'Année précédente' }).click();
  await expect(page.getByRole('button', { name: /^Juin 2025/ })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(/manqué|0 jour/i);

  // Tout est encore là après une réouverture.
  await page.reload();
  await expect(stats).toContainText('4 jours');
  await expect(jour(page, '3 décembre')).toHaveAccessibleName(/Rattrapage/);

  for (const [nom, width, height] of [['telephone-large', 412, 915], ['tablette-portrait', 800, 1280], ['tablette', 1280, 800], ['ordinateur', 1536, 864]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('switch').first()).toBeVisible({ visible: width >= 760 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), nom).toBe(true);
    const b = (await calendrier(page).getByRole('button', { name: 'Enregistrer un jeûne' }).boundingBox())!;
    if (width < 760) expect(b.y + b.height, 'bouton à portée').toBeLessThanOrEqual(height);
    await photo(page, `j3-${nom}`);
  }
  await page.emulateMedia({ colorScheme: 'dark' });
  await photo(page, 'j4-ordinateur-sombre');
  await page.setViewportSize({ width: 390, height: 844 });
  await photo(page, 'j4-telephone-sombre');
  expect(problemes).toEqual([]);
  await contexte.close();
});
