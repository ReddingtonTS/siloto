import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { imprimerLivre, lire, poserLivre } from './livre-invente.ts';
import { commencer } from './sans-compte.ts';

test('livre de cours : refus, lecture, sommaire, thèmes, recherche, reprise, original et hors ligne', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  const pdf = await imprimerLivre(browser), sha = createHash('sha256').update(pdf).digest('hex');

  // Un PDF inconnu est refusé, et rien n'est enregistré.
  await page.goto('./#/religion/cours');
  await page.getByLabel('Votre PDF').setInputFiles({ name: 'autre.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(page.getByRole('alert')).toContainText("n'est pas identique au livre attendu");
  expect(await lire(page, 'ouvrages')).toEqual([]);

  // Le livre inventé, posé sans index, comme après une copie reprise.
  await poserLivre(page, pdf);
  await page.reload();
  const livre = page.getByRole('region', { name: 'Livre de cours' });
  await expect(livre.getByRole('button', { name: /Contenu de la séance/ })).toHaveCount(3);
  await expect(livre).toContainText("Identique à l'original");

  // L'original se retrouve à l'octet près.
  const attente = page.waitForEvent('download');
  await livre.getByRole('button', { name: "PDF d'origine" }).click();
  expect(createHash('sha256').update(readFileSync(await (await attente).path())).digest('hex')).toBe(sha);

  // Du sous-chapitre à sa page.
  await livre.getByRole('button', { name: 'Contenu de la séance 2' }).click();
  await livre.getByRole('link', { name: /Les étapes/ }).click();
  const numero = page.getByLabel('Aller à la page'), titre = page.getByRole('heading', { level: 1 });
  await expect(numero).toHaveValue('2');
  await expect(titre).toHaveText(/Séance 2\s*Le wudu/);
  await expect(page.locator('[data-page="2"] .texte-livre')).toContainText('Les étapes');

  // Thèmes, recherche et séance suivante, dans le lecteur du téléphone.
  const boite = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Thèmes' }).click();
  await boite.getByText("Piliers de l'Islam", { exact: true }).click();
  await boite.getByRole('link', { name: /Séance 3\. Le jeûne/ }).last().click();
  await expect(boite).toBeHidden();
  await expect(titre).toHaveText(/Séance 3\s*Le jeûne/);
  await page.getByRole('button', { name: 'Recherche' }).click();
  await boite.getByLabel('Chercher dans le livre').fill('horaires');
  await expect(boite.getByRole('status')).toHaveText('1 passage');
  await boite.getByRole('link', { name: /horaires/ }).click();
  await expect(titre).toHaveText(/Séance 1\s*La prière/);
  await page.getByRole('button', { name: 'Séance 2' }).click();
  await expect(titre).toHaveText(/Séance 2\s*Le wudu/);

  // La lecture reprend au même endroit, même hors ligne et après rechargement.
  await page.getByRole('button', { name: 'Page suivante' }).click();
  await expect(numero).toHaveValue('3');
  await expect.poll(async () => (await lire(page, 'fiches') as { type: string; champs: { page: number } }[]).filter((f) => f.type === 'lectureOuvrage').map((f) => f.champs.page)).toEqual([3]);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await contexte.setOffline(true);
  await page.getByRole('link', { name: 'Retour à Mes cours' }).click();
  await expect(livre).toContainText('Dernière lecture : page 3');
  await page.reload();
  await livre.getByRole('link', { name: 'Reprendre la lecture' }).click();
  await expect(numero).toHaveValue('3');
  await contexte.setOffline(false);

  // Tablette et ordinateur : sommaire à côté des pages. Téléphone : pages seules. Agrandir garde la page.
  for (const [width, height, cote] of [[360, 740, false], [820, 1180, true], [1440, 900, true]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('complementary', { name: 'Sommaire du livre' })).toHaveCount(cote ? 1 : 0);
    await page.getByRole('button', { name: 'Agrandir' }).click();
    await page.getByRole('button', { name: 'Réduire' }).click();
    await expect(numero).toHaveValue('3');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(true);
  }
  await numero.fill('1');
  await numero.press('Enter');
  await expect(numero).toHaveValue('1');
  expect(problemes).toEqual([]);
  await contexte.close();
});
