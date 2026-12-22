import { expect, test } from '@playwright/test';
import { commencer, photo } from './sans-compte.ts';
import { aller } from './navigation.ts';

test('finances : du solde au disponible', async ({ browser }) => {
  const { page, problemes } = await commencer(browser);
  const dispo = page.getByRole('region', { name: 'Disponible' });
  const enregistrer = () => page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await aller(page, 'Finances');
  await expect(dispo).toContainText('Non renseigné');

  await page.getByRole('button', { name: 'Indiquer mon solde' }).click();
  await page.getByLabel('Solde affiché').fill('1 000,50');
  await enregistrer();
  await expect(dispo).toContainText('1 000,50 €');

  await page.getByRole('region', { name: 'Enveloppes' }).getByRole('button', { name: 'Ajouter' }).click();
  await page.getByLabel('Nom').fill('Courses');
  await page.getByLabel('Budget par mois').fill('200');
  await enregistrer();
  await expect(dispo).toContainText('800,50 €');

  const echeances = page.getByRole('region', { name: 'Échéances' });
  await echeances.getByRole('button', { name: 'Ajouter' }).click();
  await page.getByLabel('Nom').fill('Loyer');
  await page.getByLabel('Montant en euros').fill('500');
  await enregistrer();
  await expect(dispo).toContainText('300,50 €');
  await echeances.getByRole('button', { name: 'Ajouter' }).click();
  await page.getByLabel('Nom').fill('Électricité');
  await page.getByLabel('Type').selectOption('facture');
  await enregistrer();
  await expect(dispo).toContainText('300,50 €');
  await expect(dispo).toContainText('une échéance au montant inconnu');

  // Payer ne change pas le disponible : la somme passe de prévue à dépensée, une seule fois même après deux appuis.
  await echeances.getByRole('listitem', { name: 'Loyer' }).getByRole('button', { name: 'Noter payée' }).evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(echeances.getByRole('listitem', { name: 'Loyer' })).toContainText('Payée');
  await expect(dispo).toContainText('300,50 €');
  await expect(page.getByRole('region', { name: 'Historique' }).getByRole('listitem')).toHaveCount(1);

  await echeances.getByRole('listitem', { name: 'Électricité' }).getByRole('button', { name: 'Noter payée' }).click();
  await page.getByLabel('Montant en euros').fill('45,20');
  await enregistrer();
  await expect(dispo).toContainText('255,30 €');

  // Supprimer un règlement puis le noter de nouveau.
  await page.getByRole('region', { name: 'Historique' }).getByRole('button').filter({ hasText: 'Loyer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await echeances.getByRole('listitem', { name: 'Loyer' }).getByRole('button', { name: 'Noter payée' }).click();
  await expect(echeances.getByRole('listitem', { name: 'Loyer' })).toContainText('Payée');

  await aller(page, 'Noter vite');
  await page.getByRole('link', { name: 'Noter plutôt une dépense' }).click();
  await page.getByLabel('Montant en euros').fill('12,345');
  await enregistrer();
  await expect(page.getByRole('alert')).toContainText('trop de décimales');
  await page.getByLabel('Montant en euros').fill('30');
  await page.getByRole('combobox', { name: 'Enveloppe' }).selectOption({ label: 'Courses' });
  await enregistrer();
  await expect(page.getByText('Reste 170,00 € sur 200,00 €')).toBeVisible();
  await expect(dispo).toContainText('255,30 €');

  await page.getByRole('region', { name: 'Épargne et dettes' }).getByRole('button', { name: 'Ajouter' }).click();
  await page.getByLabel('Nom').fill('Voyage');
  await page.getByLabel('Objectif en euros').fill('1000');
  await enregistrer();
  await page.getByRole('button', { name: 'Mettre de côté ou retirer' }).click();
  await page.getByLabel('Montant en euros').fill('55,30');
  await enregistrer();
  await expect(dispo).toContainText('200,00 €');
  await expect(page.getByRole('article', { name: 'Voyage' })).toContainText('55,30 €');
  await photo(page, 'finances');
  await aller(page, "Vue d'ensemble");
  await expect(page.getByRole('main').getByRole('region', { name: 'Finances' })).toContainText('200,00 €');
  expect(problemes).toEqual([]);
});
