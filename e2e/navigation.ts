import type { Page } from '@playwright/test';

/** Sur téléphone, les écrans secondaires sont regroupés sous « Plus ». */
export async function aller(page: Page, nom: string) {
  const menu = page.getByRole('navigation');
  await menu.waitFor();
  const lien = menu.getByRole('link', { name: nom });
  if (await lien.isVisible()) return lien.click();
  await menu.getByRole('link', { name: 'Plus' }).click();
  await page.getByRole('main').getByRole('link', { name: nom }).click();
}
