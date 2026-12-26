import type { Locator, Page } from '@playwright/test';

/**
 * Va à un écran, et attend qu'il ait remplacé le précédent. Sans cette attente, l'essai suivant pouvait toucher
 * la barre de l'écran quitté, au moment où celle de Finances prenait sa place.
 */
export async function aller(page: Page, nom: string) {
  await toucher(page, nom);
  if (nom === 'Finances') await page.locator('nav[aria-label="Navigation de Finances"]').waitFor({ state: 'attached' });
}

/** Sur téléphone, les écrans secondaires sont dans le menu général. */
async function toucher(page: Page, nom: string) {
  const menu = page.getByRole('navigation');
  await menu.waitFor();
  const lien = menu.getByRole('link', { name: nom });
  if (await lien.isVisible()) return lien.click();
  // La recherche n'est pas une rubrique : elle s'ouvre par la loupe de l'en-tête.
  if (nom === 'Recherche') return page.getByRole('link', { name: nom, exact: true }).filter({ visible: true }).click();
  await page.getByRole('link', { name: 'Menu', exact: true }).click();
  // Finances a sa propre barre : celle de Siloto, avec ses raccourcis, revient dans le menu général.
  await page.getByRole('navigation', { name: 'Navigation principale' }).filter({ visible: true }).first().waitFor();
  if (await lien.isVisible()) return lien.click();
  await page.getByRole('main').getByRole('link', { name: nom, exact: true }).click();
}

/** Mes projets est là, avec toutes ses cartes : sur téléphone, on glisse de l'une à l'autre. */
export async function toutVoir(page: Page) {
  await page.getByRole('heading', { name: 'Mes projets', level: 1 }).waitFor();
}
/** Le menu d'une carte, puis l'action choisie. */
export async function optionProjet(page: Page, projet: string, action: string) {
  await toutVoir(page);
  await page.getByRole('article').filter({ hasText: projet }).getByRole('button', { name: /^Options/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: action }).click();
}

/** Ouvre une partie repliée des Réglages, si elle ne l'est pas déjà. */
export async function deplier(page: Page, nom: string) {
  const pli = page.getByRole('group', { name: nom, exact: true });
  await pli.waitFor();
  if (!(await pli.evaluate((x: HTMLDetailsElement) => x.open))) await pli.locator('summary').first().click();
}

/** Change de rubrique dans Religion : par les onglets, ou sur téléphone par le titre de la page, qui ouvre leur liste. */
export async function rubrique(page: Page, nom: string) {
  const parties = page.getByRole('group', { name: 'Parties de Religion' }), titre = page.locator('.tete-r h1 button');
  await parties.or(titre).first().waitFor();
  if (await titre.isVisible()) await titre.click();
  await parties.getByRole('link', { name: nom, exact: true }).click();
}

/** Sur téléphone, une liste montre ce qui tient à l'écran : tourne ses pages jusqu'à ce que l'élément y soit. */
export async function feuilleter(page: Page, element: Locator, quoi = 'Livres') {
  const suivants = page.getByRole('button', { name: `${quoi} suivants` }), precedents = page.getByRole('button', { name: `${quoi} précédents` });
  await element.or(suivants).first().waitFor();
  while (!(await element.count()) && await precedents.isEnabled()) await precedents.click();
  while (!(await element.count()) && await suivants.isEnabled()) await suivants.click();
  return element;
}
