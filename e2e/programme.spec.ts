import { expect, test, type Page } from '@playwright/test';
import { aller } from './navigation.ts';
import { commencer, photo } from './sans-compte.ts';

const boite = (page: Page) => page.getByRole('dialog');
const enregistrer = (page: Page) => boite(page).getByRole('button', { name: 'Enregistrer', exact: true }).click();
const programme = (page: Page) => page.getByRole('region', { name: 'Programme du jour' });
const ligne = (page: Page, nom: string) => programme(page).getByRole('listitem').filter({ hasText: nom });

async function prevoir(page: Page, titre: string, type: string, repetition: string, quantite?: [string, string], sport?: string) {
  await aller(page, 'Planning');
  await page.getByRole('button', { name: /^Ajouter/ }).click();
  await boite(page).getByLabel('Titre').fill(titre);
  await boite(page).getByLabel(/^Type/).selectOption({ label: type });
  await boite(page).getByLabel(/^Répétition/).selectOption({ label: repetition });
  if (quantite) { await boite(page).getByLabel('Quantité prévue').fill(quantite[0]); await boite(page).getByLabel(/^Unité/).selectOption(quantite[1]); }
  if (sport) await boite(page).getByLabel(/^Sport concerné/).selectOption({ label: sport });
  await enregistrer(page);
  await expect(boite(page)).toHaveCount(0);
}

test('programme du jour : du planning à la réalisation', async ({ browser }) => {
  const { page, problemes } = await commencer(browser);
  await expect(programme(page)).toContainText("Rien de prévu aujourd'hui.");
  await programme(page).getByRole('link', { name: 'Prévoir une activité' }).click();
  await expect(boite(page).getByLabel('Titre')).toBeVisible();
  await page.getByRole('button', { name: 'Fermer' }).click();

  await prevoir(page, 'Vélo', 'Sport prévu', 'Chaque semaine', ['25', 'km'], 'Vélo de route');
  await prevoir(page, 'Ma lecture', 'Lecture du Coran', 'Chaque jour', ['10', 'versets']);
  await prevoir(page, 'Pompes', 'Sport prévu', 'Une seule fois', ['40', 'répétitions']);
  await prevoir(page, 'Jumu’ah', 'Prière à la mosquée', 'Chaque semaine');
  await aller(page, 'Accueil');
  await expect(programme(page).getByRole('listitem')).toHaveCount(4);
  await expect(ligne(page, 'Vélo')).toContainText('25 km');
  await expect(ligne(page, 'Vélo')).toContainText('À faire');

  await test.step('une sortie notée dans Sport avance la séance, une seule fois', async () => {
    await ligne(page, 'Vélo').getByRole('link').click();
    for (const km of ['12,5', '13']) {
      await page.getByRole('button', { name: 'Ajouter une activité' }).click();
      await page.getByRole('combobox', { name: 'Sport' }).selectOption('veloRoute');
      await page.getByLabel('Distance (km)').fill(km);
      await enregistrer(page);
      await expect(boite(page)).toHaveCount(0);
      await aller(page, 'Accueil');
      await expect(ligne(page, 'Vélo')).toContainText(km === '13' ? '25,5 sur 25 km' : '12,5 sur 25 km');
      await expect(ligne(page, 'Vélo')).toContainText(km === '13' ? 'Réalisé' : 'En cours');
      await aller(page, 'Sport');
    }
    await aller(page, 'Accueil');
    await expect(ligne(page, 'Pompes')).toContainText('À faire');
  });

  await test.step('une lecture notée dans Coran', async () => {
    await ligne(page, 'Ma lecture').getByRole('link').click();
    await expect(page.getByRole('img', { name: /^Page 1 du Mushaf/ })).toBeVisible();
    await page.getByRole('link', { name: 'Quitter le lecteur' }).click();
    await page.getByRole('combobox', { name: 'Sourate' }).selectOption('18');
    await page.getByLabel('Dernier verset lu').fill('20');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('region', { name: 'Où vous en êtes' })).toContainText('verset 20');
    await aller(page, 'Accueil');
    // Premier repère : le nombre de versets lus n'est pas inventé.
    await expect(ligne(page, 'Ma lecture')).toContainText('En cours');
    await expect(ligne(page, 'Ma lecture')).not.toContainText('sur 10');
  });

  await test.step('à la main, puis après réouverture', async () => {
    await ligne(page, 'Pompes').getByRole('button').click();
    await boite(page).getByLabel('Déjà fait').fill('15');
    await enregistrer(page);
    await expect(ligne(page, 'Pompes')).toContainText('15 sur 40 répétitions');
    await ligne(page, 'Jumu’ah').getByRole('button').click();
    await expect(ligne(page, 'Jumu’ah')).toContainText('Réalisé');
    await page.reload();
    await expect(ligne(page, 'Jumu’ah')).toContainText('Réalisé');
    await photo(page, 'p1-programme');
    await ligne(page, 'Jumu’ah').getByRole('button').click();
    await expect(ligne(page, 'Jumu’ah')).toContainText('À faire');
    await ligne(page, 'Pompes').getByRole('button').click();
    await boite(page).getByRole('button', { name: 'Tout est fait' }).click();
    await expect(ligne(page, 'Pompes')).toContainText('40 sur 40 répétitions');
  });

  await test.step('navigation basse', async () => {
    const barre = page.getByRole('navigation');
    await expect(barre.getByRole('link')).toHaveText(['Accueil', 'Planning', 'Bilans', 'Coran', 'Réglages']);
    for (const nom of ['Planning', 'Bilans', 'Coran', 'Réglages', 'Accueil']) {
      await barre.getByRole('link', { name: nom }).click();
      await expect(barre.getByRole('link', { name: nom })).toHaveAttribute('aria-current', 'page');
    }
  });
  expect(problemes).toEqual([]);
});

test('accueil : les accès rapides ouvrent chacun leur rubrique', async ({ browser }) => {
  const { page, problemes } = await commencer(browser);
  const acces = page.getByRole('region', { name: 'Accès rapides' });
  for (const [nom, adresse] of [['Religion', 'religion'], ['Sport', 'sport'], ['Finances', 'finances'], ['Salat', 'salat']] as const) {
    await acces.getByRole('link', { name: nom, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#/${adresse}$`));
    await expect(acces).toHaveCount(0);
    await page.goBack();
    await expect(acces.getByRole('link')).toHaveCount(4);
  }
  expect(problemes).toEqual([]);
});
