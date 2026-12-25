import { chromium, devices, expect, test, type Browser, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { aller, optionProjet, toutVoir, deplier } from './navigation.ts';
import { photo } from './sans-compte.ts';

// Le Chromium allégé des essais refuse toujours les notifications : il faut le navigateur entier.
test.use(process.env.CHROMIUM ? {} : { channel: 'chromium' });

const MOT = 'quatre mots sans lien', NOUVEAU = 'cinq autres mots sans lien', INSTALLATION = process.env.CODE_INSTALLATION ?? 'installation-de-test';

/** Un navigateur séparé, avec sa propre puce de sécurité simulée. */
async function appareil(browser: Browser, width: number, height: number, sombre = false, plus = {}) {
  const contexte = await browser.newContext({ ...plus, viewport: { width, height }, reducedMotion: 'reduce', colorScheme: sombre ? 'dark' : 'light' });
  const page = await contexte.newPage(), problemes: string[] = [], envois: string[] = [], adresses: string[] = [];
  const cdp = await contexte.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  page.on('pageerror', (e) => problemes.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /Content.Security.Policy/i.test(m.text())) problemes.push(m.text()); });
  contexte.on('request', (r) => { if (/^http/.test(r.url())) adresses.push(r.url()); if (r.method() !== 'GET') envois.push(`${new URL(r.url()).pathname} ${r.postData() ?? ''}`); });
  /** Faux : l'appareil n'a reconnu ni l'empreinte, ni le visage, ni le code. */
  const reconnu = (isUserVerified: boolean) => cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified });
  return { contexte, page, problemes, envois, adresses, reconnu };
}
async function noter(page: Page, texte: string) {
  await aller(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('dialog').getByLabel('Nom du projet').fill(texte);
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('article').filter({ hasText: texte })).toBeVisible();
}
async function deverrouiller(page: Page, m = MOT) {
  await page.getByLabel('Mot de passe', { exact: true }).fill(m);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
}
async function entrer(page: Page, m = MOT) {
  await expect(page.getByRole('heading', { name: 'Connexion', exact: true })).toBeVisible();
  await page.getByLabel('Mot de passe', { exact: true }).fill(m);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}
async function choisir(page: Page, libelle: string, m: string, encore = m) {
  await page.getByLabel(libelle, { exact: true }).fill(m);
  await page.getByLabel('Le même, encore une fois').fill(encore);
}
async function commencer(page: Page, nom = 'Camille') {
  await page.getByLabel('Votre prénom').fill(nom);
  await page.getByRole('button', { name: 'Commencer' }).click();
}
/** Revenir dans Siloto suffit à le mettre à jour. */
const revenir = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
const synchronise = async (page: Page) => { await page.evaluate(() => { location.hash = '#/'; }); await expect(page.getByText('Tout est synchronisé')).toBeVisible(); };
/** Sans recharger la page. */
const versPage = (page: Page, adresse: string) => page.evaluate((a) => { location.hash = `#/${a}`; }, adresse);
const photoVue = (p: Page) => expect.poll(() => p.getByRole('article').filter({ hasText: 'étagères' }).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth).catch(() => 0)).toBe(64);
async function renommer(page: Page, ancien: string, nouveau: string) {
  await aller(page, 'Projets');
  await optionProjet(page, ancien, 'Modifier le projet');
  await page.getByRole('dialog').getByLabel('Nom du projet').fill(nouveau);
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await fiche(page, nouveau);
}
const verrouille = (page: Page) => expect(page.getByRole('heading', { name: 'Siloto est verrouillé' })).toBeVisible();
const sansDebordement = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url()).toBe(true);
/** Siloto quitte l'écran, puis revient tant de minutes plus tard. */
const arrierePlan = (page: Page, minutes: number) => page.evaluate((m) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  document.dispatchEvent(new Event('visibilitychange'));
  const vrai = Date.now; Date.now = () => vrai() + m * 60_000;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.dispatchEvent(new Event('visibilitychange'));
}, minutes);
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

/** Chrome sur Android, sans l'application. */
const { defaultBrowserType: _, viewport: __, ...ANDROID } = devices['Pixel 7'];
const fiche = async (p: Page, texte: string) => { await toutVoir(p); await expect(p.getByRole('article').filter({ hasText: texte })).toBeVisible(); };

test('version protégée : un mot de passe, puis un accès direct', async ({ browser, baseURL }, info) => {
  const pc = await appareil(browser, 1440, 900, true), tel = await appareil(browser, 390, 844, false, ANDROID);
  let codes: string[] = [];

  await test.step('une personne inconnue ne reçoit rien de l’application', async () => {
    const inconnu = await browser.newContext(), r = inconnu.request;
    for (const c of ['/index.html', '/sw.js', '/verrou-sw.js', '/theme.js', '/coran/mushaf-1441h/001.page', '/_headers']) expect((await r.get(`${baseURL}${c}`)).status(), c).toBe(401);
    const p = await inconnu.newPage();
    await p.goto('/#/finances');
    await expect(p).toHaveURL(/\/connexion\//);
    await inconnu.close();
  });

  await test.step('première connexion : le mot de passe n’est saisi qu’à cet endroit', async () => {
    const { page } = pc;
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Créer votre compte' })).toBeVisible();
    await expect(page.getByLabel('Votre prénom')).toHaveCount(0);
    await page.getByLabel("Code d'installation").fill('mauvais code');
    const creer = () => page.getByRole('button', { name: 'Créer mon compte' }).click();
    await choisir(page, 'Votre mot de passe', 'trop court');
    await creer();
    await expect(page.getByRole('alert')).toContainText('15 caractères');
    await choisir(page, 'Votre mot de passe', MOT, 'autre chose de long');
    await creer();
    await expect(page.getByRole('alert')).toContainText('différents');
    await choisir(page, 'Votre mot de passe', MOT);
    await creer();
    await expect(page.getByRole('alert')).toContainText("n'est pas valable");
    await page.getByLabel("Code d'installation").fill(INSTALLATION);
    await photo(page, 'protegee-creation');
    await creer();
    await expect(page.getByRole('heading', { name: 'Vos codes de secours' })).toBeVisible();
    codes = await page.getByRole('list', { name: 'Codes de secours' }).getByRole('listitem').allTextContents();
    expect(codes).toHaveLength(10);
    await page.getByLabel(/rangés en lieu sûr/).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    // Ni phrase ni seconde saisie : on est déjà chez soi.
    await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
    await commencer(page);
    await noter(page, 'Installer des étagères');
    expect(await fouiller(page)).not.toMatch(/étagères|Camille|quatre mots/);
  });

  await test.step('rafraîchir, rouvrir, rester longtemps en arrière-plan, avec ou sans réseau : rien n’est redemandé', async () => {
    await pc.page.evaluate(() => navigator.serviceWorker.ready);
    for (const sansReseau of [false, true]) {
      await pc.contexte.setOffline(sansReseau);
      await pc.page.reload();
      await fiche(pc.page, 'étagères');
      const onglet = await pc.contexte.newPage();
      await onglet.goto('/#/projets');
      await fiche(onglet, 'étagères');
      await onglet.close();
      await arrierePlan(pc.page, 26 * 60);
      await pc.page.waitForTimeout(300);
      await fiche(pc.page, 'étagères');
    }
    await noter(pc.page, 'Écrit hors ligne');
    await pc.contexte.setOffline(false);
    // Le mot de passe n'est nulle part sur l'appareil.
    expect(await pc.page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]))).not.toMatch(/quatre/);
  });

  await test.step('verrouiller à la main redemande le mot de passe, une fois', async () => {
    const { page } = pc;
    await aller(page, 'Réglages');
    await deplier(page, 'Verrou de cet appareil');
    await expect(page.getByLabel('Rester ouvert sur cet appareil')).toBeChecked();
    await sansDebordement(page);
    await photo(page, 'protegee-reglages');
    await page.getByRole('button', { name: 'Verrouiller maintenant' }).click();
    await verrouille(page);
    await page.reload();
    await verrouille(page);
    await photo(page, 'protegee-verrou');
    await deverrouiller(page, 'un mauvais mot de passe');
    await expect(page.getByRole('alert')).toContainText('pas le bon');
    await deverrouiller(page);
    await deplier(page, 'Verrou de cet appareil');
    await expect(page.getByLabel('Rester ouvert sur cet appareil')).toBeChecked();
    // Qui le souhaite peut le faire redemander à chaque ouverture.
    await page.getByLabel('Rester ouvert sur cet appareil').click();
    await expect(page.getByLabel('Rester ouvert sur cet appareil')).not.toBeChecked();
    const onglet = await pc.contexte.newPage();
    await onglet.goto('/#/projets');
    await verrouille(onglet);
    await onglet.close();
    await page.getByLabel('Rester ouvert sur cet appareil').click();
    await expect(page.getByLabel('Rester ouvert sur cet appareil')).toBeChecked();
  });

  const copie = info.outputPath('copie.json');
  await test.step('copie chiffrée, vérifiée sans rien changer', async () => {
    const f = pc.page.locator('form').filter({ has: pc.page.getByRole('button', { name: 'Créer la copie' }) });
    await deplier(pc.page, 'Faire une copie');
    await f.getByLabel('Phrase secrète').fill('phrase de la copie');
    await f.getByLabel('La même phrase, encore une fois').fill('phrase de la copie');
    const [t] = await Promise.all([pc.page.waitForEvent('download'), f.getByRole('button', { name: 'Créer la copie' }).click()]);
    await t.saveAs(copie);
    const v = pc.page.locator('form').filter({ has: pc.page.getByRole('button', { name: 'Vérifier sans rien changer' }) });
    await deplier(pc.page, 'Reprendre une copie');
    await v.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: readFileSync(copie) });
    await v.getByLabel('Phrase secrète de la copie').fill('phrase de la copie');
    await v.getByRole('button', { name: 'Vérifier sans rien changer' }).click();
    await expect(v.getByRole('status')).toContainText('Elle contient : 2 projets. Tout ce qui est sur cet appareil');
  });

  await test.step('second appareil : le même mot de passe, et les mêmes données arrivent seules', async () => {
    const { page } = tel;
    await page.goto('/');
    await sansDebordement(page);
    await photo(page, 'protegee-connexion');
    await expect(page.getByText('Vous resterez connecté sur cet appareil')).toBeVisible();
    // L'adresse doit pouvoir être installée par le menu de Chrome.
    const installable = async () => (await (await tel.contexte.newCDPSession(page)).send('Page.getInstallabilityErrors')).installabilityErrors.map((e) => e.errorId);
    expect((await installable()).filter((e) => e !== 'in-incognito')).toEqual([]);
    await entrer(page, 'un mauvais mot de passe');
    await expect(page.getByRole('alert')).toContainText('pas le bon');
    await entrer(page);
    // Le prénom et les données arrivent du compte : rien à reprendre, rien à ressaisir.
    await expect(page.getByRole('heading', { name: /^Bon(jour|soir) Camille$/ })).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await aller(page, 'Projets');
    await expect(page.getByRole('article')).toHaveCount(2);
    await photo(page, 'protegee-memes-donnees');
    expect(await fouiller(page)).not.toMatch(/étagères|hors ligne/);
    // Une nouvelle page ne reçoit rien de la précédente : seul ce que l'appareil garde peut l'ouvrir.
    const seconde = await tel.contexte.newPage();
    await seconde.goto('/#/projets');
    await fiche(seconde, 'étagères');
    await seconde.close();
    await tel.contexte.setOffline(true);
    await page.reload();
    await fiche(page, 'étagères');
    await tel.contexte.setOffline(false);
    // Sans ce souvenir, le mot de passe est exigé à chaque ouverture.
    await aller(page, 'Réglages');
    await sansDebordement(page);
    await deplier(page, 'Verrou de cet appareil');
    await page.getByLabel('Rester ouvert sur cet appareil').click();
    await expect(page.getByLabel('Rester ouvert sur cet appareil')).not.toBeChecked();
    expect(await page.evaluate(() => document.cookie)).toBe('');
    await aller(page, 'Projets');
    await arrierePlan(page, 16);
    await verrouille(page);
    await tel.contexte.setOffline(true);
    await page.reload();
    await deverrouiller(page);
    await fiche(page, 'étagères');
    await tel.contexte.setOffline(false);
  });

  await test.step('ce qui est saisi sur l’un apparaît sur l’autre, dans les deux sens', async () => {
    await noter(pc.page, 'Noté sur l’ordinateur');
    await synchronise(pc.page);
    await revenir(tel.page);
    await fiche(tel.page, 'Noté sur l’ordinateur');
    await noter(tel.page, 'Noté sur le téléphone');
    await synchronise(tel.page);
    await aller(pc.page, 'Projets');
    await revenir(pc.page);
    await fiche(pc.page, 'Noté sur le téléphone');
  });

  await test.step('rappels Siloto fermé : prévus depuis l’un, reçus par l’autre, et illisibles entre les deux', async () => {
    const { page, contexte } = pc, cdp = await contexte.newCDPSession(page), inscriptions: { registrationId: string; scopeURL: string }[] = [];
    await contexte.grantPermissions(['notifications']);
    // Le vrai service de notification demande Internet : seule l'inscription est imitée. Le message, lui, passe par le vrai service worker.
    await page.evaluate(async () => {
      let abonne: object | null = null;
      const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), cle = await crypto.subtle.exportKey('raw', k.publicKey);
      Object.assign(PushManager.prototype, {
        getSubscription: async () => abonne,
        subscribe: async (options: { applicationServerKey: Uint8Array }) => (abonne = { endpoint: 'https://fcm.googleapis.com/fcm/send/essai-de-siloto', options: { applicationServerKey: options.applicationServerKey.slice().buffer }, getKey: (n: string) => (n === 'auth' ? new Uint8Array(16).buffer : cle), unsubscribe: async () => { abonne = null; return true; } }),
      });
    });
    cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => inscriptions.push(...e.registrations));
    await cdp.send('ServiceWorker.enable');
    // Personne n'attend de rappel : aucune heure n'est partie, d'aucun appareil.
    const partis = () => [...pc.envois, ...tel.envois].filter((e) => e.startsWith('/api/rappels {"rappels"')).map((e) => (JSON.parse(e.slice(e.indexOf('{'))) as { rappels: { cle: string; quand: number; contenu: string }[] }).rappels);
    await versPage(tel.page, 'religion/jeunes');
    await tel.page.locator('summary').filter({ hasText: 'Rappels de jeûne' }).click();
    await tel.page.getByRole('switch', { name: /Dimanche/ }).click();
    await synchronise(tel.page);
    expect(partis()).toEqual([]);
    await synchronise(page);
    await versPage(page, 'reglages/rappels');
    const pli = page.getByRole('group', { name: 'Rappels, même Siloto fermé' }), recevoir = pli.getByLabel('Recevoir les rappels sur cet appareil');
    await expect(recevoir).not.toBeChecked();
    await recevoir.click();
    await expect(pli.getByRole('status')).toHaveText('Cet appareil est prêt.');
    await expect(recevoir).toBeChecked();
    await sansDebordement(page);
    await photo(page, 'protegee-rappels');
    await revenir(page);
    await expect.poll(() => partis().at(-1)?.length ?? 0).toBeGreaterThan(6);
    // Un changement fait sur le téléphone met à jour ce que recevra l'ordinateur.
    const avant = partis().length;
    await versPage(tel.page, 'religion/jeunes');
    await tel.page.locator('summary').filter({ hasText: 'Rappels de jeûne' }).click();
    await tel.page.getByRole('switch', { name: /Mercredi/ }).click();
    await synchronise(tel.page);
    await expect.poll(() => partis().length).toBeGreaterThan(avant);
    const liste = partis().at(-1)!;
    expect(liste.length).toBeGreaterThan(14);
    const recevoirDuServeur = (r: { cle: string; contenu: string }) => cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(baseURL!).origin, registrationId: inscriptions.at(-1)!.registrationId, data: JSON.stringify({ cle: r.cle, contenu: r.contenu }) });
    const affichees = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.body));
    await recevoirDuServeur(liste[0]!);
    await expect.poll(affichees).toEqual([expect.stringMatching(/^(🌙 Demain, lundi|Petit rappel : demain, jeudi)/)]);
    // Texte masqué : la notification arrive, sans rien dire.
    await pli.getByLabel('Afficher le texte du rappel').click();
    await expect(pli.getByLabel('Afficher le texte du rappel')).not.toBeChecked();
    await recevoirDuServeur(liste[1]!);
    await expect.poll(affichees).toContain('Vous avez un rappel.');
    await pli.getByLabel('Afficher le texte du rappel').click();
    await expect.poll(() => page.evaluate(() => new Promise((fini) => { const o = indexedDB.open('siloto-rappels'); o.onsuccess = () => { const q = o.result.transaction('etat').objectStore('etat').get('cle'); q.onsuccess = () => { o.result.close(); fini(q.result instanceof CryptoKey && !q.result.extractable); }; }; }))).toBe(true);
    await pli.getByRole('button', { name: 'Essayer' }).click();
    await expect(pli.getByRole('status')).toContainText('Fermez Siloto');
    // Arrêter : l'appareil n'est plus inscrit, et le serveur oublie les heures.
    await recevoir.click();
    await expect(recevoir).not.toBeChecked();
    const etat = await page.evaluate(async () => (await fetch('/api/rappels')).json() as Promise<{ appareils: number; cles: string[] }>);
    expect([etat.appareils, etat.cles]).toEqual([0, []]);
    await page.evaluate(async () => { for (const n of await (await navigator.serviceWorker.ready).getNotifications()) n.close(); });
    await cdp.detach();
    await page.reload();
    await synchronise(page);
  });

  await test.step('la photo d’un projet arrive sur l’autre appareil', async () => {
    const octets = Buffer.from(await tel.page.evaluate(() => { const c = document.createElement('canvas'); c.width = 64; c.height = 32; c.getContext('2d')!.fillRect(0, 0, 64, 32); return c.toDataURL('image/png').split(',')[1]!; }), 'base64');
    await aller(tel.page, 'Projets');
    await tel.page.getByRole('article').filter({ hasText: 'étagères' }).getByRole('button', { name: /^Options/ }).click();
    await tel.page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: octets });
    await photoVue(tel.page);
    await synchronise(tel.page);
    await aller(pc.page, 'Projets');
    await revenir(pc.page);
    await photoVue(pc.page);
  });

  await test.step('la même information changée des deux côtés hors ligne : les deux versions sont montrées', async () => {
    await tel.contexte.setOffline(true);
    await renommer(tel.page, 'Noté sur le téléphone', 'Version du téléphone');
    await renommer(pc.page, 'Noté sur le téléphone', 'Version de l’ordinateur');
    await synchronise(pc.page);
    await tel.contexte.setOffline(false);
    await revenir(tel.page);
    await aller(tel.page, 'Réglages');
    const carte = tel.page.locator('#a-verifier .carte');
    await expect(carte).toHaveCount(1);
    await expect(carte.locator('[data-version=ici]')).toContainText('Version du téléphone');
    await expect(carte.locator('[data-version=la]')).toContainText('Version de l’ordinateur');
    await sansDebordement(tel.page);
    await photo(tel.page, 'protegee-a-verifier');
    await carte.getByRole('button', { name: "Garder l'autre" }).click();
    await expect(carte).toHaveCount(0);
    await synchronise(tel.page);
    await aller(tel.page, 'Projets');
    await fiche(tel.page, 'Version de l’ordinateur');
    await aller(pc.page, 'Projets');
    await revenir(pc.page);
    await expect(pc.page.getByText('Version du téléphone')).toHaveCount(0);
    await expect(pc.page.getByRole('article')).toHaveCount(4);
    await aller(pc.page, 'Réglages');
    await expect(pc.page.locator('#a-verifier')).toHaveCount(0);
  });

  await test.step('reprendre une copie sur l’un : rien n’est doublé, et l’autre reste identique', async () => {
    const f = pc.page.locator('form').filter({ has: pc.page.getByRole('button', { name: 'Reprendre cette copie' }) });
    await deplier(pc.page, 'Reprendre une copie');
    await f.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: readFileSync(copie) });
    await f.getByLabel('Phrase secrète de la copie').fill('phrase de la copie');
    await f.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await expect(f.getByRole('status')).toContainText('Copie reprise');
    await aller(pc.page, 'Projets');
    await expect(pc.page.getByRole('article')).toHaveCount(4);
    await aller(pc.page, 'Réglages');
  });

  await test.step('changement du mot de passe : les données et les autres appareils ne bougent pas', async () => {
    const { page } = pc;
    await deplier(page, 'Changer le mot de passe');
    const f = page.locator('form').filter({ has: page.getByRole('button', { name: 'Changer le mot de passe' }) });
    await f.getByLabel('Mot de passe actuel').fill('un mauvais mot de passe');
    await f.getByLabel('Nouveau mot de passe').fill(NOUVEAU);
    await f.getByLabel('Le même, encore une fois').fill(NOUVEAU);
    await f.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expect(f.getByRole('alert')).toContainText('pas le bon');
    await f.getByLabel('Mot de passe actuel').fill(MOT);
    await f.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expect(f.getByRole('status')).toContainText('Mot de passe changé');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  });

  await test.step('déconnexion volontaire : la clé gardée disparaît, même sans réseau', async () => {
    const { page } = pc;
    // L'envoi échoue, puis la personne se déconnecte : la saisie attend ici et part à la connexion suivante.
    await page.route('**/api/synchro', (r) => r.abort());
    await noter(page, 'Pas encore parti');
    await aller(page, 'Réglages');
    await deplier(page, 'Connexion de cet appareil');
    await expect(page.getByText("Une saisie n'est pas encore partie")).toBeVisible();
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(page).toHaveURL(/connexion/);
    await page.unroute('**/api/synchro');
    await expect(page.getByRole('heading', { name: 'Connexion', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.cookie)).toBe('');
    await pc.contexte.setOffline(true);
    await page.goto('/#/projets');
    await verrouille(page);
    await pc.contexte.setOffline(false);
    await page.reload();
    await entrer(page, MOT);
    await expect(page.getByRole('alert')).toContainText('pas le bon');
    await entrer(page, NOUVEAU);
    await aller(page, 'Projets');
    await fiche(page, 'étagères');
  });

  await test.step('déconnexion à distance : le nouveau mot de passe suffit, l’ancien n’est plus jamais demandé', async () => {
    await aller(pc.page, 'Réglages');
    await deplier(pc.page, 'Appareils connectés');
    await pc.page.getByRole('button', { name: 'Déconnecter', exact: true }).click();
    await pc.page.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await expect(pc.page.getByText('Appareil déconnecté.')).toBeVisible();
    await tel.page.reload();
    await entrer(tel.page, NOUVEAU);
    await verrouille(tel.page);
    await deverrouiller(tel.page, NOUVEAU);
    await aller(tel.page, 'Projets');
    await toutVoir(tel.page);
    await expect(tel.page.getByRole('article')).toHaveCount(5);
    await fiche(tel.page, 'Pas encore parti');
  });

  await test.step('navigateur entièrement fermé, puis rouvert : ni mot de passe ni connexion', async () => {
    // Hors du dossier des essais : son nom contient des accents, que Chromium supporte mal pour un profil.
    const dossier = mkdtempSync(join(tmpdir(), 'siloto-profil-')), options = { ...info.project.use.launchOptions, baseURL, locale: 'fr-FR', timezoneId: 'Europe/Paris', viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' as const };
    let c = await chromium.launchPersistentContext(dossier, options), p = c.pages()[0]!;
    await p.goto('/');
    await entrer(p, NOUVEAU);
    await noter(p, 'Gardé après fermeture');
    await p.evaluate(() => navigator.serviceWorker.ready);
    // Partie avant la fermeture : le téléphone la recevra. Fermé plus tôt, le navigateur l'enverrait à sa prochaine ouverture.
    await synchronise(p);
    for (const sansReseau of [false, true]) {
      await c.close();
      c = await chromium.launchPersistentContext(dossier, options);
      await c.setOffline(sansReseau);
      p = c.pages()[0]!;
      await p.goto('/#/projets');
      await fiche(p, 'Gardé après fermeture');
    }
    // Fermé à distance : à la prochaine ouverture avec du réseau, l'appareil oublie la clé.
    await c.setOffline(false);
    await p.evaluate(() => fetch('/api/deconnexion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
    await p.reload();
    await expect(p.getByRole('heading', { name: 'Connexion', exact: true })).toBeVisible();
    await c.setOffline(true);
    await p.goto('/#/projets');
    await verrouille(p);
    await c.close();
    rmSync(dossier, { recursive: true, force: true });
  });

  const autre = await appareil(browser, 800, 1280);
  await test.step('second compte, sur invitation seulement', async () => {
    await deplier(pc.page, 'Second compte');
    await pc.page.getByRole('button', { name: 'Créer une invitation' }).click();
    const invitation = await pc.page.locator('[data-invitation]').innerText();
    await photo(pc.page, 'protegee-invitation');
    await autre.page.goto('/');
    await autre.page.getByRole('button', { name: "J'ai reçu une invitation" }).click();
    await sansDebordement(autre.page);
    const creer = async (code: string) => { await autre.page.getByLabel("Code d'invitation").fill(code); await autre.page.getByRole('button', { name: 'Créer mon compte' }).click(); };
    await choisir(autre.page, 'Votre mot de passe', 'encore un autre mot');
    await creer(INSTALLATION);
    await expect(autre.page.getByRole('alert')).toContainText("n'est pas valable");
    await creer(invitation);
    await autre.page.getByLabel(/rangés en lieu sûr/).check();
    await autre.page.getByRole('button', { name: 'Continuer' }).click();
    await commencer(autre.page, 'Sacha');
    await aller(autre.page, 'Projets');
    await expect(autre.page.getByRole('article')).toHaveCount(0);
    await aller(autre.page, 'Réglages');
    await expect(autre.page.getByRole('heading', { name: 'Appareils connectés' })).toBeVisible();
    await expect(autre.page.getByRole('heading', { name: 'Second compte' })).toHaveCount(0);
    await expect(autre.page.getByRole('button', { name: 'Déconnecter', exact: true })).toHaveCount(0);
  });

  await test.step('l’appareil de l’un, ouvert avec le compte de l’autre : rien ne s’ouvre tout seul', async () => {
    const biscuits = await autre.contexte.cookies(), avant = await pc.contexte.cookies();
    await pc.contexte.addCookies(biscuits.filter((b) => b.name === '__Host-siloto'));
    await pc.page.reload();
    await verrouille(pc.page);
    await expect(pc.page.locator('.alerte')).toContainText("les données d'un autre compte");
    await photo(pc.page, 'protegee-autre-compte');
    await pc.contexte.addCookies(avant.filter((b) => b.name === '__Host-siloto'));
    await pc.page.reload();
    await expect(pc.page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  });

  await test.step('retrait du second compte', async () => {
    await deplier(pc.page, 'Second compte');
    await pc.page.getByRole('button', { name: "Retirer l'accès" }).click();
    await pc.page.getByRole('button', { name: 'Confirmer le retrait' }).click();
    await expect(pc.page.getByText('Second compte retiré.')).toBeVisible();
    await autre.page.reload();
    await expect(autre.page.getByRole('heading', { name: 'Connexion', exact: true })).toBeVisible();
    expect(await fouiller(autre.page)).not.toMatch(/Sacha/);
  });

  await test.step('mot de passe oublié : code de secours, effacement, nouveau mot de passe', async () => {
    const { page } = tel;
    await aller(page, 'Réglages');
    await deplier(page, 'Connexion de cet appareil');
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await page.getByRole('button', { name: 'Mot de passe oublié' }).click();
    await page.getByLabel('Code de secours').fill(codes[0]!);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await choisir(page, 'Nouveau mot de passe', 'troisieme mot de passe');
    await photo(page, 'protegee-nouveau');
    await page.getByRole('button', { name: 'Enregistrer et continuer' }).click();
    // Rien n'est perdu, et l'ancien mot de passe ne sert plus.
    await verrouille(page);
    await deverrouiller(page, 'troisieme mot de passe');
    await aller(page, 'Projets');
    await toutVoir(page);
    await expect(page.getByRole('article')).toHaveCount(6);
  });

  await test.step('effacement d’un appareil : le compte garde tout, et le mot de passe le rend', async () => {
    const { page } = tel;
    await aller(page, 'Réglages');
    await deplier(page, 'Effacer cet appareil');
    await page.getByRole('button', { name: 'Effacer Siloto de cet appareil' }).click();
    await expect(page.getByText('Vos données restent dans votre compte et sur vos autres appareils')).toBeVisible();
    await page.getByRole('button', { name: 'Confirmer et tout effacer' }).click();
    await expect(page.getByRole('heading', { name: 'Confirmez votre mot de passe' })).toBeVisible();
    await photo(page, 'protegee-confirmer');
    await page.getByLabel('Mot de passe', { exact: true }).fill('troisieme mot de passe');
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.getByRole('heading', { name: /^Bon(jour|soir) Camille$/ })).toBeVisible();
    await noter(page, 'Après effacement');
    await toutVoir(page);
    await expect(page.getByRole('article')).toHaveCount(7);
    // La photo revient du compte avec le reste.
    await photoVue(page);
    // L'ordinateur, resté ouvert, continue de recevoir après le changement de mot de passe.
    await aller(pc.page, 'Projets');
    await synchronise(page);
    await revenir(pc.page);
    await fiche(pc.page, 'Après effacement');
  });

  await test.step('essais répétés : bloqués', async () => {
    const c = await browser.newContext(), base = new URL(baseURL!).origin, statuts: number[] = [];
    for (let i = 0; i < 11; i++) statuts.push((await c.request.post(`${base}/api/motdepasse/connexion`, { headers: { origin: base }, data: { preuve: 'Z'.repeat(43), appareil: 'Essai' } })).status());
    expect(statuts).toEqual([...Array<number>(10).fill(401), 429]);
    await c.close();
  });

  await test.step('rien de lisible ni aucun mot de passe n’est jamais parti', async () => {
    const tout = [...tel.envois, ...pc.envois, ...autre.envois];
    expect(tout.every((e) => /^\/api\/(motdepasse|connexion|secours|codes|synchro|trousseau|morceaux|appareils|deconnexion|second|rappels)/.test(e)), tout.join('\n').slice(0, 2000)).toBe(true);
    expect(tout.join()).not.toMatch(/Camille|Sacha|étagères|hors ligne|Noté sur|Pas encore|Version d|fermeture|effacement|quatre mots|cinq autres|encore un autre|troisieme|mauvais mot|phrase de la copie/);
    // Une simple lecture pourrait aussi porter une donnée : chaque adresse demandée est celle d'un fichier de Siloto ou de la connexion.
    const lues = [...tel.adresses, ...pc.adresses, ...autre.adresses], fichier = /^\/($|index\.html$|assets\/|connexion\/|coran\/|pdfjs\/|api\/|workbox-[\w-]+\.js$|(sw|theme|rappels-sw|verrou-sw|registerSW)\.js$|manifest\.webmanifest$|icone)/;
    expect(lues.filter((a) => { const u = new URL(a); return u.origin !== new URL(baseURL!).origin || !fichier.test(u.pathname) || /[^\w=&.-]/.test(u.search.slice(1)); })).toEqual([]);
    expect([...tel.problemes, ...pc.problemes, ...autre.problemes]).toEqual([]);
  });
});
