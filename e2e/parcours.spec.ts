import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { aller, optionProjet, toutVoir, deplier } from './navigation.ts';

const base = `${process.env.SERVEUR_TEST ?? 'postgres://siloto:siloto@127.0.0.1:5432'}/siloto_e2e`;
const photo = (page: Page, nom: string) => (process.env.PHOTOS ? page.screenshot({ path: join(process.env.PHOTOS, `${nom}.png`) }) : undefined);

/** Un navigateur séparé avec sa propre puce de sécurité simulée. */
async function appareil(browser: Browser, width: number, height: number, sombre = false) {
  const contexte = await browser.newContext({ viewport: { width, height }, colorScheme: sombre ? 'dark' : 'light' });
  const page = await contexte.newPage();
  const cdp = await contexte.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /Content.Security.Policy/i.test(m.text())) erreurs.push(m.text()); });
  return { contexte, page, erreurs };
}

async function noter(page: Page, texte: string) {
  await aller(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('dialog').getByLabel('Nom du projet').fill(texte);
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('article').filter({ hasText: texte })).toBeVisible();
}
async function actualiser(page: Page) {
  await aller(page, 'Réglages');
  await page.getByRole('button', { name: 'Actualiser' }).click();
  await expect(page.getByText('Tout est synchronisé')).toBeVisible();
}
async function modifier(page: Page, texte: string, nouveau: string) {
  await aller(page, 'Projets');
  await optionProjet(page, texte, 'Modifier le projet');
  await page.getByRole('dialog').getByLabel('Nom du projet').fill(nouveau);
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}
async function sansDebordement(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url()).toBe(true);
}
const couper = (c: BrowserContext, oui: boolean) => c.setOffline(oui);

test('du premier accès à la restauration', async ({ browser }) => {
  const tel = await appareil(browser, 390, 844);
  const pc = await appareil(browser, 1440, 900, true);
  const dossier = mkdtempSync(join(tmpdir(), 'siloto-'));
  let codes: string[] = [];

  await test.step('installation avec une clé d’accès', async () => {
    await tel.page.goto('/');
    await tel.page.getByLabel('Votre prénom').fill('Camille');
    await tel.page.getByLabel("Code d'installation").fill('mauvais-code');
    await tel.page.getByRole('button', { name: "Créer ma clé d'accès" }).click();
    await expect(tel.page.getByRole('alert')).toBeVisible();
    await tel.page.getByLabel("Code d'installation").fill('installation-de-test');
    await photo(tel.page, '1-installation');
    await tel.page.getByRole('button', { name: "Créer ma clé d'accès" }).click();
    const liste = tel.page.getByRole('list', { name: 'Codes de secours' }).getByRole('listitem');
    await expect(liste).toHaveCount(10);
    codes = await liste.allTextContents();
    await sansDebordement(tel.page);
    await expect(tel.page.getByRole('button', { name: 'Continuer' })).toBeDisabled();
    await tel.page.getByRole('checkbox').check();
    await tel.page.getByRole('button', { name: 'Continuer' }).click();
    await expect(tel.page.getByRole('heading', { name: /^Bon(jour|soir) Camille$/ })).toBeVisible();
    await photo(tel.page, '2-accueil-vide');
  });

  await test.step('saisie hors ligne, même après avoir rouvert l’application', async () => {
    await tel.page.evaluate(() => navigator.serviceWorker.ready);
    await tel.page.reload();
    await couper(tel.contexte, true);
    await tel.page.reload();
    await expect(tel.page.getByRole('heading', { name: /^Bon(jour|soir) Camille$/ })).toBeVisible();
    await noter(tel.page, 'Installer des étagères');
    await aller(tel.page, 'Accueil');
    await expect(tel.page.getByText('Hors ligne, une saisie en attente')).toBeVisible();
    await photo(tel.page, '3-accueil-hors-ligne');
    await couper(tel.contexte, false);
    await expect(tel.page.getByText('Tout est synchronisé')).toBeVisible();
  });

  await test.step('deuxième appareil par code de secours, puis sa propre clé', async () => {
    await pc.page.goto('/');
    await photo(pc.page, '4-connexion-sombre');
    await pc.page.getByRole('button', { name: 'Utiliser un code de secours' }).click();
    await pc.page.getByLabel('Code de secours').fill(codes[0]!.toLowerCase());
    await pc.page.getByRole('button', { name: 'Ouvrir Siloto' }).click();
    await aller(pc.page, 'Projets');
    await expect(pc.page.getByRole('article').filter({ hasText: 'Installer des étagères' })).toBeVisible();
    await aller(pc.page, 'Réglages');
    await deplier(pc.page, "Clés d'accès");
    await pc.page.getByRole('button', { name: "Ajouter une clé d'accès" }).click();
    await expect(pc.page.getByText("Clé d'accès ajoutée.")).toBeVisible();
    await expect(pc.page.getByText('9 codes encore utilisables')).toBeVisible();
  });

  await test.step('même projet changé des deux côtés : les deux versions restent', async () => {
    await couper(tel.contexte, true);
    await modifier(tel.page, 'Installer des étagères', 'Étagères en pin');
    await modifier(pc.page, 'Installer des étagères', 'Étagères en chêne');
    await actualiser(pc.page);
    await couper(tel.contexte, false);
    await aller(tel.page, 'Accueil');
    await tel.page.getByRole('button', { name: 'Notifications, 1 à lire' }).click();
    await tel.page.getByRole('link', { name: 'Choisir la bonne version' }).click();
    await expect(tel.page.getByText('Étagères en pin')).toBeVisible();
    await expect(tel.page.getByText('Étagères en chêne')).toBeVisible();
    await photo(tel.page, '5-conflit');
    await tel.page.getByRole('button', { name: "Garder celle d'ici" }).click();
    await expect(tel.page.getByRole('heading', { name: 'À vérifier' })).toBeHidden();
    await actualiser(tel.page);
    await actualiser(pc.page);
    await aller(pc.page, 'Projets');
    await expect(pc.page.getByRole('article').filter({ hasText: 'Étagères en pin' })).toBeVisible();
  });

  await test.step('recherche sans accents, suppression et annulation', async () => {
    await noter(pc.page, 'Préparer une malle pour l’été');
    await aller(pc.page, 'Recherche');
    await pc.page.getByLabel('Rechercher partout').fill('ete');
    await expect(pc.page.getByRole('list', { name: 'Résultats' }).getByRole('listitem')).toHaveCount(1);
    await aller(pc.page, 'Projets');
    await optionProjet(pc.page, 'malle', 'Supprimer');
    await photo(pc.page, '6-detail-sombre');
    await pc.page.getByRole('button', { name: 'Supprimer le projet' }).click();
    await expect(pc.page.getByRole('article')).toHaveCount(1);
    await pc.page.getByRole('button', { name: 'Annuler' }).click();
    await expect(pc.page.getByRole('article')).toHaveCount(2);
    await actualiser(pc.page);
  });

  await test.step('export', async () => {
    const attente = pc.page.waitForEvent('download');
    await deplier(pc.page, 'Exporter vos données');
    await pc.page.getByRole('button', { name: 'Tout exporter (JSON)' }).click();
    expect((await attente).suggestedFilename()).toMatch(/^siloto-\d{4}-\d\d-\d\d\.json$/);
    await photo(pc.page, '7-reglages-sombre');
  });

  await test.step('aucun débordement, de 360 à 1440 pixels', async () => {
    for (const [width, height] of [[360, 640], [390, 844], [820, 1180], [1440, 900]] as const) {
      await pc.page.setViewportSize({ width, height });
      for (const lien of ['Accueil', 'Salat', 'Sport', 'Finances', 'Projets', 'Réglages']) {
        await aller(pc.page, lien);
        await sansDebordement(pc.page);
      }
      await aller(pc.page, 'Accueil');
      await photo(pc.page, `9-accueil-${width}`);
    }
  });

  await test.step('restauration complète, avec une saisie faite hors ligne entre-temps', async () => {
    const env = { ...process.env, DATABASE_URL: base };
    const cle = join(dossier, 'cle'), archive = join(dossier, 's.age');
    await actualiser(tel.page);
    await couper(tel.contexte, true);
    await noter(tel.page, 'Écrite pendant la panne');
    execFileSync('age-keygen', ['-o', cle], { stdio: 'pipe' });
    const publique = execFileSync('age-keygen', ['-y', cle]).toString().trim();
    execFileSync('scripts/sauvegarder.sh', [archive], { env: { ...env, CLE_PUBLIQUE: publique } });
    execFileSync('psql', [base, '-Xq', '-c', 'drop schema public cascade', '-c', 'drop schema if exists drizzle cascade', '-c', 'create schema public'], { stdio: 'pipe' });
    execFileSync('scripts/restaurer.sh', [archive], { env: { ...env, CLE_PRIVEE: cle } });

    await couper(tel.contexte, false);
    await expect(tel.page.getByRole('heading', { name: 'Bon retour' })).toBeVisible();
    await tel.page.getByRole('button', { name: 'Ouvrir Siloto' }).click();
    await aller(tel.page, 'Accueil');
    await expect(tel.page.getByText('Tout est synchronisé')).toBeVisible();
    await aller(tel.page, 'Projets');
    await toutVoir(tel.page);
    for (const t of ['Étagères en pin', 'malle', 'Écrite pendant la panne']) await expect(tel.page.getByRole('article').filter({ hasText: t })).toBeVisible();
    await photo(tel.page, '8-accueil');
  });

  await test.step('déconnexion : rien ne reste sur l’appareil', async () => {
    await aller(tel.page, 'Réglages');
    await deplier(tel.page, 'Connexion de cet appareil');
    await tel.page.getByRole('button', { name: 'Se déconnecter de cet appareil' }).click();
    await tel.page.getByRole('button', { name: 'Confirmer la déconnexion' }).click();
    await expect(tel.page.getByRole('heading', { name: 'Bon retour' })).toBeVisible();
    const restes = await tel.page.evaluate(() => new Promise<number>((ok) => {
      const o = indexedDB.open('siloto');
      o.onsuccess = () => {
        const noms = [...o.result.objectStoreNames], t = o.result.transaction(noms);
        let n = 0;
        for (const s of noms) t.objectStore(s).count().onsuccess = (e) => { n += (e.target as IDBRequest<number>).result; };
        t.oncomplete = () => ok(n);
      };
    }));
    expect(restes).toBe(0);
  });

  for (const a of [tel, pc]) expect(a.erreurs).toEqual([]);
  rmSync(dossier, { recursive: true });
});
