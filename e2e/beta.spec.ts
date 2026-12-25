import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { aller } from './navigation.ts';
import { commencer, photo } from './sans-compte.ts';

const enregistrer = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Enregistrer', exact: true }).click();
const boite = (page: Page) => page.getByRole('dialog');
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const jour = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv', { timeZone: 'Europe/Paris' }); };

test('famille, projets, calendrier et recherche', async ({ browser }) => {
  const { page, problemes } = await commencer(browser);

  await test.step('famille', async () => {
    await aller(page, 'Famille');
    await region(page, 'Proches').getByRole('button', { name: 'Ajouter' }).click();
    await boite(page).getByLabel('Nom').fill('Sacha');
    await boite(page).getByLabel('Me le rappeler').fill('7');
    await boite(page).getByLabel('Date de naissance').fill(`1990${jour(3).slice(4)}`);
    await enregistrer(page);
    const sacha = region(page, 'Proches').getByRole('listitem', { name: 'Sacha' });
    await sacha.getByRole('link').click();
    const noter = async (n: number) => { await page.getByRole('button', { name: 'Noter un contact' }).click(); await boite(page).getByLabel('Date').fill(jour(n)); await enregistrer(page); await expect(boite(page)).toHaveCount(0); };
    await noter(-10);
    await page.goto('./#/famille');
    await expect(sacha).toContainText('Peut-être prendre des nouvelles');
    await expect(sacha).toContainText('Anniversaire dans 3 jours');
    await photo(page, 'b1-famille');
    await sacha.getByRole('link').click();
    await noter(0);
    await page.goto('./#/famille');
    await expect(sacha).toContainText('Contact à jour');
    await region(page, 'Foyer').getByRole('button', { name: 'Ajouter' }).click();
    await boite(page).getByLabel('À faire').fill('Changer une ampoule');
    await enregistrer(page);
    await page.getByRole('checkbox', { name: 'Changer une ampoule' }).evaluate((b: HTMLElement) => { b.click(); b.click(); b.click(); });
    await region(page, 'Foyer').getByText('Terminées (1)').click();
    await expect(page.getByRole('checkbox', { name: 'Changer une ampoule' })).toBeChecked();
  });

  await test.step('projet et étapes', async () => {
    await aller(page, 'Projets');
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await boite(page).getByLabel('Nom du projet').fill('Potager');
    await enregistrer(page);
    const potager = page.getByRole('article', { name: 'Potager' });
    await potager.getByRole('link', { name: 'Potager', exact: true }).click();
    for (const [titre, n] of [['Semer', 2], ['Arroser', 5]] as const) {
      await page.getByLabel('Nouvelle étape').fill(titre);
      await page.getByLabel('Échéance, facultative').fill(jour(n));
      await page.getByRole('button', { name: "Ajouter l'étape" }).click();
      await expect(page.getByLabel('Nouvelle étape')).toHaveValue('');
    }
    await page.getByRole('link', { name: 'Revenir aux projets' }).click();
    await potager.getByRole('checkbox', { name: 'Semer' }).click();
    await expect(potager).toContainText('1 sur 2 étapes');
    await expect(potager.getByRole('checkbox', { name: 'Arroser' })).toBeVisible();
    await photo(page, 'b2-projets');
  });

  await test.step('calendrier et agenda du téléphone', async () => {
    await aller(page, 'Famille');
    await page.getByRole('button', { name: 'Prévoir un moment' }).click();
    await boite(page).getByLabel('Nom du moment').fill('Pique-nique');
    await boite(page).getByRole('textbox', { name: 'Heure', exact: true }).fill('12:30');
    await boite(page).getByLabel('Me prévenir').selectOption({ label: 'Une heure avant' });
    await enregistrer(page);
    await expect(boite(page)).toHaveCount(0);
    await aller(page, 'Planning');
    const choisi = region(page, 'Jour choisi');
    await expect(choisi).toContainText('Famille · Moment en famille');
    await expect(choisi).toContainText('12 h 30');
    await expect(region(page, 'À venir')).toContainText('Anniversaire de Sacha');
    await expect(region(page, 'À venir')).toContainText('Arroser');
    await expect(region(page, 'À venir')).not.toContainText('Semer');
    await photo(page, 'b4-calendrier');
    await choisi.getByRole('button', { name: 'Pique-nique' }).click();
    const attente = page.waitForEvent('download');
    await page.getByRole('button', { name: "Ajouter à l'agenda du téléphone" }).click();
    const ics = readFileSync(await (await attente).path(), 'utf8');
    expect(ics).toContain('SUMMARY:Pique-nique');
    expect(ics).toContain('TRIGGER:-PT60M');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Mois suivant' }).click();
    await page.getByRole('button', { name: 'Mois précédent' }).click();
    await expect(choisi).toContainText('Pique-nique');
  });

  await test.step('recherche et corbeille', async () => {
    await region(page, 'Jour choisi').getByRole('button', { name: 'Pique-nique' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
    await expect(page.getByText('Moment supprimé')).toBeVisible();
    await aller(page, 'Recherche');
    await page.getByLabel('Rechercher partout').fill('potager');
    await expect(page.getByRole('list', { name: 'Résultats' }).getByRole('listitem')).toHaveCount(3);
    await photo(page, 'b5-recherche');
    await page.getByLabel('Rechercher partout').fill('');
    await page.getByRole('link', { name: 'Retrouver un élément supprimé' }).click();
    await page.getByRole('button', { name: 'Restaurer Pique-nique' }).click();
    await expect(page.getByText('La corbeille est vide.')).toBeVisible();
  });
  expect(problemes).toEqual([]);
});

test('religion, poids et bilans', async ({ browser }) => {
  const { page, problemes, contexte } = await commencer(browser);
  const partie = (nom: string) => page.getByRole('group', { name: 'Parties de Religion' }).getByRole('link', { name: nom }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await contexte.setOffline(true);

  await test.step('coran', async () => {
    await aller(page, 'Religion');
    await page.getByRole('combobox', { name: 'Sourate' }).selectOption('2');
    await page.getByLabel('Dernier verset lu').fill('287');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('alert')).toContainText('286 versets');
    await page.getByLabel('Dernier verset lu').fill('255');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(region(page, 'Où vous en êtes')).toContainText('Al Baqarah, verset 255');
    await expect(region(page, 'Où vous en êtes')).toContainText(/Verset 262 sur 6.236/);
    await photo(page, 'b8-coran');
    await partie('Mémorisation');
    await page.getByLabel('Rechercher une sourate').fill('fatiha');
    await page.getByRole('link', { name: '1. Al Fâtiha, non commencée' }).click();
    await expect(page.getByRole('alert')).toContainText("dès que vous aurez du réseau");
    await page.getByRole('button', { name: 'Options de la sourate' }).click();
    await page.getByRole('button', { name: 'Modifier le statut de la sourate' }).click();
    await boite(page).getByLabel('Où en êtes-vous ?').selectOption({ label: 'Mémorisée' });
    await enregistrer(page);
    await page.getByRole('link', { name: 'Retour à la vue générale de Mémorisation' }).click();
    const bilan = region(page, "Vue d'ensemble");
    await expect(bilan).toContainText(/1 \/ 114 sourates mémorisées.*7 versets maîtrisés/);
    await bilan.getByRole('button', { name: 'À réviser 1' }).click();
    await region(page, 'À réviser').getByRole('button', { name: "Revue aujourd'hui, Al Fâtiha" }).click();
    await expect(region(page, 'À réviser')).toContainText("Rien à réviser aujourd'hui.");
  });

  await test.step('jeûnes', async () => {
    await partie('Jeûnes');
    await page.getByRole('button', { name: 'Enregistrer un jeûne' }).click();
    await enregistrer(page);
    await expect(page.getByText('Jeûne volontaire enregistré')).toBeVisible();
    await photo(page, 'b10-jeunes');
  });

  await test.step('cartes et quiz', async () => {
    await partie('Révisions');
    await page.getByRole('button', { name: 'Commencer le quiz' }).click();
    await photo(page, 'b11-quiz');
    for (let i = 1; i <= 10; i++) {
      await expect(page.getByText(`Question ${i} sur 10`)).toBeVisible();
      await boite(page).locator('button[aria-pressed]').first().click();
      await page.getByRole('button', { name: 'Continuer' }).click();
    }
    await expect(page.getByRole('dialog')).toContainText('sur 10');
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).last().click();
    await region(page, 'Vos cartes').getByRole('button', { name: 'Ajouter' }).click();
    await boite(page).getByLabel('Question').fill('Ma question');
    await boite(page).getByLabel('Réponse').fill('Ma réponse');
    await boite(page).getByLabel('Source').fill('Mon cours');
    await enregistrer(page);
    await page.getByRole('button', { name: 'Réviser' }).click();
    await page.getByRole('button', { name: 'Voir la réponse' }).click();
    await page.getByRole('button', { name: 'Je savais' }).click();
    await expect(page.getByText("C'est terminé pour aujourd'hui.")).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).last().click();
    await expect(page.getByText("Rien à revoir aujourd'hui.")).toBeVisible();
  });

  await test.step('dons et zakat', async () => {
    await aller(page, 'Finances');
    await page.getByRole('link', { name: 'Plus', exact: true }).click();
    await page.getByRole('main').getByRole('link', { name: /Dons et zakat/ }).click();
    await page.getByRole('button', { name: 'Ajouter un don' }).click();
    await boite(page).getByLabel('Montant en euros').fill('20');
    await enregistrer(page);
    await expect(page.getByRole('list', { name: 'Historique des dons' })).toContainText('20,00 €');
    await page.getByLabel('Prix actuel du gramme').fill('100');
    await page.getByLabel('Total des biens concernés').fill('10 000');
    await page.getByRole('button', { name: 'Calculer' }).click();
    await expect(page.getByRole('status')).toContainText('250,00 €');
    await photo(page, 'b12-dons');
  });

  await test.step('poids et bilans', async () => {
    await aller(page, 'Sport');
    await region(page, 'Rubriques de Sport').getByRole('link', { name: 'Mon poids' }).click();
    for (const [n, poids] of [[-20, '71,2'], [-9, '70,6'], [0, '70,1']] as const) {
      await page.getByRole('button', { name: 'Ajouter une pesée' }).click();
      await boite(page).getByLabel('Date').fill(jour(n));
      await boite(page).getByLabel('Poids en kg').fill(poids);
      await enregistrer(page);
    }
    await expect(region(page, 'Mon poids')).toContainText('70,1 kg');
    await expect(page.getByRole('list', { name: 'Poids notés' }).getByRole('listitem')).toHaveCount(3);
    await photo(page, 'b14-poids');
    await aller(page, 'Bilans');
    await expect(region(page, 'Sport et poids')).toContainText('70,1 kg');
    await page.getByRole('button', { name: 'Année' }).click();
    await page.getByLabel('Vos mots sur cette période').fill('Une belle année');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('Enregistré.')).toBeVisible();
    await page.getByRole('button', { name: 'Mois', exact: true }).click();
    await expect(page.getByLabel('Vos mots sur cette période')).toHaveValue('');
    await photo(page, 'b15-bilans');
    await page.getByRole('button', { name: 'Année' }).click();
    await expect(page.getByLabel('Vos mots sur cette période')).toHaveValue('Une belle année');
  });

  await test.step('aucun débordement, de 360 à 1440 pixels', async () => {
    const pages = ['', 'plus', 'salat', 'sport', 'finances', 'calendrier', 'religion', 'religion/memorisation', 'religion/memorisation/104', 'religion/jeunes', 'religion/cours', 'religion/revisions', 'finances/dons', 'famille', 'projets', 'bilans', 'recherche', 'reglages'];
    for (const width of [360, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const p of pages) {
        await page.evaluate((h) => { location.hash = `#/${h}`; }, p);
        await page.getByRole('main').waitFor();
        await page.waitForTimeout(60);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${p} ${width}`).toBe(true);
        if (width === 1440 && ['', 'bilans', 'religion/cours', 'calendrier'].includes(p)) await photo(page, `b16-${p.replace('/', '-') || 'accueil'}-ordi`);
      }
    }
  });
  // Le parcours est hors ligne : le texte des versets, jamais ouvert auparavant, ne peut pas être chargé, et la page le dit.
  expect(problemes.filter((p) => p !== 'Failed to load resource: net::ERR_INTERNET_DISCONNECTED')).toEqual([]);
});
