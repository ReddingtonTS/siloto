import { expect, test, type Page } from '@playwright/test';
import { commencer, photo } from './sans-compte.ts';

/** Un don tel que la première version l'enregistrait : une dépense. */
const ancien = (page: Page) => page.evaluate(() => new Promise<void>((fini, rate) => {
  const o = indexedDB.open('siloto');
  o.onerror = () => rate(o.error);
  o.onsuccess = () => {
    const t = o.result.transaction('fiches', 'readwrite'), le = '2026-08-10T10:00:00.000Z';
    t.objectStore('fiches').put({ id: '00000000-0000-4000-8000-000000000001', type: 'mouvement', champs: { sens: 'depense', montantCentimes: 2_000, jour: '2026-08-10', libelle: 'Ancien don', don: 'sadaqa', creeLe: le }, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: le });
    t.oncomplete = () => { o.result.close(); fini(); };
  };
}));

test('carnet de dons, rappel discret et calculs de zakat', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  await expect(page.getByRole('main')).toBeVisible();
  await ancien(page);
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00+01:00'));
  await page.goto('./#/religion/dons');
  await page.reload();
  const dons = page.getByRole('region', { name: 'Dons', exact: true }), historique = page.getByRole('region', { name: 'Historique des dons' }), rappel = page.getByRole('region', { name: 'Rappel' }), dernier = page.locator('.dernier-don');
  const boite = page.getByRole('dialog'), enregistrer = async () => { await boite.getByRole('button', { name: 'Enregistrer' }).click(); await expect(boite).toBeHidden(); };

  // L'ancien don est là, et il date de plus de trois mois.
  await expect(historique).toContainText('Ancien don');
  await expect(dernier).toContainText('10 août 2026');
  await expect(rappel.getByRole('status')).toContainText('si vous le souhaitez');
  await expect(rappel.getByLabel('Me le rappeler')).toHaveValue('3');
  await photo(page, 'd1-rappel');
  await page.goto('./#/');
  await page.getByRole('button', { name: /^Notifications/ }).click();
  await boite.getByRole('link', { name: /Dernier don noté/ }).click();

  // Réglable, masquable, et sans effet sur le reste.
  await rappel.getByLabel('Me le rappeler').selectOption('6');
  await expect(rappel.getByRole('status')).toHaveCount(0);
  await expect(rappel).toContainText('10 février 2027');
  await rappel.getByLabel('Me le rappeler').selectOption('3');
  await rappel.getByRole('button', { name: 'Masquer ce rappel' }).click();
  await expect(rappel.getByRole('status')).toHaveCount(0);
  await expect(rappel).toContainText('22 mars 2027');

  // Tout est facultatif : un don entièrement vide, puis un don complet.
  await dons.getByRole('button', { name: 'Ajouter un don' }).click();
  await boite.getByLabel('Date').fill('');
  await enregistrer();
  await expect(historique).toContainText('Date non renseignée, montant non renseigné');
  await expect(dernier).toContainText('10 août 2026');
  await dons.getByRole('button', { name: 'Ajouter un don' }).click();
  await boite.getByLabel('Montant en euros').fill('12,50');
  await boite.getByLabel('Bénéficiaire').fill('Une association');
  await boite.getByLabel('Commentaire').fill('Collecte du quartier');
  await photo(page, 'd2-saisie');
  await enregistrer();
  await expect(historique.getByRole('listitem').first()).toContainText('12,50 €');
  await expect(historique.getByRole('listitem').first()).toContainText('Collecte du quartier');
  await expect(dernier).toContainText('22 décembre 2026');

  // Modifier, supprimer, annuler.
  await historique.getByRole('button', { name: /Une association/ }).click();
  await boite.getByLabel('Date').fill('2026-12-01');
  await enregistrer();
  await expect(dernier).toContainText('1 décembre 2026');
  await historique.getByRole('button', { name: /Une association/ }).click();
  await boite.getByRole('button', { name: 'Supprimer' }).click();
  await expect(dernier).toContainText('10 août 2026');
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(dernier).toContainText('1 décembre 2026');

  // Zakat : deux calculs gardés avec leur date, le même n'est pas doublé.
  const zakat = page.getByRole('region', { name: 'Calcul de la zakat' }), calculs = page.getByRole('region', { name: 'Derniers calculs' });
  await zakat.getByLabel('Prix actuel du gramme').fill('100,5');
  await zakat.getByLabel('Total des biens concernés').fill('10 000');
  await zakat.getByRole('button', { name: 'Calculer' }).click();
  await expect(zakat.getByRole('status')).toContainText('250,00 €');
  await zakat.getByRole('button', { name: 'Calculer' }).click();
  await expect(calculs.getByRole('listitem')).toHaveCount(1);
  await zakat.getByLabel('Total des biens concernés').fill('5 000');
  await zakat.getByRole('button', { name: 'Calculer' }).click();
  await expect(calculs.getByRole('listitem')).toHaveCount(2);
  await page.reload();
  await expect(calculs.getByRole('listitem').first()).toContainText('22 décembre 2026 : Sous le seuil');
  await calculs.getByRole('button', { name: /Sous le seuil/ }).click();
  await expect(calculs.getByRole('listitem')).toHaveCount(1);
  await expect(historique.getByRole('listitem')).toHaveCount(3);

  for (const [nom, width, height] of [['telephone', 360, 800], ['tablette-portrait', 800, 1280], ['tablette', 1280, 800], ['ordinateur', 1536, 864]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), nom).toBe(true);
    if (process.env.PHOTOS) await page.screenshot({ path: `${process.env.PHOTOS}/d3-${nom}.png`, fullPage: true, animations: 'disabled' });
  }

  // Un nouveau don n'est pas une dépense ; l'ancien en reste une.
  await page.goto('./#/bilans');
  await page.getByRole('button', { name: 'Année' }).click();
  await expect(page.getByRole('main')).toContainText('2 dons, 1 déjà dans les dépenses');
  await expect(page.getByRole('region', { name: 'Argent' })).toContainText('20,00 €');
  expect(problemes).toEqual([]);
  await contexte.close();
});
