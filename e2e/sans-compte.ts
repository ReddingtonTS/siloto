import type { Browser, Page } from '@playwright/test';
import { join } from 'node:path';

export const photo = (page: Page, nom: string) => (process.env.PHOTOS ? page.screenshot({ path: join(process.env.PHOTOS, `sc-${nom}.png`), animations: 'disabled' }) : undefined);

export async function ouvrir(browser: Browser, width: number, height: number, sombre = false) {
  // Sans animations : sur une machine chargée, un clic donné pendant l'ouverture d'une boîte tombait parfois à côté.
  const contexte = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 700, colorScheme: sombre ? 'dark' : 'light' });
  const page = await contexte.newPage();
  const problemes: string[] = [];
  page.on('pageerror', (e) => problemes.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problemes.push(m.text()); });
  // Promesse de cette version : aucune donnée ne sort. Toute demande doit être une simple lecture des fichiers de Siloto.
  contexte.on('request', (r) => {
    if (!/^(blob|data):/.test(r.url()) && (r.method() !== 'GET' || !r.url().startsWith('http://localhost:8791/siloto/') || r.url().includes('/api/'))) problemes.push(`${r.method()} ${r.url()}`);
  });
  await page.goto('./');
  return { contexte, page, problemes };
}

export async function commencer(browser: Browser, width = 390, height = 844) {
  const a = await ouvrir(browser, width, height);
  await a.page.getByLabel('Votre prénom').fill('Camille');
  await a.page.getByRole('button', { name: 'Commencer' }).click();
  return a;
}
