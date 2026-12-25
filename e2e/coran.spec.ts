import { expect, test, type Page } from '@playwright/test';
import { aller, deplier } from './navigation.ts';
import { commencer, ouvrir, photo } from './sans-compte.ts';

const feuille = (page: Page, n: number) => page.getByRole('img', { name: new RegExp(`^Page ${n} du Mushaf`) });
const ouvrirPage = async (page: Page, n: number) => { await page.evaluate((x) => { location.hash = `#/lire/${x}`; }, n); await expect(feuille(page, n)).toBeVisible(); };
const mot = (page: Page, n: number) => page.getByText(`Page ${n} sur 604`);

async function glisser(page: Page, de: number, vers: number) {
  const c = await page.context().newCDPSession(page);
  const p = (x: number) => [{ x, y: 400, id: 1 }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p(de) });
  for (let i = 1; i <= 6; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: p(de + ((vers - de) * i) / 6) });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('lecteur : tourner, chercher, reprendre, puis suivre le programme', async ({ browser }, info) => {
  const { page, problemes, contexte } = await commencer(browser);
  await aller(page, 'Religion');
  await page.getByRole('link', { name: 'Ouvrir le Coran' }).click();
  await expect(feuille(page, 1)).toBeVisible();

  await test.step('boutons, clavier et glissement', async () => {
    await expect(page.getByRole('button', { name: 'Page précédente' })).toBeDisabled();
    await page.getByRole('button', { name: 'Page suivante' }).click();
    await expect(feuille(page, 2)).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(feuille(page, 3)).toBeVisible();
    // Vers la droite : la suite, comme dans un mushaf.
    await glisser(page, 60, 330);
    await expect(mot(page, 4)).toBeVisible();
    await glisser(page, 330, 60);
    await expect(mot(page, 3)).toBeVisible();
    // Une seule page à l'écran.
    await expect(page.getByRole('img', { name: /du Mushaf/ })).toHaveCount(1);
  });

  await test.step('accès par sourate, verset et page, puis signet', async () => {
    const boite = page.getByRole('dialog'), ouvrirIndex = () => page.getByRole('button', { name: /^Aller à une sourate/ }).click();
    await ouvrirIndex();
    await boite.getByLabel('Rechercher une sourate').fill('kahf');
    await boite.getByRole('button', { name: /Al Kahf/ }).click();
    await expect(feuille(page, 293)).toBeVisible();
    await ouvrirIndex();
    await boite.getByRole('button', { name: 'Verset ou page' }).click();
    await boite.getByLabel('Sourate').selectOption('2');
    await boite.getByLabel(/^Verset/).fill('287');
    await boite.getByRole('button', { name: 'Aller au verset' }).click();
    await expect(boite.getByRole('alert')).toContainText('entre 1 et 286');
    await boite.getByLabel(/^Verset/).fill('255');
    await boite.getByRole('button', { name: 'Aller au verset' }).click();
    await expect(feuille(page, 42)).toBeVisible();
    await page.getByRole('button', { name: 'Poser un signet à la page 42' }).click();
    await expect(page.getByRole('button', { name: 'Retirer le signet de la page 42' })).toBeVisible();
    await ouvrirIndex();
    await boite.getByRole('button', { name: 'Verset ou page' }).click();
    await boite.getByLabel(/^Page/).fill('100');
    await boite.getByRole('button', { name: 'Aller à la page' }).click();
    await expect(feuille(page, 100)).toBeVisible();
  });

  await test.step('réglages et dernière page confirmée retrouvés après fermeture', async () => {
    await page.getByRole('button', { name: 'Marquer cette page comme lue' }).click();
    await expect(page.getByText('Page lue, selon vous')).toBeVisible();
    // Chercher ailleurs ne déplace pas la lecture.
    await page.getByRole('button', { name: /^Aller à une sourate/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Al Kahf/ }).click();
    await expect(feuille(page, 293)).toBeVisible();
    await page.getByRole('button', { name: 'Réglages de lecture' }).click();
    await page.getByRole('button', { name: 'Nuit' }).click();
    await page.getByRole('button', { name: 'Agrandir' }).click();
    await expect(page.getByText('125 %')).toBeVisible();
    await page.getByLabel('Traduction française').selectOption('french_rashid');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await expect(page.getByText('Rachid Maach, version 1.0.6')).toBeVisible();
    await page.getByRole('link', { name: 'Quitter le lecteur' }).click();
    await expect(page.getByRole('region', { name: 'Où vous en êtes' })).toContainText('Page 100');
    await page.reload();
    await aller(page, 'Religion');
    await expect(page.getByRole('region', { name: 'Où vous en êtes' })).toContainText('Page 100');
    await page.getByRole('link', { name: 'Reprendre la lecture' }).click();
    await expect(feuille(page, 100)).toBeVisible();
    await expect(page.locator('.lecteur')).toHaveAttribute('data-papier', 'nuit');
    await photo(page, 'c1-lecteur');
  });

  await test.step("du programme de l'accueil à la page, et retour", async () => {
    await page.getByRole('link', { name: 'Quitter le lecteur' }).click();
    await aller(page, 'Planning');
    await page.getByRole('button', { name: /^Ajouter/ }).click();
    const boite = page.getByRole('dialog');
    await boite.getByLabel('Titre').fill('Lecture du matin');
    await boite.getByLabel(/^Type/).selectOption({ label: 'Lecture du Coran' });
    await boite.getByLabel('Quantité prévue').fill('2');
    await boite.getByLabel(/^Unité/).selectOption('pages');
    await boite.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(boite).toHaveCount(0);
    await aller(page, 'Accueil');
    const ligne = page.getByRole('region', { name: 'Programme du jour' }).getByRole('listitem').filter({ hasText: 'Lecture du matin' });
    await expect(ligne).toContainText('1 sur 2 pages');
    await ligne.getByRole('link').click();
    await expect(feuille(page, 100)).toBeVisible();
    await page.getByRole('button', { name: 'Page suivante' }).click();
    await expect(page.getByText('Page parcourue.')).toBeVisible({ timeout: 15_000 });
    const question = page.getByRole('dialog', { name: 'Avez-vous lu cette page ?' }), reprise = page.getByRole('region', { name: 'Où vous en êtes' });
    await page.getByRole('link', { name: 'Quitter le lecteur' }).click();
    await question.getByRole('button', { name: 'Plus tard' }).click();
    // Sans réponse, ni la reprise ni l'objectif n'avancent.
    await expect(reprise).toContainText('Page 100');
    await expect(page.getByRole('region', { name: 'Objectifs de lecture' })).toContainText('1 page');
    await aller(page, 'Accueil');
    await expect(ligne).toContainText('1 sur 2 pages');
    await page.evaluate(() => { location.hash = '#/religion/coran'; });
    await page.getByRole('region', { name: 'Pages à confirmer' }).getByRole('button', { name: 'Répondre' }).click();
    await question.getByRole('button', { name: 'Confirmer la page' }).click();
    await expect(reprise).toContainText('Page 101');
    await expect(page.getByRole('region', { name: 'Pages à confirmer' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Historique de lecture' })).toContainText('2 pages parcourues : 100, 101');
    await expect(page.getByRole('region', { name: 'Historique de lecture' })).toContainText('2 pages marquées comme lues : 100, 101');
    await page.getByRole('button', { name: 'Fixer un objectif' }).click();
    await page.getByLabel('Par jour').fill('5');
    await boite.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Objectifs de lecture' })).toContainText('2 sur 5 pages');
    await photo(page, 'c2-onglet');
    await aller(page, 'Accueil');
    await expect(ligne).toContainText('2 sur 2 pages');
    await expect(ligne).toContainText('Réalisé');
  });

  await test.step('copie chiffrée, reprise sur un autre appareil', async () => {
    const fichier = info.outputPath('copie.json'), phrase = 'quatre mots sans lien', autre = await ouvrir(browser, 820, 1180);
    await aller(page, 'Réglages');
    await deplier(page, 'Faire une copie');
    await page.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
    await page.getByLabel('La même phrase, encore une fois').fill(phrase);
    const attente = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Créer la copie' }).click();
    await (await attente).saveAs(fichier);
    await autre.page.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await autre.page.getByLabel('Fichier de copie').setInputFiles(fichier);
    await autre.page.getByLabel('Phrase secrète de la copie').fill(phrase);
    await autre.page.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await expect(autre.page.getByRole('heading', { name: /^Bon(jour|soir) Camille$/ })).toBeVisible();
    await autre.page.evaluate(() => { location.hash = '#/lire'; });
    await expect(feuille(autre.page, 101)).toBeVisible();
    await expect(autre.page.locator('.lecteur')).toHaveAttribute('data-papier', 'nuit');
    expect(autre.problemes).toEqual([]);
  });

  await contexte.close();
  expect(problemes).toEqual([]);
});

test('lecteur : une seule question en partant, et rien ne compte sans réponse', async ({ browser }) => {
  const { page, contexte, problemes } = await commencer(browser);
  await page.clock.install({ time: new Date('2026-12-22T09:00:00Z') });
  await page.reload();
  const reprise = page.getByRole('region', { name: 'Où vous en êtes' }), objectifs = page.getByRole('region', { name: 'Objectifs de lecture' }), historique = page.getByRole('region', { name: 'Historique de lecture' });
  const quitter = () => page.getByRole('link', { name: 'Quitter le lecteur' }).click(), etat = page.locator('.etat-page');
  await ouvrirPage(page, 12);

  // Une fenêtre ouverte arrête le temps.
  await page.getByRole('button', { name: 'Réglages de lecture' }).click();
  await page.clock.runFor(30_000);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect(etat).toContainText('Marquer cette page');
  for (const n of [12, 13, 14]) {
    await expect(feuille(page, n)).toBeVisible();
    await page.clock.runFor(11_000);
    await expect(etat).toContainText('Page parcourue.');
    await page.getByRole('button', { name: 'Page suivante' }).click();
  }
  await page.clock.runFor(3_000);
  await quitter();
  const question = page.getByRole('dialog', { name: 'Avez-vous lu ces pages ?' });
  await expect(question).toContainText('3 pages parcourues : 12 à 14');
  // Fermer la question laisse dans le lecteur.
  await question.getByRole('button', { name: 'Fermer' }).click();
  await expect(feuille(page, 15)).toBeVisible();
  await quitter();
  await question.getByRole('button', { name: 'Choisir' }).click();
  await question.getByRole('checkbox', { name: /Page 14/ }).uncheck();
  await expect(question).toContainText('Vous reprendrez à la page 13');
  await photo(page, 'c3-confirmer');
  await question.getByRole('button', { name: 'Confirmer les 2 pages' }).click();
  await expect(reprise).toContainText('Page 13');
  await expect(objectifs).toContainText('2 pages');
  await expect(historique).toContainText('2 pages marquées comme lues : 12, 13');
  await expect(historique).toContainText('1 page seulement consultée : 15');
  // La page écartée a eu sa réponse : la question ne revient pas.
  await expect(page.getByRole('region', { name: 'Pages à confirmer' })).toHaveCount(0);

  // Naviguer, chercher et partir sans confirmer : la position ne bouge pas, même après un rechargement.
  await ouvrirPage(page, 440);
  await page.clock.runFor(11_000);
  await expect(etat).toContainText('Page parcourue.');
  await page.goBack();
  await page.reload();
  await page.evaluate(() => { location.hash = '#/lire'; });
  await expect(feuille(page, 13)).toBeVisible();
  // Rouvrir une page déjà lue ne la recompte pas et ne déplace rien.
  await ouvrirPage(page, 12);
  await page.clock.runFor(11_000);
  await quitter();
  await expect(reprise).toContainText('Page 13');
  await expect(objectifs).toContainText('2 pages');
  await expect(page.getByRole('region', { name: 'Pages à confirmer' })).toContainText("Une page parcourue aujourd'hui : 440");
  // Annuler la dernière confirmation ramène à la précédente.
  await ouvrirPage(page, 13);
  await etat.click();
  await expect(etat).toHaveAttribute('aria-pressed', 'false');
  await quitter();
  await expect(reprise).toContainText('Page 12');
  await expect(objectifs).toContainText('1 page');
  await contexte.close();
  expect(problemes).toEqual([]);
});

test('lecteur : hors ligne, page altérée refusée, sources affichées', async ({ browser }) => {
  const { page, contexte, problemes } = await commencer(browser);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await ouvrirPage(page, 50);
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('siloto-coran')).keys()).length)).toBe(3);

  await contexte.setOffline(true);
  await page.reload();
  await expect(feuille(page, 50)).toBeVisible();
  await page.evaluate(() => { location.hash = '#/lire/300'; });
  await expect(page.getByRole('alert').filter({ hasText: "pas encore sur votre appareil" })).toBeVisible();
  await contexte.setOffline(false);
  await expect(feuille(page, 300)).toBeVisible();

  // Un fichier gardé puis abîmé est écarté et remplacé ; un fichier reçu non conforme n'est jamais affiché.
  await page.evaluate(async () => { const c = await caches.open('siloto-coran'); for (const k of await c.keys()) await c.put(k, new Response('abîmé')); });
  await page.reload();
  await expect(feuille(page, 300)).toBeVisible();
  await contexte.route('**/200.page*', (r) => r.fulfill({ body: 'autre chose' }));
  await page.evaluate(() => { location.hash = '#/lire/200'; });
  await expect(page.getByRole('alert').filter({ hasText: 'ne correspond pas' })).toBeVisible();
  await expect(feuille(page, 200)).toHaveCount(0);
  await expect(page.locator('.volet-page:not([inert]) svg')).toHaveCount(0);

  await page.getByRole('button', { name: 'Réglages de lecture' }).click();
  await page.getByRole('link', { name: 'Sources et références coraniques' }).click();
  await expect(page.getByText('Mushaf de Médine, édition de 1441 H')).toBeVisible();
  await expect(page.getByText('c2fa8d93a7c4f689b58eb32756e1ae56cd1b7ce4826f63e09723be8b092224fb')).toBeVisible();
  for (const [width, height] of [[360, 640], [844, 390], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    for (const h of ['#/lire/293', '#/religion/coran', '#/reglages/coran']) {
      await page.evaluate((x) => { location.hash = x; }, h);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${h} ${width}`).toBe(true);
    }
  }
  // Hors ligne, le navigateur signale lui-même les demandes sans réponse.
  expect(problemes.filter((p) => !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(p))).toEqual([]);
});
