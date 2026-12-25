import { expect, test, type Page } from '@playwright/test';
import { aller, optionProjet, deplier } from './navigation.ts';
import { ouvrir, photo } from './sans-compte.ts';

const projet = (page: Page, texte: string) => page.getByRole('article').filter({ hasText: texte });

async function noter(page: Page, texte: string) {
  await aller(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('dialog').getByLabel('Nom du projet').fill(texte);
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(projet(page, texte)).toBeVisible();
}

test('sans compte : hors ligne, copie, reprise sur un autre appareil, effacement', async ({ browser }, info) => {
  const tel = await ouvrir(browser, 390, 844), pc = await ouvrir(browser, 1440, 900, true);
  const fichier = info.outputPath('copie.json'), phrase = 'quatre mots sans lien';

  await expect(tel.page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
  await photo(tel.page, '1-bienvenue');
  await tel.page.getByLabel('Votre prénom').fill('Camille');
  await tel.page.getByRole('button', { name: 'Commencer' }).click();
  await expect(tel.page.getByRole('heading', { name: /^Bon(jour|soir) Camille$/ })).toBeVisible();
  await expect(tel.page.getByText('Enregistré sur cet appareil')).toBeVisible();

  await test.step('hors ligne, après avoir rouvert Siloto', async () => {
    await tel.page.evaluate(() => navigator.serviceWorker.ready);
    await tel.page.reload();
    await tel.contexte.setOffline(true);
    await tel.page.reload();
    await noter(tel.page, 'Installer des étagères');
    await noter(tel.page, 'À jeter');
    await optionProjet(tel.page, 'À jeter', 'Supprimer');
    await tel.page.getByRole('button', { name: 'Supprimer le projet' }).click();
    await expect(projet(tel.page, 'À jeter')).toBeHidden();
    await tel.page.reload();
    await expect(tel.page.getByRole('article')).toHaveCount(1);
    await aller(tel.page, 'Accueil');
    await photo(tel.page, '2-accueil');
    await tel.page.getByRole('button', { name: 'Notifications, 1 à lire' }).click();
    await expect(tel.page.getByRole('heading', { name: 'Garder une copie' })).toBeVisible();
    await tel.page.getByRole('button', { name: 'Fermer' }).click();
  });

  await test.step('copie chiffrée', async () => {
    await aller(tel.page, 'Réglages');
    await deplier(tel.page, 'Faire une copie');
    await tel.page.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
    await tel.page.getByLabel('La même phrase, encore une fois').fill(phrase);
    const attente = tel.page.waitForEvent('download');
    await tel.page.getByRole('button', { name: 'Créer la copie' }).click();
    await (await attente).saveAs(fichier);
    await expect(tel.page.getByText('Copie créée.')).toBeVisible();
    await photo(tel.page, '3-reglages');
    await aller(tel.page, 'Accueil');
    await expect(tel.page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
    await expect(tel.page.getByText('Enregistré sur cet appareil')).toBeVisible();
  });

  await test.step("reprise sur l'ordinateur", async () => {
    await pc.page.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await pc.page.getByLabel('Fichier de copie').setInputFiles(fichier);
    await pc.page.getByLabel('Phrase secrète de la copie').fill('mauvaise phrase secrète');
    await pc.page.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await expect(pc.page.getByText('Phrase secrète incorrecte')).toBeVisible();
    await pc.page.getByLabel('Phrase secrète de la copie').fill(phrase);
    await pc.page.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await expect(pc.page.getByRole('heading', { name: /^Bon(jour|soir) Camille$/ })).toBeVisible();
    await aller(pc.page, 'Projets');
    await expect(projet(pc.page, 'Installer des étagères')).toBeVisible();
    await photo(pc.page, '4-ordinateur');
  });

  await test.step('aucun débordement, de 360 à 1440 pixels', async () => {
    for (const [width, height] of [[360, 640], [390, 844], [820, 1180], [1440, 900]] as const) {
      await pc.page.setViewportSize({ width, height });
      for (const lien of ['Accueil', 'Salat', 'Sport', 'Finances', 'Planning', 'Bilans', 'Projets', 'Réglages']) {
        await aller(pc.page, lien);
        expect(await pc.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lien} ${width}`).toBe(true);
      }
    }
  });

  await test.step('effacement complet', async () => {
    await deplier(pc.page, 'Effacer cet appareil');
    await pc.page.getByRole('button', { name: 'Effacer Siloto de cet appareil' }).click();
    await pc.page.getByRole('button', { name: 'Confirmer et tout effacer' }).click();
    await expect(pc.page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
    await pc.page.reload();
    await expect(pc.page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
  });

  expect(tel.problemes).toEqual([]);
  expect(pc.problemes).toEqual([]);
});

test('salat et sport, hors ligne', async ({ browser }) => {
  const { contexte, page, problemes } = await ouvrir(browser, 390, 844);
  await contexte.grantPermissions(['geolocation']);
  await contexte.setGeolocation({ latitude: 48.85661, longitude: 2.35222 });
  await page.getByLabel('Votre prénom').fill('Camille');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await contexte.setOffline(true);

  await test.step('régler les horaires', async () => {
    await aller(page, 'Salat');
    await page.getByRole('button', { name: 'Régler les horaires' }).click();
    const boite = page.getByRole('dialog');
    await boite.getByRole('button', { name: 'Utiliser ma position' }).click();
    await expect(boite.getByLabel('Ville la plus proche').locator('option:checked')).toHaveText('Ma position');
    await boite.getByLabel('Méthode de calcul').selectOption({ label: '15°, utilisé par certaines mosquées' });
    await photo(page, '5-reglage-salat');
    await boite.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByLabel('Prochaine prière')).toContainText(/Dans \d/);
    await expect(page.getByRole('button', { name: 'Régler les horaires' })).toContainText('Ma position');
  });

  await test.step('noter, corriger, retrouver après réouverture', async () => {
    const statut = (nom: string) => page.getByRole('listitem', { name: nom, exact: true }).getByRole('button').last();
    const mosquee = (nom: string) => page.getByRole('listitem', { name: nom, exact: true }).getByRole('button', { name: 'À la mosquée' });
    await statut('Fajr').click();
    // Deux appuis dans le même instant, avant tout nouvel affichage : le second doit bien effacer le premier.
    await statut('Asr').evaluate((b: HTMLElement) => { b.click(); b.click(); });
    await statut('Maghrib').click();
    await expect(statut('Maghrib')).toHaveText('Accomplie');
    await page.reload();
    await expect(statut('Fajr')).toHaveText('Accomplie');
    await expect(statut('Fajr')).toHaveAttribute('aria-pressed', 'true');
    await expect(statut('Asr')).toHaveText(/À venir|Noter/);
    await statut('Maghrib').click();
    await expect(statut('Maghrib')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByText(/à faire|manquée/i)).toHaveCount(0);

    // L'icône valide la prière, puis retire ce qu'elle avait validé.
    await mosquee('Dhuhr').click();
    await expect(mosquee('Dhuhr')).toHaveAttribute('aria-pressed', 'true');
    await expect(statut('Dhuhr')).toHaveText('Accomplie');
    await mosquee('Dhuhr').click();
    await expect(mosquee('Dhuhr')).toHaveAttribute('aria-pressed', 'false');
    await expect(statut('Dhuhr')).toHaveText(/À venir|Noter/);
    // Déjà accomplie : le lieu s'ajoute et se retire sans toucher à la prière.
    await mosquee('Fajr').click();
    await expect(mosquee('Fajr')).toHaveAttribute('aria-pressed', 'true');
    await mosquee('Fajr').click();
    await expect(mosquee('Fajr')).toHaveAttribute('aria-pressed', 'false');
    await expect(statut('Fajr')).toHaveText('Accomplie');
    await mosquee('Fajr').click();
    await mosquee('Isha').click();
    await expect(mosquee('Isha')).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(mosquee('Fajr')).toHaveAttribute('aria-pressed', 'true');
    await expect(mosquee('Isha')).toHaveAttribute('aria-pressed', 'true');
    // Effacer la prière efface aussi le lieu.
    await statut('Isha').click();
    await expect(mosquee('Isha')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const auMois = async (nombre: string) => {
      await aller(page, 'Bilans');
      await page.getByRole('button', { name: 'Mois', exact: true }).click();
      await expect(page.locator('dl > div').filter({ hasText: 'À la mosquée' })).toContainText(nombre);
      await aller(page, 'Salat');
    };
    await auMois('1 prière');
    await mosquee('Asr').click();
    await expect(mosquee('Asr')).toHaveAttribute('aria-pressed', 'true');
    await auMois('2 prières');
    await mosquee('Asr').click();
    await expect(mosquee('Asr')).toHaveAttribute('aria-pressed', 'false');
    await auMois('1 prière');
  });

  await test.step('derniers jours : lire d\'abord, corriger si besoin', async () => {
    const jours = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Non renseigné' });
    await expect(jours).toHaveCount(3);
    await jours.first().getByRole('button').click();
    const boite = page.getByRole('dialog'), dhuhr = boite.getByRole('listitem', { name: 'Dhuhr' });
    await expect(boite.getByText('Non renseignée')).toHaveCount(5);
    await expect(dhuhr.getByRole('button')).toHaveCount(0);
    await boite.getByRole('button', { name: 'Corriger' }).click();
    await dhuhr.getByRole('button', { name: 'Rattrapée' }).click();
    await boite.getByRole('listitem', { name: 'Fajr' }).getByRole('button', { name: 'Accomplie' }).click();
    await boite.getByRole('button', { name: 'Terminer' }).click();
    await expect(dhuhr).toContainText('Rattrapée');
    await boite.getByRole('button', { name: 'Tous les jours' }).click();
    await expect(boite.getByRole('listitem')).toHaveCount(7);
    await expect(boite.getByRole('button', { name: '2 sur 5' })).toHaveCount(1);
    await expect(boite.getByRole('button', { name: /^Aujourd'hui.*1 sur 5/ })).toHaveCount(1);
    await boite.getByRole('button', { name: 'Fermer' }).click();
    await expect(page.getByRole('main').getByRole('button', { name: '2 sur 5' })).toHaveCount(1);
    await photo(page, '6-salat');
  });

  await test.step('vélo, import GPX, entretien', async () => {
    await aller(page, 'Sport');
    await page.getByRole('button', { name: 'Ajouter un vélo' }).click();
    await page.getByLabel('Nom du vélo').fill('Vélo bleu');
    await page.getByLabel('Type de vélo').selectOption('veloRoute');
    await page.getByLabel('Kilomètres déjà parcourus').fill('1 200,5');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    const velo = page.getByRole('listitem', { name: 'Vélo bleu' }), fichiers = page.getByLabel('Fichiers GPX ou FIT'), boite = page.getByRole('dialog');
    await expect(velo).toContainText('1 200,5 km');

    const debut = Date.now() - 7_200_000;
    const points = Array.from({ length: 101 }, (_, i) => `<trkpt lat="${48 + i * 0.002}" lon="2"><ele>${100 + i}</ele><time>${new Date(debut + i * 36_000).toISOString()}</time></trkpt>`).join('');
    const buffer = Buffer.from(`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1"><trk><name>Tour du lac</name><type>cycling</type><trkseg>${points}</trkseg></trk></gpx>`);
    const gpx = { name: 'sortie.gpx', mimeType: 'application/gpx+xml', buffer };
    await fichiers.setInputFiles(gpx);
    const sortie = boite.getByRole('listitem', { name: 'Tour du lac' });
    await expect(sortie).toContainText('22,2 km, 1 h 00');
    // Le fichier ne dit pas quel vélo : rien n'est choisi, et rien n'est enregistré sans réponse.
    await expect(sortie.getByLabel('Activité')).toHaveValue('');
    await boite.getByRole('button', { name: 'Importer 1 sortie' }).click();
    await expect(boite.getByRole('alert')).toContainText('Il manque une information');
    await sortie.getByLabel('Activité').selectOption('veloRoute');
    await expect(sortie.locator('select[name=velo]')).toContainText('Vélo bleu');
    await photo(page, '7-import');
    await boite.getByRole('button', { name: 'Importer 1 sortie' }).click();
    await expect(velo).toContainText('1 222,7 km');
    await expect(page.getByRole('region', { name: 'Activités récentes' })).toContainText('Tour du lac');
    await fichiers.setInputFiles(gpx);
    await expect(boite.getByText('Déjà dans Siloto')).toBeVisible();
    await expect(boite.getByRole('button', { name: 'Aucune sortie à importer' })).toBeDisabled();
    await boite.getByRole('button', { name: 'Ne rien importer' }).click();
    await fichiers.setInputFiles({ name: 'faux.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('bonjour') });
    await expect(boite.getByText('ne contient pas de parcours GPX lisible')).toBeVisible();
    await boite.getByRole('button', { name: 'Fermer' }).last().click();

    await velo.getByRole('link').click();
    await page.getByRole('button', { name: 'Noter un entretien' }).click();
    await page.getByLabel('Intervention').fill('Chaîne neuve');
    await page.getByLabel('Coût en euros').fill('29,90');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('region', { name: 'Historique des entretiens' })).toContainText('29,90 €');
    await expect(page.getByRole('region', { name: 'Historique des entretiens' })).toContainText('1 222,7 km');
  });

  await test.step('activité à la main, sans durée, puis suppression annulée', async () => {
    await aller(page, 'Sport');
    await page.getByRole('button', { name: 'Ajouter une séance' }).click();
    await page.getByLabel('Type d’activité').selectOption('football');
    await expect(page.getByLabel('Distance (km)')).toHaveCount(0);
    await page.getByLabel('Minutes').fill('beaucoup');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('alert')).toContainText('mal écrit');
    await page.getByLabel('Minutes').fill('');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    const foot = page.getByRole('region', { name: 'Activités récentes' }).getByRole('listitem').filter({ hasText: 'Football' });
    await expect(foot).toContainText('Non renseigné');
    await foot.getByRole('button', { name: /^Football/ }).click();
    await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
    await page.getByRole('button', { name: 'Supprimer l’activité' }).click();
    await expect(foot).toHaveCount(0);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(foot).toHaveCount(1);
    await photo(page, '8-sport');
    await page.setViewportSize({ width: 1440, height: 900 });
    await aller(page, 'Sport');
    await photo(page, '10-sport-ordinateur');
  });
  expect(problemes).toEqual([]);
});
