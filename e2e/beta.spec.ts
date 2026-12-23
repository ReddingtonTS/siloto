import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { aller } from './navigation.ts';
import { commencer, photo } from './sans-compte.ts';

const enregistrer = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Enregistrer', exact: true }).click();
const boite = (page: Page) => page.getByRole('dialog');
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const jour = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv', { timeZone: 'Europe/Paris' }); };
/** Un PNG d'un pixel. */
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('famille, projets, objectifs, calendrier, recherche et accueil', async ({ browser }) => {
  const { page, problemes } = await commencer(browser);

  await test.step('famille', async () => {
    await aller(page, 'Famille');
    await region(page, 'Proches').getByRole('button', { name: 'Ajouter' }).click();
    await boite(page).getByLabel('Nom').fill('Sacha');
    await boite(page).getByLabel('Me le rappeler').fill('7');
    await boite(page).getByLabel('Date de naissance').fill(`1990${jour(3).slice(4)}`);
    await enregistrer(page);
    const sacha = page.getByRole('article', { name: 'Sacha' });
    await sacha.getByRole('button', { name: 'Noter un échange' }).click();
    await boite(page).getByLabel('Date').fill(jour(-10));
    await enregistrer(page);
    await expect(sacha).toContainText('prendre des nouvelles');
    await photo(page, 'b1-famille');
    await sacha.getByRole('button', { name: 'Noter un échange' }).click();
    await enregistrer(page);
    await expect(sacha).not.toContainText('prendre des nouvelles');
    await region(page, 'Foyer').getByRole('button', { name: 'Ajouter' }).click();
    await boite(page).getByLabel('À faire').fill('Changer une ampoule');
    await enregistrer(page);
    await page.getByRole('checkbox', { name: 'Changer une ampoule' }).evaluate((b: HTMLElement) => { b.click(); b.click(); b.click(); });
    await expect(page.getByRole('checkbox', { name: 'Changer une ampoule' })).toBeChecked();
  });

  await test.step('une idée devient un projet', async () => {
    await aller(page, 'Noter vite');
    await page.getByLabel('Votre idée').fill('Potager');
    await page.getByRole('button', { name: "Enregistrer l'idée" }).click();
    await page.getByRole('article').getByRole('button').click();
    await page.getByRole('button', { name: 'En faire un projet' }).click();
    const potager = page.getByRole('article', { name: 'Potager' });
    for (const [titre, n] of [['Semer', 2], ['Arroser', 5]] as const) {
      await potager.getByRole('button', { name: 'Ajouter une étape' }).click();
      await boite(page).getByLabel('Étape').fill(titre);
      await boite(page).getByLabel('Date').fill(jour(n));
      await enregistrer(page);
    }
    await potager.getByRole('checkbox', { name: 'Semer' }).click();
    await expect(potager).toContainText('1 sur 2 étapes');
    await photo(page, 'b2-projets');
  });

  await test.step('objectifs et habitudes', async () => {
    await aller(page, 'Objectifs');
    await region(page, 'Habitudes').getByRole('button', { name: 'Ajouter' }).click();
    await boite(page).getByLabel('Habitude').fill('Marcher dix minutes');
    await enregistrer(page);
    const marche = page.getByRole('article', { name: 'Marcher dix minutes' });
    await marche.getByRole('button', { pressed: false }).last().click();
    await expect(marche).toContainText('1 fois sur 30 jours');
    await region(page, 'Objectifs, En cours').getByRole('button', { name: 'Ajouter' }).click();
    await page.getByRole('textbox', { name: 'Objectif' }).fill('Rouler plus');
    await boite(page).getByLabel('Valeur à atteindre').fill('500');
    await boite(page).getByLabel('Unité').fill('km');
    await enregistrer(page);
    const rouler = page.getByRole('article', { name: 'Rouler plus' });
    await expect(rouler).toContainText('Aucun relevé');
    await rouler.getByRole('button', { name: "Noter où j'en suis" }).click();
    await boite(page).getByLabel('Valeur atteinte').fill('120,5');
    await enregistrer(page);
    await expect(rouler).toContainText('120,5 km sur 500 km');
    await photo(page, 'b3-objectifs');
  });

  await test.step('calendrier et agenda du téléphone', async () => {
    await aller(page, 'Famille');
    await page.getByRole('link', { name: 'Prévoir un moment' }).click();
    await boite(page).getByLabel('Titre').fill('Pique-nique');
    await boite(page).getByRole('textbox', { name: 'Heure' }).fill('12:30');
    await boite(page).getByLabel('Rappel').selectOption({ label: 'Une heure avant' });
    await enregistrer(page);
    const choisi = region(page, 'Jour choisi');
    await expect(choisi).toContainText('12 h 30, Moment en famille');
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
    await expect(page.getByText('Élément supprimé')).toBeVisible();
    await aller(page, 'Recherche');
    await page.getByLabel('Rechercher partout').fill('potager');
    await expect(page.getByRole('list', { name: 'Résultats' }).getByRole('listitem')).toHaveCount(4);
    await photo(page, 'b5-recherche');
    await page.getByLabel('Rechercher partout').fill('');
    await page.getByRole('button', { name: 'Corbeille' }).click();
    await page.getByRole('button', { name: 'Restaurer Pique-nique' }).click();
    await expect(page.getByText('La corbeille est vide.')).toBeVisible();
  });

  await test.step('accueil à sa façon', async () => {
    await aller(page, "Vue d'ensemble");
    await expect(page.getByRole('region', { name: "Aujourd'hui et bientôt" })).toContainText('Pique-nique');
    await expect(page.getByRole('link', { name: 'Potager Prochaine étape : Arroser' })).toBeVisible();
    await photo(page, 'b6-accueil');
    await page.getByRole('button', { name: "Personnaliser cette vue" }).click();
    await page.getByRole('checkbox', { name: 'Finances' }).uncheck();
    for (let i = 0; i < 11; i++) await page.getByRole('button', { name: 'Monter Idées' }).click();
    await photo(page, 'b7-personnaliser');
    await enregistrer(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toHaveText('Vos idées');
    await expect(page.getByRole('main').getByRole('link', { name: 'Finances' })).toHaveCount(0);
  });
  expect(problemes).toEqual([]);
});

test('religion, documents, corps et bilans', async ({ browser }, info) => {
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
    await page.getByRole('article', { name: 'Al Fâtiha' }).getByRole('link').click();
    await expect(page.getByRole('alert')).toContainText("dès que vous aurez du réseau");
    await page.getByRole('button', { name: 'Options de la sourate' }).click();
    await page.getByRole('button', { name: 'Modifier le statut de la sourate' }).click();
    await boite(page).getByLabel('Où en êtes-vous ?').selectOption({ label: 'Mémorisée' });
    await enregistrer(page);
    await page.getByRole('link', { name: 'Retour à la vue générale de Mémorisation' }).click();
    await expect(region(page, "Vue d'ensemble")).toContainText(/1 sourate mémorisée.*7 versets maîtrisés/);
    await region(page, 'À réviser').getByRole('button', { name: "Revue aujourd'hui" }).click();
    await expect(region(page, 'À réviser')).toHaveCount(0);
  });

  await test.step('adhkar et jeûnes', async () => {
    await partie('Adhkar');
    const dhikr = page.getByRole('article', { name: 'Subḥāna Llāh', exact: true });
    await dhikr.getByRole('button', { name: 'Compter' }).evaluate((b: HTMLElement) => { for (let i = 0; i < 35; i++) b.click(); });
    await expect(dhikr).toContainText("1 fois au complet aujourd'hui");
    await expect(dhikr.getByRole('button', { name: 'Compter' })).toContainText('2');
    await region(page, 'Vos invocations').getByRole('button', { name: 'Ajouter' }).click();
    await boite(page).getByLabel('Invocation').fill('La mienne');
    await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
    // Sans source, le formulaire ne part pas.
    await expect(page.getByRole('dialog')).toBeVisible();
    await boite(page).getByLabel('Source').fill('Mon livre, page 12');
    await enregistrer(page);
    await expect(page.getByRole('article', { name: 'La mienne' })).toContainText('Mon livre, page 12');
    await photo(page, 'b9-adhkar');
    await partie('Jeûnes');
    await page.getByRole('button', { name: 'Volontaire' }).click();
    await expect(page.getByRole('button', { name: 'Volontaire', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('1 jour', { exact: true })).toBeVisible();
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
    await partie('Dons et zakat');
    await page.getByRole('button', { name: 'Ajouter un don' }).click();
    await boite(page).getByLabel('Montant en euros').fill('20');
    await enregistrer(page);
    await expect(region(page, 'Dons').getByRole('list')).toContainText('20,00 €');
    await page.getByLabel('Prix actuel du gramme').fill('100');
    await page.getByLabel('Total des biens concernés').fill('10 000');
    await page.getByRole('button', { name: 'Calculer' }).click();
    await expect(page.getByRole('status')).toContainText('250,00 €');
    await photo(page, 'b12-dons');
  });

  await test.step('coffre-fort', async () => {
    await aller(page, 'Documents');
    await page.getByLabel('Phrase du coffre-fort').fill('phrase du coffre');
    await page.getByLabel('La même phrase').fill('phrase du coffre');
    await page.getByRole('button', { name: 'Créer le coffre-fort' }).click();
    await page.getByRole('button', { name: 'Ajouter un document' }).click();
    await boite(page).getByLabel('Fichier ou photo').setInputFiles({ name: 'passeport.png', mimeType: 'image/png', buffer: image });
    await expect(page.getByRole('dialog').getByLabel('Nom')).toHaveValue('passeport');
    await boite(page).getByLabel("Date d'échéance").fill(jour(20));
    await page.getByRole('button', { name: 'Chiffrer et ranger' }).click();
    const doc = page.getByRole('article', { name: 'passeport' });
    await doc.getByRole('button', { name: 'Voir le fichier' }).click();
    await expect(page.getByRole('img', { name: 'passeport' })).toBeVisible();
    expect(await page.getByRole('img', { name: 'passeport' }).evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBe(1);
    const attente = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Enregistrer ou partager' }).click();
    expect(readFileSync(await (await attente).path()).equals(image)).toBe(true);
    await page.getByRole('button', { name: 'Fermer', exact: true }).click();
    await photo(page, 'b13-documents');
    await page.reload();
    await expect(doc.getByRole('button', { name: 'Coffre-fort fermé' })).toBeDisabled();
    await page.getByLabel('Phrase du coffre-fort').fill('autre phrase');
    await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('n’ouvre aucun document');
    await page.getByLabel('Phrase du coffre-fort').fill('phrase du coffre');
    await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await expect(doc.getByRole('button', { name: 'Voir le fichier' })).toBeEnabled();
  });

  await test.step('corps et bilans', async () => {
    await aller(page, 'Corps');
    for (const [n, poids] of [[-20, '71,2'], [-9, '70,6'], [0, '70,1']] as const) {
      await page.getByLabel('Jour').fill(jour(n));
      await page.getByRole('button', { name: 'Noter mes mesures' }).click();
      await boite(page).getByLabel('Poids en kg').fill(poids);
      if (!n) await boite(page).getByLabel('Sommeil en heures').fill('7,5');
      await enregistrer(page);
    }
    await expect(region(page, 'Évolution')).toContainText('70,1 kg');
    await expect(region(page, 'Mesures notées').getByRole('listitem')).toHaveCount(3);
    await photo(page, 'b14-corps');
    await aller(page, 'Bilans');
    await expect(page.getByText('7 h 30 en moyenne')).toBeVisible();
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
    const pages = ['', 'plus', 'ensemble', 'salat', 'sport', 'finances', 'calendrier', 'religion', 'religion/memorisation', 'religion/memorisation/104', 'religion/adhkar', 'religion/jeunes', 'religion/revisions', 'religion/dons', 'famille', 'projets', 'objectifs', 'corps', 'documents', 'idees', 'bilans', 'recherche', 'noter', 'reglages'];
    for (const width of [360, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const p of pages) {
        await page.evaluate((h) => { location.hash = `#/${h}`; }, p);
        await page.getByRole('main').waitFor();
        await page.waitForTimeout(60);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${p} ${width}`).toBe(true);
        if (width === 1440 && ['', 'bilans', 'religion/adhkar', 'calendrier'].includes(p)) await photo(page, `b16-${p.replace('/', '-') || 'accueil'}-ordi`);
      }
    }
  });

  await test.step('la copie emporte les documents', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await aller(page, 'Réglages');
    await page.getByLabel('Phrase secrète', { exact: true }).fill('phrase de la copie');
    await page.getByLabel('La même phrase, encore une fois').fill('phrase de la copie');
    const attente = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Créer la copie' }).click();
    const copie = info.outputPath('copie.json');
    await (await attente).saveAs(copie);
    await page.getByRole('button', { name: 'Effacer Siloto de cet appareil' }).click();
    await page.getByRole('button', { name: 'Confirmer et tout effacer' }).click();
    await page.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await page.getByLabel('Fichier de copie').setInputFiles(copie);
    await page.getByLabel('Phrase secrète de la copie').fill('phrase de la copie');
    await page.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await aller(page, 'Documents');
    await page.getByLabel('Phrase du coffre-fort').fill('phrase du coffre');
    await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await page.getByRole('button', { name: 'Voir le fichier' }).click();
    await expect(page.getByRole('img', { name: 'passeport' })).toBeVisible();
  });
  // Le parcours est hors ligne : le texte des versets, jamais ouvert auparavant, ne peut pas être chargé, et la page le dit.
  expect(problemes.filter((p) => p !== 'Failed to load resource: net::ERR_INTERNET_DISCONNECTED')).toEqual([]);
});
