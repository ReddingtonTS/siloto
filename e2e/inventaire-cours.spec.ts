import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { imprimerLivre, inventaireInvente, lire, poserLivre } from './livre-invente.ts';
import { commencer } from './sans-compte.ts';

test('mes cours : inventaire contrôlé, notion, page source et retour, vocabulaire, réponse du professeur, révision, hors ligne', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser), pdf = await imprimerLivre(browser), sha = createHash('sha256').update(pdf).digest('hex');
  const json = (x: unknown) => ({ name: 'inventaire.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(x)) }), fichier = page.getByLabel("Fichier de l'inventaire");
  await poserLivre(page, pdf);
  await page.goto('./#/religion/cours');
  await page.reload();

  // Un autre livre, ou un seul passage changé : tout est refusé, et l'ancien classement reste.
  await fichier.setInputFiles(json(inventaireInvente('0'.repeat(64))));
  await expect(page.getByRole('alert')).toContainText('écrit pour un autre livre');
  const faux = inventaireInvente(sha);
  faux.elements[1]!.passages[0]!.texte += ' ajout';
  await fichier.setInputFiles(json(faux));
  await expect(page.getByRole('alert')).toContainText('1 élément cite un passage introuvable');
  await expect(page.getByRole('button', { name: 'Définitions' })).toBeVisible();
  await fichier.setInputFiles(json(inventaireInvente(sha)));

  // Matière, thème, notion.
  await page.getByRole('link', { name: /^Fiqh/ }).click();
  await expect(page.getByRole('region', { name: 'Mes fiches de cours' })).toHaveCount(0);
  await page.getByText('Pureté', { exact: true }).click();
  await page.getByRole('link', { name: 'Wudu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Wudu', level: 3 })).toBeVisible();
  await expect(page.locator('.elements-livre q').first()).toHaveText('Explication inventée de ce terme.');
  await expect(page.getByRole('region', { name: 'Point inventé' })).toContainText('Laquelle retenir ?');

  // Du passage à sa page, puis retour à la même notion. Le thème est resté déplié.
  await page.locator('.elements-livre').getByRole('link', { name: 'Séance 2, page 2' }).first().click();
  await expect(page.getByLabel('Aller à la page')).toHaveValue('2');
  await page.getByRole('button', { name: /^À vérifier : Point inventé/ }).first().click();
  await expect(page.getByRole('dialog')).toContainText('Écart inventé.');
  await page.getByRole('dialog').getByRole('link', { name: 'Séance 1, page 1' }).click();
  await expect(page.getByLabel('Aller à la page')).toHaveValue('1');
  await page.getByRole('button', { name: 'Vocabulaire' }).click();
  await expect(page.getByRole('dialog')).toContainText('Aussi écrit : Woudou');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Retour à Mes cours' }).click();
  await expect(page.getByRole('heading', { name: 'Wudu', level: 3 })).toBeVisible();
  await page.goto('./#/religion/cours/voir/essai/themes/0');
  await expect(page.getByRole('link', { name: 'Étapes du wudu' })).toBeVisible();

  // La recherche reste là et connaît les autres orthographes.
  const recherche = page.getByLabel('Chercher dans vos cours');
  await recherche.fill('woudou');
  await expect(page.getByRole('status')).toHaveText('1 notion, 1 terme');
  await page.getByRole('link', { name: 'Wudu', exact: true }).click();
  await expect(recherche).toHaveValue('');

  // La réponse du professeur se note, se modifie et s'efface. Elle se retrouve depuis la notion.
  const parcourir = page.getByRole('navigation', { name: 'Parcourir le livre' });
  await parcourir.getByRole('link', { name: /À vérifier/ }).click();
  await page.getByText('Contradiction (1)').click();
  const point = page.getByRole('region', { name: 'Point inventé' });
  await point.getByRole('button', { name: /Noter la réponse/ }).click();
  await point.getByLabel('Réponse du professeur').fill('Réponse inventée');
  await point.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(point).toContainText('Réponse inventée');
  await page.getByRole('button', { name: 'Sans réponse (1)' }).click();
  await expect(point).toHaveCount(0);

  // Séance : tout ce qu'elle contient, et la suivante.
  await parcourir.getByRole('link', { name: 'Séances' }).click();
  await page.getByRole('link', { name: /Séance 1 :/ }).click();
  await expect(page.getByRole('heading', { name: 'Séance 1. La prière' })).toBeVisible();
  await page.getByRole('link', { name: 'Séance 2', exact: true }).click();
  await expect(page.getByRole('link', { name: /Les étapes/ })).toBeVisible();

  // Réviser une notion ouvre une session avec ses seules questions.
  await page.locator('.puces-livre').getByRole('link', { name: 'Wudu', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Point inventé' })).toContainText('Réponse inventée');
  await page.getByRole('button', { name: 'Réviser cette notion (1 question)' }).click();
  await expect(page).toHaveURL(/revisions\/session\//);
  expect((await lire(page, 'fiches') as { type: string; champs: { mode?: string; cible?: string; questions?: string[] } }[]).filter((x) => x.type === 'sessionRevision').map((x) => [x.champs.mode, x.champs.cible, x.champs.questions!.length])).toEqual([['theme', 'Wudu', 1]]);

  // Tout reste lisible hors ligne, sans débordement, sur chaque taille d'écran.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.goto('./#/religion/cours/voir/essai/verifier');
  await page.reload();
  await contexte.setOffline(true);
  await page.reload();
  for (const [width, height] of [[360, 740], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    for (const vue of ['themes', 'themes/0', 'notion/wudu', 'seances', 'seance/2', 'vocabulaire', 'verifier']) {
      await page.goto(`./#/religion/cours/voir/essai/${vue}`);
      await expect(parcourir).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} ${vue}`).toBe(true);
    }
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
