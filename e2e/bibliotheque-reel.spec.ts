import { chromium, expect, test, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ajouterLivre, etagere, sha } from './bibliotheque-inventee.ts';
import { photo } from './sans-compte.ts';
import { deplier } from './navigation.ts';

/** Sur un vrai ouvrage, qui n'entre jamais dans le dépôt : `BIBLIO_PDF=chemin`, et `BIBLIO_FICHE` pour ses informations, en JSON. */
const PDF = process.env.BIBLIO_PDF ?? '';
test.skip(!PDF, 'BIBLIO_PDF absent');
test.setTimeout(240_000);

test('un vrai ouvrage : toutes les pages, navigateur fermé, hors ligne, copie vers un autre appareil', async ({}, info) => {
  const original = readFileSync(PDF), attendu = sha(original), phrase = 'quatre mots sans lien', { categorie = 'Hadith', ...champs } = JSON.parse(process.env.BIBLIO_FICHE ?? '{"Titre":"Essai","Auteur":"Essai"}') as Record<string, string>;
  // Deux profils séparés, gardés sur le disque : deux appareils, que l'on peut vraiment fermer.
  const dossier = mkdtempSync(join(tmpdir(), 'siloto-')), sorties: string[] = [];
  const demarrer = async (nom: string) => {
    const c = await chromium.launchPersistentContext(join(dossier, nom), { ...info.project.use.launchOptions, baseURL: info.project.use.baseURL!, locale: 'fr-FR', viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.PHOTOS ? 2 : 1, reducedMotion: 'reduce', acceptDownloads: true }), p = c.pages()[0] ?? (await c.newPage());
    c.on('request', (r) => { if (!/^(blob|data):/.test(r.url()) && (r.method() !== 'GET' || !r.url().startsWith(info.project.use.baseURL!))) sorties.push(`${r.method()} ${r.url()}`); });
    p.on('pageerror', (e) => sorties.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') sorties.push(m.text()); });
    return { c, p };
  };
  const entrer = async (p: Page) => { await p.goto('./'); await p.getByLabel('Votre prénom').fill('Camille'); await p.getByRole('button', { name: 'Commencer' }).click(); };
  let a = await demarrer('a');
  await entrer(a.p);
  await a.p.goto('./#/religion/bibliotheque');
  const debut = Date.now();
  await ajouterLivre(a.p, { name: 'ouvrage.pdf', buffer: original }, champs, categorie);
  const { livres: [fiche], pdf } = await etagere(a.p), total = Number(fiche!.champs.pages);
  expect(pdf).toEqual([attendu]);
  console.log(`Ajouté en ${Date.now() - debut} ms, ${total} pages`);

  // Chaque page s'affiche, aucune n'est vide de dessin.
  await a.p.getByRole('link', { name: 'Commencer la lecture' }).click();
  const numero = (p: Page) => p.getByLabel('Aller à la page');
  for (let n = 1; n <= total; n++) {
    await expect(numero(a.p)).toHaveValue(String(n));
    await expect.poll(() => a.p.locator(`[data-page="${n}"] canvas`).evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(c.width / 2, c.height / 2, 1, 1).data[3])).toBe(255);
    if (n < total) await a.p.getByRole('button', { name: 'Page suivante' }).click();
  }
  await expect(a.p.getByText("n'a pas pu être affichée")).toHaveCount(0);
  const milieu = Math.ceil(total / 2);
  await numero(a.p).fill(String(milieu));
  await numero(a.p).press('Enter');
  await expect.poll(async () => (await etagere(a.p)).positions[0]?.page).toBe(milieu);

  // Navigateur fermé pour de bon, puis rouvert sans réseau.
  await a.p.evaluate(async () => { await navigator.serviceWorker.ready; });
  await a.p.reload();
  await a.c.close();
  a = await demarrer('a');
  await a.c.setOffline(true);
  await a.p.goto('./#/religion/bibliotheque');
  await expect(a.p.getByRole('article')).toContainText(`Page ${milieu} sur ${total}`);
  await a.p.getByRole('link', { name: 'Reprendre la lecture' }).click();
  await expect(numero(a.p)).toHaveValue(String(milieu));
  await expect(a.p.locator(`[data-page="${milieu}"] canvas`)).toBeVisible();
  await a.c.setOffline(false);

  await a.p.goto('./#/reglages');
  await deplier(a.p, 'Faire une copie');
  await a.p.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
  await a.p.getByLabel('La même phrase').fill(phrase);
  const attente = a.p.waitForEvent('download');
  await a.p.getByRole('button', { name: 'Créer la copie' }).click();
  const copie = readFileSync(await (await attente).path()), b = await demarrer('b');
  await entrer(b.p);
  await b.p.goto('./#/reglages');
  await deplier(b.p, 'Reprendre une copie');
  await b.p.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: copie });
  await b.p.getByLabel('Phrase secrète de la copie').fill(phrase);
  await b.p.getByRole('button', { name: 'Reprendre cette copie' }).click();
  await expect(b.p.getByText(/Copie reprise/)).toBeVisible();
  expect(await etagere(b.p)).toEqual(await etagere(a.p));
  console.log(`Copie de ${(copie.length / 1e6).toFixed(1)} Mo reprise à l'identique`);

  // Les trois tailles, sur l'appareil restauré.
  for (const [nom, width, height] of [['telephone', 390, 844], ['tablette', 1180, 820], ['ordinateur', 1536, 864]] as const) {
    await b.p.setViewportSize({ width, height });
    await b.p.goto('./#/religion/bibliotheque');
    await expect(b.p.getByRole('article').getByRole('img')).toBeVisible();
    await b.p.waitForTimeout(400);
    await photo(b.p, `biblio-page-${nom}`);
    await b.p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await photo(b.p, `biblio-bas-${nom}`);
    await b.p.getByRole('button', { name: 'Voir les détails' }).click();
    await photo(b.p, `biblio-details-${nom}`);
    await b.p.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await b.p.getByRole('link', { name: 'Reprendre la lecture' }).click();
    await expect(b.p.locator(`[data-page="${milieu}"] canvas`)).toBeVisible();
    await b.p.waitForTimeout(900);
    await photo(b.p, `biblio-lecteur-${nom}`);
    await b.p.getByRole('button', { name: /^Rechercher/ }).click();
    await photo(b.p, `biblio-recherche-${nom}`);
    await b.p.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
    await b.p.getByRole('button', { name: 'Plein écran' }).click();
    await b.p.waitForTimeout(600);
    await photo(b.p, `biblio-plein-${nom}`);
    await b.p.getByRole('button', { name: 'Quitter le plein écran' }).click();
    expect(await b.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), nom).toBe(true);
  }
  expect(sorties).toEqual([]);
  await a.c.close();
  await b.c.close();
});
