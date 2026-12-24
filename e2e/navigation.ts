import type { Page } from '@playwright/test';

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
  await page.getByRole('link', { name: 'Menu', exact: true }).click();
  // Finances a sa propre barre : celle de Siloto, avec ses raccourcis, revient dans le menu général.
  await page.getByRole('navigation', { name: 'Navigation principale' }).filter({ visible: true }).first().waitFor();
  if (await lien.isVisible()) return lien.click();
  await page.getByRole('main').getByRole('link', { name: nom, exact: true }).click();
}
