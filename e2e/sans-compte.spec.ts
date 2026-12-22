import { expect, test, type Browser, type Page } from '@playwright/test';
import { join } from 'node:path';

const photo = (page: Page, nom: string) => (process.env.PHOTOS ? page.screenshot({ path: join(process.env.PHOTOS, `sc-${nom}.png`), animations: 'disabled' }) : undefined);
const aller = (page: Page, nom: string) => page.getByRole('navigation').getByRole('link', { name: nom }).click();
const idee = (page: Page, texte: string) => page.getByRole('article').filter({ hasText: texte });

async function ouvrir(browser: Browser, width: number, height: number, sombre = false) {
  const contexte = await browser.newContext({ viewport: { width, height }, colorScheme: sombre ? 'dark' : 'light' });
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
async function noter(page: Page, texte: string) {
  await aller(page, 'Noter vite');
  await page.getByLabel('Votre idée').fill(texte);
  await page.getByRole('button', { name: "Enregistrer l'idée" }).click();
  await expect(idee(page, texte)).toBeVisible();
}

test('sans compte : hors ligne, copie, reprise sur un autre appareil, effacement', async ({ browser }, info) => {
  const tel = await ouvrir(browser, 390, 844), pc = await ouvrir(browser, 1440, 900, true);
  const fichier = info.outputPath('copie.json'), phrase = 'quatre mots sans lien';

  await expect(tel.page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
  await photo(tel.page, '1-bienvenue');
  await tel.page.getByLabel('Votre prénom').fill('Camille');
  await tel.page.getByRole('button', { name: 'Commencer' }).click();
  await expect(tel.page.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible();
  await expect(tel.page.getByText('Enregistré sur cet appareil')).toBeVisible();

  await test.step('hors ligne, après avoir rouvert Siloto', async () => {
    await tel.page.evaluate(() => navigator.serviceWorker.ready);
    await tel.page.reload();
    await tel.contexte.setOffline(true);
    await tel.page.reload();
    await noter(tel.page, 'Installer des étagères');
    await noter(tel.page, 'À jeter');
    await idee(tel.page, 'À jeter').getByRole('button').click();
    await tel.page.getByRole('button', { name: 'Supprimer' }).click();
    await expect(idee(tel.page, 'À jeter')).toBeHidden();
    await tel.page.reload();
    await expect(tel.page.getByRole('article')).toHaveCount(1);
    await aller(tel.page, 'Accueil');
    await expect(tel.page.getByRole('heading', { name: 'Garder une copie' })).toBeVisible();
    await photo(tel.page, '2-accueil');
  });

  await test.step('copie chiffrée', async () => {
    await aller(tel.page, 'Réglages');
    await tel.page.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
    await tel.page.getByLabel('La même phrase, encore une fois').fill(phrase);
    const attente = tel.page.waitForEvent('download');
    await tel.page.getByRole('button', { name: 'Créer la copie' }).click();
    await (await attente).saveAs(fichier);
    await expect(tel.page.getByText('Copie créée.')).toBeVisible();
    await photo(tel.page, '3-reglages');
    await aller(tel.page, 'Accueil');
    await expect(tel.page.getByText('Enregistré sur cet appareil')).toBeVisible();
  });

  await test.step("reprise sur l'ordinateur", async () => {
    await pc.page.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await pc.page.getByLabel('Fichier de copie').setInputFiles(fichier);
    await pc.page.getByLabel('Phrase secrète de la copie').fill('mauvaise phrase secrète');
    await pc.page.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await expect(pc.page.getByText('Phrase secrète incorrecte')).toBeVisible();
    await pc.page.getByLabel('Phrase secrète de la copie').fill(phrase);
    await pc.page.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await expect(pc.page.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible();
    await expect(idee(pc.page, 'Installer des étagères')).toBeVisible();
    await photo(pc.page, '4-ordinateur');
  });

  await test.step('aucun débordement, de 360 à 1440 pixels', async () => {
    for (const [width, height] of [[360, 640], [390, 844], [820, 1180], [1440, 900]] as const) {
      await pc.page.setViewportSize({ width, height });
      for (const lien of ['Accueil', 'Idées', 'Noter vite', 'Réglages']) {
        await aller(pc.page, lien);
        expect(await pc.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lien} ${width}`).toBe(true);
      }
    }
  });

  await test.step('effacement complet', async () => {
    await pc.page.getByRole('button', { name: 'Effacer Siloto de cet appareil' }).click();
    await pc.page.getByRole('button', { name: 'Confirmer et tout effacer' }).click();
    await expect(pc.page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
    await pc.page.reload();
    await expect(pc.page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
  });

  expect(tel.problemes).toEqual([]);
  expect(pc.problemes).toEqual([]);
});
