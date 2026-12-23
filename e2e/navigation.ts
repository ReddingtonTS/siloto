import type { Page } from '@playwright/test';

/** Sur téléphone, les écrans secondaires sont dans le menu général. */
export async function aller(page: Page, nom: string) {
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
