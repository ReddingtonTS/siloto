import { expect, test, type Page } from '@playwright/test';
import { aller, deplier } from './navigation.ts';
import { commencer } from './sans-compte.ts';

const sansDebordement = async (page: Page, ou: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), ou).toBe(true);

test('le menu : les rubriques dans leurs groupes, la recherche par la loupe, la corbeille dans les Réglages', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser, 1440, 900);
  const volet = page.getByRole('navigation', { name: 'Menu général' });
  await expect(volet.locator('.groupe, a > span')).toHaveText(['Accueil', 'Salat', 'Pilotage', 'Bilans', 'Projets', 'Vie personnelle', 'Famille', 'Sport', 'Ressources', 'Religion', 'Finances', 'Organisation', 'Planning', 'Réglages']);
  await volet.getByRole('link', { name: 'Recherche' }).click();
  await expect(page.getByLabel('Rechercher partout')).toBeVisible();

  for (const [width, height] of [[320, 640], [430, 932], [820, 1180]] as const) {
    await page.setViewportSize({ width, height });
    await aller(page, 'Accueil');
    await page.getByRole('link', { name: 'Menu', exact: true }).click();
    await expect(page.getByRole('main').getByRole('link')).toHaveText([/^Salat/, /^Projets/, /^Famille/, /^Sport/, /^Religion/, /^Finances/]);
    await sansDebordement(page, `menu ${width}`);
    await aller(page, 'Recherche');
    await expect(page.getByLabel('Rechercher partout')).toBeVisible();
    await page.getByRole('link', { name: 'Retrouver un élément supprimé' }).click();
    await expect(page.getByRole('group', { name: 'Corbeille' })).toContainText('La corbeille est vide.');
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});

test('les Réglages : des plis au doigt et au clavier, sans perdre une saisie', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser, 820, 1180);
  await aller(page, 'Réglages');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Apparence', 'Données et sauvegardes', 'Fonctionnement', 'Sources et licences', 'Confidentialité']);
  // Tout est replié, l'essentiel se lit déjà.
  const plis = page.locator('details.pli');
  expect(await plis.evaluateAll((l: HTMLDetailsElement[]) => l.filter((x) => x.open).length)).toBe(0);
  await expect(plis.locator('details')).toHaveCount(0);
  await expect(page.getByText('Aucune copie pour le moment')).toBeVisible();
  await expect(page.getByLabel('Phrase secrète', { exact: true })).toBeHidden();

  await deplier(page, 'Faire une copie');
  const phrase = page.getByLabel('Phrase secrète', { exact: true });
  await phrase.fill('une phrase commencée');
  const tete = page.getByRole('group', { name: 'Faire une copie' }).locator('summary');
  await tete.click();
  await expect(phrase).toBeHidden();
  await tete.focus();
  await page.keyboard.press('Enter');
  await expect(phrase).toHaveValue('une phrase commencée');

  // Une adresse précise ouvre la bonne partie et la montre.
  for (const [adresse, nom] of [['copie', 'Faire une copie'], ['corbeille', 'Corbeille'], ['coran', 'Sources et références coraniques']] as const) {
    await page.goto('./#/');
    await page.goto(`./#/reglages/${adresse}`);
    await expect(page.getByRole('group', { name: nom, exact: true })).toHaveAttribute('open', '');
    await expect(page.getByRole('group', { name: nom, exact: true }).locator('summary')).toBeInViewport();
  }
  await page.getByRole('button', { name: 'Sombre' }).filter({ visible: true }).first().click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sombre');
  for (const [width, height] of [[320, 640], [360, 800], [430, 932], [820, 1180], [1180, 820], [1366, 768], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./#/reglages');
    await plis.evaluateAll((l: HTMLDetailsElement[]) => l.forEach((x) => { x.open = true; }));
    await expect(page.getByLabel('Phrase secrète', { exact: true })).toBeVisible();
    await sansDebordement(page, `réglages ouverts ${width}`);
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
