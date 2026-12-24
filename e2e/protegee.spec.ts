import { expect, test, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { aller } from './navigation.ts';
import { photo } from './sans-compte.ts';

const PHRASE = 'quatre mots sans lien', NOUVELLE = 'cinq autres mots sans lien';

/** Un navigateur séparé, avec sa propre puce de sécurité simulée. */
async function appareil(browser: Browser, width: number, height: number, sombre = false) {
  const contexte = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', colorScheme: sombre ? 'dark' : 'light' });
  const page = await contexte.newPage(), problemes: string[] = [], envois: string[] = [];
  const cdp = await contexte.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  page.on('pageerror', (e) => problemes.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /Content.Security.Policy/i.test(m.text())) problemes.push(m.text()); });
  contexte.on('request', (r) => { if (r.method() !== 'GET') envois.push(`${new URL(r.url()).pathname} ${r.postData() ?? ''}`); });
  return { contexte, page, problemes, envois };
}
async function noter(page: Page, texte: string) {
  await aller(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('dialog').getByLabel('Nom du projet').fill(texte);
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('article').filter({ hasText: texte })).toBeVisible();
}
async function deverrouiller(page: Page, phrase = PHRASE) {
  await page.getByLabel("Phrase de l'appareil").fill(phrase);
  await page.getByRole('button', { name: 'Ouvrir' }).click();
}
async function proteger(page: Page) {
  await expect(page.getByRole('heading', { name: 'Protéger cet appareil' })).toBeVisible();
  await page.getByLabel("Phrase de l'appareil").fill(PHRASE);
  await page.getByLabel('La même phrase, encore une fois').fill(PHRASE);
  await page.getByRole('button', { name: 'Protéger et continuer' }).click();
}
const verrouille = (page: Page) => expect(page.getByRole('heading', { name: 'Siloto est verrouillé' })).toBeVisible();
const sansDebordement = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url()).toBe(true);
/** Tout ce que la base de l'appareil contient, lu sans passer par Siloto. */
const fouiller = (page: Page) => page.evaluate(async () => {
  const d = await new Promise<IDBDatabase>((oui, non) => { const r = indexedDB.open('siloto'); r.onsuccess = () => oui(r.result); r.onerror = () => non(r.error); });
  let t = '';
  for (const n of d.objectStoreNames) {
    const lignes = await new Promise<unknown[]>((oui, non) => { const r = d.transaction(n).objectStore(n).getAll(); r.onsuccess = () => oui(r.result as unknown[]); r.onerror = () => non(r.error); });
    t += JSON.stringify(lignes, (_, v: unknown) => (v instanceof Uint8Array ? new TextDecoder('latin1').decode(v) : v instanceof ArrayBuffer ? new TextDecoder('latin1').decode(new Uint8Array(v)) : v));
  }
  d.close();
  return t;
});

test('version protégée : de la première connexion à la déconnexion à distance', async ({ browser, baseURL }, info) => {
  const tel = await appareil(browser, 390, 844), pc = await appareil(browser, 1440, 900, true);
  let codes: string[] = [];

  await test.step('une personne inconnue ne reçoit rien de l’application', async () => {
    const inconnu = await browser.newContext(), r = inconnu.request;
    for (const c of ['/index.html', '/sw.js', '/theme.js', '/coran/mushaf-1441h/001.page', '/_headers']) expect((await r.get(`${baseURL}${c}`)).status(), c).toBe(401);
    const p = await inconnu.newPage();
    await p.goto('/#/finances');
    await expect(p).toHaveURL(/\/connexion\//);
    await inconnu.close();
  });

  await test.step('création du compte', async () => {
    await tel.page.goto('/');
    await expect(tel.page.getByRole('heading', { name: 'Créer votre espace' })).toBeVisible();
    await sansDebordement(tel.page);
    await tel.page.getByLabel('Votre prénom').fill('Camille');
    await tel.page.getByLabel("Code d'installation").fill('mauvais code');
    await tel.page.getByRole('button', { name: "Créer ma clé d'accès" }).click();
    await expect(tel.page.getByRole('alert')).toContainText("n'est pas valable");
    await tel.page.getByLabel("Code d'installation").fill('installation-de-test');
    await tel.page.getByRole('button', { name: "Créer ma clé d'accès" }).click();
    await expect(tel.page.getByRole('heading', { name: 'Vos codes de secours' })).toBeVisible();
    codes = await tel.page.getByRole('list', { name: 'Codes de secours' }).getByRole('listitem').allTextContents();
    expect(codes).toHaveLength(10);
    await tel.page.getByLabel(/rangés en lieu sûr/).check();
    await tel.page.getByRole('button', { name: 'Continuer' }).click();
  });

  await test.step('phrase de l’appareil, puis une première saisie', async () => {
    await expect(tel.page.getByRole('heading', { name: 'Protéger cet appareil' })).toBeVisible();
    await sansDebordement(tel.page);
    await photo(tel.page, 'protegee-phrase');
    await tel.page.getByLabel("Phrase de l'appareil").fill(PHRASE);
    await tel.page.getByLabel('La même phrase, encore une fois').fill('autre chose de long');
    await tel.page.getByRole('button', { name: 'Protéger et continuer' }).click();
    await expect(tel.page.getByRole('alert')).toContainText('différentes');
    await proteger(tel.page);
    await tel.page.getByLabel('Votre prénom').fill('Camille');
    await tel.page.getByRole('button', { name: 'Commencer' }).click();
    await noter(tel.page, 'Installer des étagères');
    expect(await fouiller(tel.page)).not.toMatch(/étagères|Camille/);
  });

  await test.step('hors ligne : la phrase est demandée, puis tout fonctionne', async () => {
    await tel.page.evaluate(() => navigator.serviceWorker.ready);
    await tel.page.reload();
    await verrouille(tel.page);
    await photo(tel.page, 'protegee-verrou');
    await tel.contexte.setOffline(true);
    await tel.page.reload();
    await verrouille(tel.page);
    await expect(tel.page.getByText('étagères')).toHaveCount(0);
    await deverrouiller(tel.page, 'une mauvaise phrase');
    await expect(tel.page.getByRole('alert')).toContainText('pas la bonne');
    await deverrouiller(tel.page);
    await expect(tel.page.getByRole('article').filter({ hasText: 'étagères' })).toBeVisible();
    await noter(tel.page, 'Écrit hors ligne');
    await tel.contexte.setOffline(false);
  });

  await test.step('changement de phrase et verrouillage à la main', async () => {
    await aller(tel.page, 'Réglages');
    await tel.page.getByText('Changer la phrase').first().click();
    await tel.page.getByLabel('Phrase actuelle').fill(PHRASE);
    await tel.page.getByLabel('Nouvelle phrase', { exact: true }).fill(NOUVELLE);
    await tel.page.getByLabel('La nouvelle phrase, encore une fois').fill(NOUVELLE);
    await tel.page.getByRole('button', { name: 'Changer la phrase' }).click();
    await expect(tel.page.getByText('Phrase changée sur cet appareil')).toBeVisible();
    await sansDebordement(tel.page);
    await photo(tel.page, 'protegee-reglages');
    await tel.page.getByRole('button', { name: 'Verrouiller maintenant' }).click();
    await verrouille(tel.page);
    await deverrouiller(tel.page);
    await expect(tel.page.getByRole('alert')).toContainText('pas la bonne');
    await deverrouiller(tel.page, NOUVELLE);
    await expect(tel.page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  });

  const copie = info.outputPath('copie.json');
  await test.step('copie sur le téléphone, reprise sur l’ordinateur ouvert avec un code de secours', async () => {
    const f = tel.page.locator('form').filter({ has: tel.page.getByRole('button', { name: 'Créer la copie' }) });
    await f.getByLabel('Phrase secrète').fill('phrase de la copie');
    await f.getByLabel('La même phrase, encore une fois').fill('phrase de la copie');
    const [t] = await Promise.all([tel.page.waitForEvent('download'), f.getByRole('button', { name: 'Créer la copie' }).click()]);
    await t.saveAs(copie);

    await pc.page.goto('/');
    await expect(pc.page.getByRole('heading', { name: 'Bon retour' })).toBeVisible();
    await photo(pc.page, 'protegee-connexion');
    await pc.page.getByRole('button', { name: 'Utiliser un code de secours' }).click();
    await pc.page.getByLabel('Code de secours').fill(codes[0]!);
    await pc.page.getByRole('button', { name: 'Ouvrir Siloto' }).click();
    await proteger(pc.page);
    await pc.page.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await pc.page.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: readFileSync(copie) });
    await pc.page.getByLabel('Phrase secrète de la copie').fill('phrase de la copie');
    await pc.page.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await expect(pc.page.getByRole('heading', { name: /^Bon(jour|soir) Camille$/ })).toBeVisible();
    await aller(pc.page, 'Projets');
    await expect(pc.page.getByRole('article')).toHaveCount(2);
    expect(await fouiller(pc.page)).not.toMatch(/étagères|hors ligne/);
  });

  await test.step('nouvelle clé sur l’ordinateur, puis déconnexion à distance du téléphone', async () => {
    await aller(pc.page, 'Réglages');
    await pc.page.getByRole('button', { name: "Ajouter une clé d'accès" }).click();
    await expect(pc.page.getByText("Clé d'accès ajoutée.")).toBeVisible();
    await expect(pc.page.getByText('9 codes encore utilisables')).toBeVisible();
    await sansDebordement(pc.page);
    await pc.page.getByRole('button', { name: 'Déconnecter', exact: true }).click();
    await pc.page.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await expect(pc.page.getByText('Appareil déconnecté.')).toBeVisible();
    await tel.page.reload();
    await expect(tel.page.getByRole('heading', { name: 'Bon retour' })).toBeVisible();
  });

  await test.step('reconnexion par clé d’accès : les données sont toujours là', async () => {
    await tel.page.getByRole('button', { name: 'Ouvrir Siloto' }).click();
    await verrouille(tel.page);
    await deverrouiller(tel.page, NOUVELLE);
    await aller(tel.page, 'Projets');
    await expect(tel.page.getByRole('article')).toHaveCount(2);
  });

  await test.step('le verrou se ferme après 15 minutes en arrière-plan', async () => {
    await tel.page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      const vrai = Date.now; Date.now = () => vrai() + 16 * 60_000;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await verrouille(tel.page);
  });

  await test.step('phrase oubliée : effacement, puis nouveau départ', async () => {
    await tel.page.getByRole('button', { name: "J'ai oublié ma phrase" }).click();
    await tel.page.getByRole('button', { name: 'Tout effacer de cet appareil' }).click();
    await proteger(tel.page);
    await expect(tel.page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
  });

  await test.step('aucune donnée n’est jamais partie', async () => {
    const tout = [...tel.envois, ...pc.envois];
    expect(tout.every((e) => /^\/api\/(installation|connexion|secours|cles|appareils|deconnexion)/.test(e)), tout.join('\n').slice(0, 2000)).toBe(true);
    expect(tout.join()).not.toMatch(/étagères|hors ligne|quatre mots|cinq autres|phrase de la copie/);
    expect([...tel.problemes, ...pc.problemes]).toEqual([]);
  });
});
