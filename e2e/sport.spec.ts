import { expect, test, type Page } from '@playwright/test';
import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';
import { readFileSync } from 'node:fs';
import { deposer, id, lire } from './finances-donnees.ts';
import { aller, deplier } from './navigation.ts';
import { commencer, ouvrir, photo } from './sans-compte.ts';

const MAINTENANT = new Date('2026-12-24T16:20:00Z'), creeLe = '2026-12-01T08:00:00.000Z';
const boite = (page: Page) => page.getByRole('dialog'), region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const bouton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const enregistrer = async (page: Page) => { await boite(page).getByRole('button', { name: 'Enregistrer', exact: true }).click(); await expect(boite(page)).toHaveCount(0); };
const velo = (page: Page, name: string) => region(page, 'Mes vélos').getByRole('listitem', { name });
const rubrique = (page: Page, name: string) => region(page, 'Rubriques de Sport').getByRole('link', { name }).click();
const fichiers = (page: Page, l: object[]) => page.getByLabel('Fichiers GPX ou FIT').setInputFiles(l as never);

/** Un parcours GPX fictif : `pas` cent-millièmes de degré entre 101 points, soit environ 1,11 m de distance par unité et par point. */
function gpx(nom: string, debut: string, pas: number, minutes: number, type = 'cycling') {
  const points = Array.from({ length: 101 }, (_, i) => `<trkpt lat="${(48 + i * pas / 1e5).toFixed(6)}" lon="2"><time>${new Date(Date.parse(debut) + i * minutes * 600).toISOString()}</time></trkpt>`).join('');
  return { name: `${nom}.gpx`, mimeType: 'application/gpx+xml', buffer: Buffer.from(`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1"><trk><name>${nom}</name><type>${type}</type><trkseg>${points}</trkseg></trk></gpx>`) };
}
function fit(nom: string, debut: string, metres: number, secondes: number) {
  const quand = FitEncoder.toFitTimestamp(new Date(debut)), c = (number: number, size: number, baseType: FitBaseType, value: number) => ({ number, size, baseType, value });
  const octets = new FitEncoder().writeMessage(0, [c(0, 1, FitBaseType.Enum, 4)])
    .writeMessage(18, [c(253, 4, FitBaseType.Uint32, quand), c(2, 4, FitBaseType.Uint32, quand), c(5, 1, FitBaseType.Enum, 2), c(6, 1, FitBaseType.Enum, 8), c(8, 4, FitBaseType.Uint32, secondes * 1000), c(9, 4, FitBaseType.Uint32, metres * 100)]).close();
  return { name: `${nom}.fit`, mimeType: 'application/octet-stream', buffer: Buffer.from(octets) };
}

async function seance(page: Page, type: string, champs: Record<string, string>, choix: Record<string, string> = {}) {
  await bouton(page, 'Ajouter une séance').click();
  await boite(page).getByLabel('Type d’activité').selectOption(type);
  for (const [k, v] of Object.entries(choix)) await boite(page).getByLabel(k, { exact: true }).selectOption({ label: v });
  for (const [k, v] of Object.entries(champs)) await boite(page).getByLabel(k).fill(v);
  await enregistrer(page);
}

test('vélos, sorties, import, entretiens, sauvegarde et hors ligne', async ({ browser }, info) => {
  test.setTimeout(60_000);
  const tel = await commencer(browser), { page } = tel;
  await page.clock.setFixedTime(MAINTENANT);
  // Deux vélos et une sortie d'avant : le type et l'entretien suivi n'existaient pas.
  await deposer(page, [[id(1), 'velo', { nom: 'Vélo vert', departM: 380_000, creeLe }], [id(2), 'velo', { nom: 'Vélo bleu', departM: 1_000_000, creeLe: '2026-12-02T08:00:00.000Z' }], [id(3), 'activite', { sport: 'marche', jour: '2026-05-02', distanceM: 5_000, creeLe }]]);
  await aller(page, 'Sport');

  await test.step('les vélos existants restent, leur type se complète', async () => {
    await expect(velo(page, 'Vélo vert')).toContainText('380 km');
    // D'un appui, sans rien changer d'autre à la fiche.
    const choix = page.getByRole('group', { name: 'Type de Vélo vert' });
    await choix.getByRole('button', { name: 'VTT' }).click();
    await expect(choix).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Type de Vélo bleu' })).toBeVisible();
    expect((await lire(page, 'velo')).map((v) => v.champs)).toEqual([{ nom: 'Vélo vert', departM: 380_000, creeLe, genre: 'vtt' }, { nom: 'Vélo bleu', departM: 1_000_000, creeLe: '2026-12-02T08:00:00.000Z' }]);
    for (const [nom, genre] of [['Vélo vert', 'vtt'], ['Vélo bleu', 'veloRoute']] as const) {
      await velo(page, nom).getByRole('link').click();
      await expect(region(page, nom)).toContainText('Non renseigné');
      await bouton(page, 'Modifier').click();
      await boite(page).getByLabel('Type de vélo').selectOption(genre);
      await enregistrer(page);
      await rubrique(page, 'Mes vélos');
    }
  });

  await test.step('essais 1 à 4 : chaque sortie n’avance que son vélo', async () => {
    await rubrique(page, 'Mes activités');
    await seance(page, 'vtt', { 'Distance (km)': '20,5', Heures: '1' });
    await expect(velo(page, 'Vélo vert')).toContainText('400,5 km');
    await expect(velo(page, 'Vélo bleu')).toContainText('1 000 km');
    await seance(page, 'veloRoute', { 'Distance (km)': '40', Heures: '2' });
    await expect(velo(page, 'Vélo bleu')).toContainText('1 040 km');
    await expect(velo(page, 'Vélo vert')).toContainText('400,5 km');
    await seance(page, 'renforcement', { Minutes: '45' });
    await page.clock.setFixedTime(new Date(MAINTENANT.getTime() + 60_000));
    await seance(page, 'autre', { 'Nom de l’activité': 'Natation', Minutes: '30' });
    await expect(region(page, 'Activités récentes')).toContainText('Natation');
  });

  const ancien = gpx('Ancienne sortie', '2025-06-21T07:00:00Z', 90, 60, 'mountain biking');
  await test.step('essais 5 et 6 : un ancien fichier garde sa vraie date, et rien n’est enregistré avant la validation', async () => {
    await fichiers(page, [ancien]);
    const sortie = boite(page).getByRole('listitem', { name: 'Ancienne sortie' });
    await expect(sortie).toContainText('sam. 21 juin 2025 à 09 h 00, 10 km, 1 h 00');
    await expect(sortie.locator('select[name=velo]')).toHaveValue(id(1));
    await expect(boite(page).getByRole('list', { name: 'Kilométrage après l’import' })).toContainText('Vélo vert : 400,5 km puis 410,5 km');
    await photo(page, 'sport-import');
    await bouton(page, 'Ne rien importer').click();
    await expect(velo(page, 'Vélo vert')).toContainText('400,5 km');
    expect((await lire(page, 'activite')).length).toBe(5);
    await fichiers(page, [ancien]);
    await bouton(page, 'Importer 1 sortie').click();
    await expect(page.getByText('1 sortie importée.')).toBeVisible();
    await expect(velo(page, 'Vélo vert')).toContainText('410,5 km');
    expect((await lire(page, 'activite')).find((a) => a.champs.titre === 'Ancienne sortie')?.champs).toMatchObject({ jour: '2025-06-21', heure: '09:00', debutLe: '2025-06-21T07:00:00.000Z', dureeS: 3600, veloId: id(1) });
  });

  await test.step('essais 7 et 8 : plusieurs fichiers, et aucun kilomètre compté deux fois', async () => {
    const copie = { ...ancien, name: 'copie.gpx', buffer: Buffer.concat([ancien.buffer, Buffer.from('\n')]) };
    await fichiers(page, [ancien, copie, gpx('Sortie de mai', '2025-05-10T08:00:00Z', 180, 60), fit('compteur', '2025-07-03T06:30:00Z', 15_000, 2700), { name: 'illisible.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('bonjour') }]);
    await expect(boite(page).getByText('4 sorties détectées')).toBeVisible();
    await expect(boite(page)).toContainText('2 doublons possibles');
    await expect(boite(page)).toContainText('illisible.gpx');
    await expect(boite(page).getByText('Déjà dans Siloto : Ancienne sortie, sam. 21 juin 2025, 10 km, 1 h 00.')).toHaveCount(2);
    // « cycling » ne dit pas quel vélo : la question est posée, rien n'est deviné.
    const mai = boite(page).getByRole('listitem', { name: 'Sortie de mai' });
    await expect(mai.getByLabel('Activité')).toHaveValue('');
    await bouton(page, 'Importer 2 sorties').click();
    await expect(boite(page).getByRole('alert')).toContainText('Il manque une information sur 1 sortie');
    await mai.getByLabel('Activité').selectOption('veloRoute');
    await expect(mai.locator('select[name=velo]')).toHaveValue(id(2));
    await bouton(page, 'Importer 2 sorties').click();
    await expect(page.getByText('2 sorties importées.')).toBeVisible();
    await expect(velo(page, 'Vélo vert')).toContainText('425,5 km');
    await expect(velo(page, 'Vélo bleu')).toContainText('1 060 km');
    // Saisir à la main une sortie déjà importée demande une seconde confirmation.
    await bouton(page, 'Ajouter une séance').click();
    await boite(page).getByLabel('Type d’activité').selectOption('vtt');
    await boite(page).getByLabel('Date').fill('2025-06-21');
    await boite(page).getByLabel('Distance (km)').fill('10');
    await bouton(page, 'Enregistrer').click();
    await expect(boite(page).getByRole('alert')).toContainText('Une activité semblable est déjà notée');
    await boite(page).getByRole('button', { name: 'Fermer' }).click();
  });

  await test.step('essai 9 : les statistiques suivent les vraies dates', async () => {
    // Une tablette droite montre toutes les cases ; un téléphone en montre une partie (sport-tient.spec.ts).
    await page.setViewportSize({ width: 820, height: 1180 });
    await rubrique(page, 'Mes statistiques');
    const p = region(page, 'Activités de la période'), cas = (n: string) => p.getByRole('listitem', { name: n, exact: true });
    await expect(cas('Distance totale')).toContainText('60,5 km');
    await expect(cas('Renforcement')).toContainText('1 séance');
    await bouton(page, 'Mois précédent').click();
    await expect(p).toContainText('Aucune activité notée sur cette période.');
    await bouton(page, 'Année précédente').click();
    await expect(cas('Distance totale')).toContainText('45 km');
    await expect(cas('VTT')).toContainText('25 km');
    await expect(cas('Vélo de route')).toContainText('20 km');
    await bouton(page, 'Période choisie').click();
    await page.getByLabel('Du', { exact: true }).fill('2025-06-01');
    await page.getByLabel('Au', { exact: true }).fill('2025-06-30');
    await expect(cas('Distance totale')).toContainText('10 km');
    await expect(cas('Vélo de route')).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
  });

  await test.step('essais 10 et 11 : corriger ou supprimer une ancienne sortie recalcule tout', async () => {
    await page.goto('./#/sport/activites');
    const ligne = region(page, 'Liste des activités').getByRole('button', { name: /^Sortie de mai/ });
    await ligne.click();
    await boite(page).getByLabel('Distance (km)').fill('25');
    await enregistrer(page);
    await page.goto('./#/sport/velos');
    await expect(velo(page, 'Vélo bleu')).toContainText('1 065 km');
    await page.goto('./#/sport/activites');
    await ligne.click();
    await expect(boite(page).getByLabel('Date')).toHaveValue('2025-05-10');
    await bouton(page, 'Supprimer').click();
    await bouton(page, 'Supprimer l’activité').click();
    await expect(ligne).toHaveCount(0);
    await page.goto('./#/sport/velos');
    await expect(velo(page, 'Vélo bleu')).toContainText('1 040 km');
    await rubrique(page, 'Mes statistiques');
    await bouton(page, 'Année précédente').click();
    await expect(region(page, 'Activités de la période').getByRole('listitem', { name: 'Distance totale' })).toContainText('25 km');
  });

  await test.step('essais 12 à 14 : régler, voir avancer, noter, et la prochaine échéance', async () => {
    await rubrique(page, 'Mes vélos');
    await velo(page, 'Vélo vert').getByRole('link').click();
    await bouton(page, 'Régler un entretien').click();
    await boite(page).getByLabel('Type d’entretien').selectOption('Révision générale');
    await boite(page).getByLabel('Tous les (km)').fill('500');
    await expect(boite(page).getByRole('status')).toContainText('Entretien dans 74,5 km');
    await enregistrer(page);
    const suivi = region(page, 'Entretiens suivis').getByRole('listitem', { name: 'Révision générale' });
    await expect(suivi).toContainText('Entretien dans 74,5 km');
    await seance(page, 'vtt', { 'Distance (km)': '74,5', Date: '2026-12-20' });
    await expect(suivi).toContainText('Entretien à prévoir maintenant');
    await seance(page, 'vtt', { 'Distance (km)': '30', Date: '2026-12-23' });
    // Dépassée, l'échéance le reste tant que rien n'est noté.
    await expect(suivi).toContainText('Entretien à prévoir depuis 30 km');
    await suivi.getByRole('button', { name: 'Révision générale : noter comme fait' }).click();
    await boite(page).getByLabel('Date').fill('2026-12-20');
    await expect(boite(page).getByLabel('Kilométrage du vélo ce jour-là')).toHaveValue('479,5');
    await boite(page).getByLabel('Kilométrage du vélo ce jour-là').fill('500');
    await enregistrer(page);
    await expect(suivi).toContainText('prochaine échéance à 1 000 km');
    await expect(suivi).toContainText('Entretien dans 470 km');
    await expect(region(page, 'Historique des entretiens')).toContainText('500 km');
    await expect(region(page, 'Historique des entretiens')).toContainText('dim. 20 déc. 2026');
    await photo(page, 'sport-velo');
  });

  await test.step('opération personnalisée, photographie, et fermeture sans perte', async () => {
    await bouton(page, 'Régler un entretien').click();
    await boite(page).getByLabel('Type d’entretien').selectOption({ label: 'Autre opération' });
    await boite(page).getByLabel('Nom de l’opération').fill('Purge de la fourche');
    await boite(page).getByLabel('Tous les (km)').fill('200');
    await boite(page).getByLabel('Kilométrage du vélo au dernier entretien').fill('400');
    await enregistrer(page);
    await expect(region(page, 'Entretiens suivis').getByRole('listitem', { name: 'Purge de la fourche' })).toContainText('Entretien dans 70 km');
    await bouton(page, 'Modifier').click();
    await boite(page).getByLabel('Photographie').setInputFiles({ name: 'velo.png', mimeType: 'image/png', buffer: await page.screenshot() });
    await expect(boite(page).getByAltText('Photographie du vélo')).toBeVisible();
    await enregistrer(page);
    await expect(region(page, 'Vélo vert').locator('img.photo-s')).toBeVisible();
    await bouton(page, 'Modifier').click();
    await boite(page).getByLabel('Photographie', { exact: true }).setInputFiles({ name: 'velo.png', mimeType: 'image/png', buffer: Buffer.from('bonjour') });
    await expect(boite(page).getByRole('alert')).toContainText('ne peut pas être lue');
    await boite(page).getByRole('button', { name: 'Fermer' }).click();
    expect((await lire(page, 'velo')).find((v) => v.id === id(1))?.champs.photo).toMatch(/^data:image\/jpeg/);
  });

  await test.step('essai 21 : tout marche hors ligne', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await tel.contexte.setOffline(true);
    await page.reload();
    await aller(page, 'Sport');
    await seance(page, 'football', { Minutes: '80' });
    await fichiers(page, [gpx('Sortie hors ligne', '2026-12-18T09:00:00Z', 90, 30, 'road cycling')]);
    await bouton(page, 'Importer 1 sortie').click();
    await expect(velo(page, 'Vélo bleu')).toContainText('1 050 km');
    await tel.contexte.setOffline(false);
  });

  await test.step('essai 20 : la sauvegarde rend tout à un autre appareil, fichiers d’origine compris', async () => {
    const chemin = info.outputPath('copie.json'), phrase = 'quatre mots sans lien';
    await aller(page, 'Réglages');
    await deplier(page, 'Faire une copie');
    await page.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
    await page.getByLabel('La même phrase, encore une fois').fill(phrase);
    const attente = page.waitForEvent('download');
    await bouton(page, 'Créer la copie').click();
    await (await attente).saveAs(chemin);
    expect(readFileSync(chemin, 'utf8')).not.toContain('Ancienne sortie');
    const tab = await ouvrir(browser, 820, 1180), p = tab.page;
    await p.clock.setFixedTime(MAINTENANT);
    await p.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await p.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: readFileSync(chemin) });
    await p.getByLabel('Phrase secrète de la copie').fill(phrase);
    await p.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await expect(p.getByRole('heading', { name: /Camille/ })).toBeVisible();
    for (const t of ['activite', 'velo', 'entretien', 'planEntretien']) {
      const [a, b] = await Promise.all([page, p].map(async (x) => (await lire(x, t)).map(({ id, champs, supprimeLe }) => ({ id, champs, supprimeLe })).sort((x, y) => x.id.localeCompare(y.id))));
      expect(a!.length, t).toBeGreaterThan(0);
      expect(b, t).toEqual(a);
    }
    await aller(p, 'Sport');
    await expect(velo(p, 'Vélo vert')).toContainText('530 km');
    // La plus proche des deux échéances.
    await expect(velo(p, 'Vélo vert')).toContainText('Entretien dans 70 km');
    await expect(velo(p, 'Vélo bleu')).toContainText('1 050 km');
    await p.goto('./#/sport/activites');
    await region(p, 'Liste des activités').getByRole('button', { name: /^Ancienne sortie/ }).click();
    const rendu = p.waitForEvent('download');
    await bouton(p, 'Récupérer ce fichier').click();
    expect(readFileSync(await (await rendu).path()).equals(ancien.buffer)).toBe(true);
    expect(tab.problemes).toEqual([]);
    await tab.contexte.close();
  });
  expect(tel.problemes.filter((x) => !x.includes('ERR_INTERNET_DISCONNECTED'))).toEqual([]);
});

test('poids : chaque pesée compte, aucune n’est additionnée', async ({ browser }) => {
  const { page, problemes } = await commencer(browser, 820, 1180);
  await page.clock.setFixedTime(MAINTENANT);
  await aller(page, 'Sport');
  await rubrique(page, 'Mon poids');
  const carte = region(page, 'Mon poids'), notes = page.getByRole('list', { name: 'Poids notés' }).getByRole('listitem');
  const peser = async (kg: string, jour: string) => { await page.getByRole('button', { name: 'Ajouter une pesée' }).first().click(); await boite(page).getByLabel('Poids en kg').fill(kg); await boite(page).getByLabel('Date de la pesée').fill(jour); await bouton(page, 'Enregistrer').click(); };

  await test.step('essais 15 à 17 : plusieurs pesées, la dernière est le poids actuel', async () => {
    await peser('117', '2026-12-01');
    await expect(carte).toContainText('117 kg');
    await expect(carte).not.toContainText('perdu');
    await peser('113', '2026-12-10');
    await peser('110', '2026-12-22');
    await expect(notes).toHaveCount(3);
    await expect(carte).toContainText('110 kg');
    await expect(carte).toContainText('7 kg perdus');
    await expect(carte).not.toContainText('%');
    await carte.getByRole('button', { name: /Objectif/ }).click();
    await boite(page).getByLabel('Objectif en kg').fill('100');
    await enregistrer(page);
    await expect(carte.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '41');
  });

  await test.step('essai 18 : une valeur inhabituelle se confirme, sans être changée', async () => {
    await peser('117', '2026-12-24');
    await expect(boite(page).getByRole('alert')).toContainText('Pesée voisine : 110 kg');
    await expect(notes).toHaveCount(3);
    await expect(boite(page).getByLabel('Poids en kg')).toHaveValue('117');
    await boite(page).getByLabel('Poids en kg').fill('108');
    await enregistrer(page);
    await expect(carte).toContainText('108 kg');
    await expect(carte).toContainText('9 kg perdus');
    await page.clock.setFixedTime(new Date(MAINTENANT.getTime() + 60_000));
    await peser('120', '2026-12-24');
    await bouton(page, 'Confirmer 120 kg').click();
    await expect(notes).toHaveCount(5);
    await expect(carte).toContainText('120 kg');
  });

  await test.step('essai 19 : corriger et supprimer, sans doublon', async () => {
    await notes.first().getByRole('button').click();
    await boite(page).getByLabel('Poids en kg').fill('107,5');
    await enregistrer(page);
    await expect(notes).toHaveCount(5);
    await expect(carte).toContainText('107,5 kg');
    await notes.first().getByRole('button').click();
    await bouton(page, 'Supprimer cette pesée').click();
    await expect(notes).toHaveCount(4);
    await expect(carte).toContainText('108 kg');
    await bouton(page, 'Annuler').click();
    await expect(notes).toHaveCount(5);
    expect((await lire(page, 'mesure')).map((m) => m.champs.poidsG).sort()).toEqual([107_500, 108_000, 110_000, 113_000, 117_000]);
  });
  expect(problemes).toEqual([]);
});

test('accueil Sport et historique séparé : trois activités, filtres, correction, suppression et recalcul', async ({ browser }) => {
  const { page, problemes } = await commencer(browser);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.clock.setFixedTime(MAINTENANT);
  const a = (n: number, sport: string, jour: string, distanceM: number | null, dureeS: number, x = {}): [string, string, object] => [id(n), 'activite', { sport, jour, distanceM, dureeS, veloId: sport === 'vtt' ? id(1) : sport === 'veloRoute' ? id(2) : null, creeLe, ...x }];
  await deposer(page, [
    [id(1), 'velo', { nom: 'VTT', genre: 'vtt', departM: 180_000, creeLe }], [id(2), 'velo', { nom: 'Route', genre: 'veloRoute', departM: 460_000, creeLe }], [id(3), 'planEntretien', { veloId: id(1), nom: 'Chaîne', intervalleM: 300_000, creeLe }],
    a(10, 'vtt', '2026-12-22', 16_400, 3_960, { empreinte: 'ab'.repeat(32), fichierNom: 'sortie.gpx' }), a(11, 'renforcement', '2026-12-19', null, 2_700), a(12, 'football', '2026-12-15', null, 4_800), a(13, 'vtt', '2026-12-10', 52_000, 9_000), a(14, 'veloRoute', '2026-11-23', 28_600, 6_000), a(15, 'autre', '2025-07-04', null, 1_800, { titre: 'Natation' }),
  ]);
  await aller(page, 'Sport');
  const recentes = region(page, 'Activités récentes'), liste = region(page, 'Liste des activités').getByRole('listitem'), stats = region(page, 'Statistiques du mois');

  await test.step('l’accueil garde ses blocs, dans leur ordre, et trois activités', async () => {
    await expect(recentes.getByRole('listitem')).toHaveCount(3);
    const blocs = await page.getByRole('main').evaluate((m) => [...m.querySelectorAll('.cartes-s > *, .accueil-s > *')].map((e) => e.getAttribute('aria-label')));
    expect(blocs).toEqual(['Vélo', 'Renforcement', 'Mon poids', 'Mes vélos', 'Activités récentes', 'Évolution du poids', 'Statistiques du mois']);
    await expect(velo(page, 'VTT')).toContainText('248,4 km');
    await expect(velo(page, 'VTT')).toContainText('Entretien dans 51,6 km');
  });
  await test.step('« Voir tout » ouvre une page à part, avec tout, manuel ou importé', async () => {
    await recentes.getByRole('link', { name: 'Voir tout' }).click();
    await expect(page.getByRole('heading', { name: 'Historique des activités', level: 1 })).toBeVisible();
    await expect(region(page, 'Rubriques de Sport')).toHaveCount(0);
    await expect(liste).toHaveCount(6);
  });
  await test.step('filtrer par type et par période', async () => {
    const periode = page.getByLabel('Période', { exact: true });
    for (const [n, combien] of [['Vélo', 3], ['Renforcement', 1], ['Football', 1], ['Autre', 1]] as const) { await bouton(page, n).click(); await expect(liste).toHaveCount(combien); }
    await bouton(page, 'Vélo').click();
    await periode.selectOption('2026-12');
    await expect(liste).toHaveCount(2);
    await bouton(page, 'Autre').click();
    await expect(page.getByText('Aucune activité ne correspond à ces filtres.')).toBeVisible();
    await periode.selectOption('2025');
    await expect(liste).toHaveCount(1);
    await bouton(page, 'Toutes').click();
    await periode.selectOption('');
    await expect(liste).toHaveCount(6);
  });
  await test.step('modifier par le menu recalcule vélo, échéance et statistiques', async () => {
    await liste.nth(3).getByRole('button', { name: 'Actions pour Sortie VTT' }).click();
    await page.keyboard.press('Escape');
    await expect(bouton(page, 'Modifier')).toHaveCount(0);
    await liste.nth(3).getByRole('button', { name: 'Actions pour Sortie VTT' }).click();
    await photo(page, 'sport-menu');
    await bouton(page, 'Modifier').click();
    await boite(page).getByLabel('Distance (km)').fill('60');
    await enregistrer(page);
    await expect(liste.nth(3)).toContainText('60 km');
    await page.getByRole('link', { name: 'Revenir à Sport' }).click();
    await expect(velo(page, 'VTT')).toContainText('256,4 km');
    await expect(velo(page, 'VTT')).toContainText('Entretien dans 43,6 km');
    await expect(stats).toContainText('76,4 km');
  });
  await test.step('supprimer recalcule aussi, et « Annuler » remet tout', async () => {
    await recentes.getByRole('link', { name: 'Voir tout' }).click();
    await liste.first().getByRole('button', { name: 'Actions pour Sortie VTT' }).click();
    await bouton(page, 'Supprimer').click();
    await expect(boite(page)).toContainText('Le kilométrage de VTT et ses échéances seront recalculés');
    await bouton(page, 'La garder').click();
    await expect(liste).toHaveCount(6);
    await liste.first().getByRole('button', { name: 'Actions pour Sortie VTT' }).click();
    await bouton(page, 'Supprimer').click();
    await bouton(page, 'Supprimer l’activité').click();
    await expect(liste).toHaveCount(5);
    await page.getByRole('link', { name: 'Revenir à Sport' }).click();
    await expect(velo(page, 'VTT')).toContainText('240 km');
    await expect(velo(page, 'VTT')).toContainText('Entretien dans 60 km');
    await expect(velo(page, 'Route')).toContainText('488,6 km');
    await expect(stats).toContainText('60 km');
    await expect(recentes.getByRole('listitem')).toHaveCount(3);
    await recentes.getByRole('button', { name: 'Actions pour Renforcement' }).click();
    await bouton(page, 'Supprimer').click();
    await bouton(page, 'Supprimer l’activité').click();
    await expect(recentes).not.toContainText('Renforcement');
    await bouton(page, 'Annuler').click();
    await expect(recentes).toContainText('Renforcement');
  });
  await test.step('la corbeille remet une sortie, et son vélo retrouve ses kilomètres', async () => {
    await page.goto('./#/reglages/corbeille');
    await page.getByRole('list', { name: 'Éléments supprimés' }).getByRole('listitem').getByRole('button').click();
    await page.goto('./#/sport');
    await expect(velo(page, 'VTT')).toContainText('256,4 km');
    await expect(velo(page, 'VTT')).toContainText('Entretien dans 43,6 km');
    await expect(velo(page, 'Route')).toContainText('488,6 km');
  });
  await test.step('chaque information d’une sortie se corrige, type et vélo compris', async () => {
    await page.goto('./#/sport/activites');
    await liste.first().getByRole('button', { name: /^Sortie VTT/ }).click();
    const champ = (n: string) => boite(page).getByLabel(n);
    for (const [n, v] of [['Date', '2026-12-21'], ['Heure, facultative', '08:15'], ['Distance (km)', '20'], ['Heures', '2'], ['Minutes', '5'], ['Dénivelé (m)', '340'], ['Commentaire', 'Vent de face']] as const) await champ(n).fill(v);
    await champ('Type d’activité').selectOption('veloRoute');
    await expect(boite(page).locator('select[name=velo]')).toHaveValue(id(2));
    await enregistrer(page);
    expect((await lire(page, 'activite')).find((x) => x.id === id(10))!.champs).toMatchObject({ sport: 'veloRoute', veloId: id(2), jour: '2026-12-21', heure: '08:15', distanceM: 20_000, dureeS: 7_500, deniveleM: 340, note: 'Vent de face', fichierNom: 'sortie.gpx', empreinte: 'ab'.repeat(32) });
    await page.goto('./#/sport');
    await expect(velo(page, 'VTT')).toContainText('240 km');
    await expect(velo(page, 'Route')).toContainText('508,6 km');
  });
  await test.step('les activités manuelles se modifient et se suppriment, sans toucher aux vélos', async () => {
    await page.goto('./#/sport/activites');
    for (const [nom, n] of [['Football', 12], ['Renforcement', 11], ['Natation', 15]] as const) {
      const ligne = liste.filter({ hasText: nom });
      await ligne.getByRole('button', { name: `Actions pour ${nom}` }).click();
      await bouton(page, 'Modifier').click();
      await boite(page).getByLabel('Minutes').fill('55');
      await boite(page).getByLabel('Commentaire').fill('Corrigé');
      await enregistrer(page);
      expect((await lire(page, 'activite')).find((x) => x.id === id(n))!.champs).toMatchObject({ note: 'Corrigé', distanceM: null, veloId: null });
      await ligne.getByRole('button', { name: `Actions pour ${nom}` }).click();
      await bouton(page, 'Supprimer').click();
      await bouton(page, 'Supprimer l’activité').click();
      await expect(ligne).toHaveCount(0);
      await bouton(page, 'Annuler').click();
      await expect(ligne).toHaveCount(1);
    }
    await page.goto('./#/sport');
    await expect(velo(page, 'VTT')).toContainText('240 km');
    await expect(velo(page, 'Route')).toContainText('508,6 km');
  });
  expect(problemes).toEqual([]);
});

const FICHES: [string, string, object][] = [
  [id(1), 'velo', { nom: 'Vélo vert au nom plutôt long', genre: 'vtt', departM: 12_345_600, creeLe }], [id(2), 'velo', { nom: 'Vélo bleu', creeLe }],
  [id(4), 'planEntretien', { veloId: id(1), nom: 'Révision générale', intervalleM: 500_000, creeLe }],
  ...['vtt', 'veloRoute', 'renforcement', 'football', 'autre', 'marche'].map((sport, i): [string, string, object] => [id(10 + i), 'activite', { sport, jour: `2026-12-${10 + i}`, titre: sport === 'autre' ? 'Randonnée en montagne avec des proches' : null, distanceM: i < 2 ? 16_400 : null, dureeS: 3_960, veloId: i < 2 ? id(1 + i) : null, creeLe }]),
  [id(20), 'mesure', { jour: '2026-12-01', poidsG: 117_000 }], [id(21), 'mesure', { jour: '2026-12-22', poidsG: 110_000 }],
];
for (const [nom, width, height] of [['telephone-320', 320, 640], ['telephone-390', 390, 844], ['telephone-430', 430, 932], ['telephone-paysage', 844, 390], ['tablette-portrait', 820, 1180], ['tablette-paysage', 1180, 820], ['tablette-1024', 1024, 768], ['portable', 1366, 768], ['grand-ecran', 1920, 1080]] as const) {
  test(`essai 22 : Sport, écran simulé ${nom}`, async ({ browser }) => {
    const { contexte, page, problemes } = await ouvrir(browser, width, height, true);
    // La zone de sécurité d'un téléphone sans bouton : la barre monte d'autant.
    if (nom === 'telephone-390' || nom === 'telephone-paysage') await (await contexte.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } });
    await page.getByLabel('Votre prénom').fill('Camille');
    await page.getByRole('button', { name: 'Commencer' }).click();
    await page.getByRole('main').getByRole('heading', { name: /Camille/ }).waitFor();
    await page.clock.setFixedTime(MAINTENANT);
    await deposer(page, FICHES);
    for (const a of ['sport', 'sport/activites', 'sport/velos', `sport/velos/${id(1)}`, 'sport/poids', 'sport/statistiques', 'sport/ajouter']) {
      await page.goto(`./#/${a}`);
      await expect(page.getByRole('heading', { name: a === 'sport/activites' ? 'Historique des activités' : 'Sport', level: 1 })).toBeVisible();
      if (a === 'sport/ajouter') await boite(page).getByLabel('Type d’activité').selectOption('vtt');
      if (a === 'sport') await expect(region(page, 'Mon poids')).toContainText('7 kg perdus');
      await expect(page.locator('main.page-sport :is(.panneau, dialog)').first()).toBeVisible();
      await page.waitForTimeout(120);
      const souci = await page.evaluate(() => {
        const vus = [...document.querySelectorAll<HTMLElement>('.page-sport button, .page-sport a, .page-sport select, .page-sport input:not([type=checkbox])')].filter((e) => e.getClientRects().length);
        return {
          deborde: document.documentElement.scrollWidth > innerWidth,
          brises: [...document.querySelectorAll<HTMLElement>('.page-sport :is(h1, .titre-s h2, .bouton, .onglets-s span)')].filter((e) => { const t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), r = document.createRange(); for (let n; (n = t.nextNode());) for (const m of n.textContent!.matchAll(/\S+/g)) { r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) return true; } return false; }).map((e) => e.textContent),
          coupes: [...document.querySelectorAll<HTMLElement>('.page-sport :is(h2, strong, small, p, span, b, dd, button, a)')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
          petits: vus.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 40 || r.width < 40; }).map((e) => `${e.textContent || e.getAttribute('aria-label')} ${Math.round(e.getBoundingClientRect().height)}`),
        };
      });
      expect(souci, `${a} ${nom}`).toEqual({ deborde: false, brises: [], coupes: [], petits: [] });
      if (a !== 'sport/ajouter') expect(await page.evaluate(async () => {
        const main = document.querySelector('main.page-sport')!, barre = document.querySelector('nav.barre')!.getBoundingClientRect(), limite = barre.height ? barre.top : innerHeight;
        scrollTo(0, document.documentElement.scrollHeight);
        await new Promise(requestAnimationFrame);
        const bouts = [...main.querySelectorAll('*')].filter((e) => e.getClientRects().length && !e.closest('.paysage') && !e.closest('.menu-s') && !e.matches('.defile-p *')).map((e) => ({ y: e.getBoundingClientRect().bottom, e })).sort((a, b) => b.y - a.y), bas = bouts[0]!.y, caches: string[] = [];
        if (bas > limite) caches.push(`fin : ${bouts[0]!.e.outerHTML.slice(0, 120)} ${Math.round(bas)}/${Math.round(limite)}`);
        for (const e of main.querySelectorAll<HTMLElement>('button, a, select, input:not([hidden])')) {
          if (!e.getClientRects().length) continue;
          e.focus();
          e.scrollIntoView({ block: 'nearest' });
          const r = e.getBoundingClientRect(), la = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4);
          if (r.bottom > limite + 1 || !(e.contains(la) || la?.closest('label')?.contains(e))) caches.push(`${e.textContent} ${Math.round(r.bottom)}/${Math.round(limite)} ${la?.className}`);
        }
        scrollTo(0, 0);
        return { finVisible: bas <= limite, ecart: Math.round(limite - bas) >= 12, caches };
      }), `défilement ${a} ${nom}`).toEqual({ finVisible: true, ecart: true, caches: [] });
      await photo(page, `${a.replaceAll('/', '-').slice(0, 22)}-${nom}`);
    }
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}

/** Assez de fiches fictives pour que chaque fenêtre ait à défiler. */
for (const [nom, width, height, insets] of [['telephone-320', 320, 568, {}], ['telephone-360-android', 360, 640, { top: 24, bottom: 48 }], ['telephone-390-ios', 390, 844, { top: 47, bottom: 34 }], ['telephone-430', 430, 932, { bottom: 34 }], ['telephone-paysage', 844, 390, { bottom: 21 }], ['tablette-portrait', 820, 1180, { bottom: 20 }], ['tablette-paysage', 1180, 820, { bottom: 20 }], ['portable', 1366, 768, {}], ['grand-ecran', 1920, 1080, {}]] as const) {
  test(`Sport, fenêtres et commandes, écran simulé ${nom}`, async ({ browser }) => {
    const { contexte, page, problemes } = await ouvrir(browser, width, height, true), bord = 'bottom' in insets ? insets.bottom : 0, haut = 'top' in insets ? insets.top : 0;
    await (await contexte.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets });
    await page.getByLabel('Votre prénom').fill('Camille');
    await page.getByRole('button', { name: 'Commencer' }).click();
    await page.getByRole('main').getByRole('heading', { name: /Camille/ }).waitFor();
    await page.clock.setFixedTime(MAINTENANT);
    await deposer(page, [...FICHES, [id(5), 'entretien', { veloId: id(1), jour: '2026-12-04', quoi: 'Freins', compteurM: 12_345_600, creeLe }]]);
    await page.goto('./#/sport');
    await page.reload();
    await expect(region(page, 'Mon poids')).toContainText('7 kg perdus');
    await expect(page.getByRole('main')).toContainText('Vélo bleu');
    await page.waitForTimeout(200);
    const avant = await page.evaluate(() => document.documentElement.scrollHeight);

    /** Le titre, « Fermer » et chaque commande du bas restent visibles et touchables, du début à la fin du contenu. */
    const verifier = async (quoi: string) => {
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
      for (const part of [0, 0.5, 1]) {
        const r = await boite(page).evaluate((d, [p, b, h]) => {
          d.scrollTop = (d.scrollHeight - d.clientHeight) * p!;
          const cadre = d.getBoundingClientRect(), touche = (e: Element) => { const x = e.getBoundingClientRect(), la = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); return x.top >= h! && x.bottom <= innerHeight - b! && x.left >= 0 && x.right <= innerWidth && x.height >= 44 && e.contains(la); };
          const bas = [...d.querySelectorAll('.actions:last-child > button')], libre = d.querySelector('.actions:last-child')!.getBoundingClientRect().top - d.querySelector('.tete-boite')!.getBoundingClientRect().bottom;
          return { fixe: getComputedStyle(d).position, dansEcran: cadre.top >= h! && cadre.bottom <= innerHeight + 1, caches: [d.querySelector('[aria-label=Fermer]')!, ...bas].filter((e) => !touche(e)).map((e) => e.textContent || 'Fermer'), commandes: bas.length > 0, place: libre >= 90, deborde: d.scrollWidth > d.clientWidth };
        }, [part, bord, haut] as const);
        expect(r, `${quoi}, ${part}, ${nom}`).toEqual({ fixe: 'fixed', dansEcran: true, caches: [], commandes: true, place: true, deborde: false });
      }
      // Arrivé au bout, aucun champ ne reste derrière les commandes, et chacun peut être montré en entier.
      expect(await boite(page).evaluate((d) => [...d.querySelectorAll<HTMLElement>('input, select, textarea')].filter((e) => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.bottom > d.querySelector('.actions:last-child')!.getBoundingClientRect().top + 1 || r.top < d.querySelector('.tete-boite')!.getBoundingClientRect().bottom - 14; }).map((e) => e.getAttribute('name')))).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    };
    const fermer = async () => { await bouton(page, 'Fermer').click(); await expect(boite(page)).toHaveCount(0); };

    await bouton(page, 'Ajouter une séance').click();
    await expect(boite(page)).toBeVisible();
    // Ouvrir une fenêtre n'allonge plus la page derrière elle.
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(avant);
    await boite(page).getByLabel('Type d’activité').selectOption('vtt');
    await verifier('nouvelle séance');
    await photo(page, `fen-seance-${nom}`);
    // Une erreur se montre, même si l'on touche « Enregistrer » depuis le haut.
    await boite(page).locator('select[name=velo]').selectOption(id(1));
    await boite(page).getByLabel('Distance (km)').fill('0');
    await boite(page).evaluate((d) => { d.scrollTop = 0; });
    await boite(page).getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(boite(page).getByRole('alert')).toBeInViewport({ ratio: 1 });
    expect(await boite(page).evaluate((d) => d.querySelector('[role=alert]')!.getBoundingClientRect().bottom <= d.querySelector('.actions:last-child')!.getBoundingClientRect().top)).toBe(true);
    await fermer();

    await fichiers(page, [1, 2, 3].map((n) => gpx(`Sortie ${n}`, `2026-11-0${n}T09:00:00Z`, 200, 60)));
    await expect(boite(page)).toContainText('3 sorties détectées');
    await verifier('import');
    await photo(page, `fen-import-${nom}`);
    await bouton(page, 'Ne rien importer').click();
    await expect(boite(page)).toHaveCount(0);

    await page.goto('./#/sport/velos');
    await bouton(page, 'Ajouter un vélo').first().click();
    await verifier('nouveau vélo');
    await fermer();
    for (const [a, l] of [[`sport/velos/${id(1)}`, ['Modifier', 'Régler un entretien', /^Révision générale/, 'Fait', 'Noter un entretien', /^Freins/]], ['sport/poids', ['Ajouter une pesée', /^110 kg/, /^Objectif/]]] as const) {
      await page.goto(`./#/${a}`);
      for (const nomBouton of l) { await page.getByRole('main').getByRole('button', { name: nomBouton }).first().click(); await verifier(String(nomBouton)); await fermer(); }
    }

    // Supprimer, puis « Annuler » : fixe au-dessus de la barre, où que l'on soit dans la page.
    await page.goto('./#/sport/activites');
    await page.getByRole('heading', { name: 'Historique des activités' }).waitFor();
    const n = (await lire(page, 'activite')).length;
    await page.getByRole('main').getByRole('listitem').filter({ hasText: 'Football' }).getByRole('button').first().click();
    if (!(await boite(page).isVisible())) await page.getByRole('main').getByRole('button', { name: /Modifier/ }).first().click();
    await verifier('activité');
    await boite(page).getByRole('button', { name: 'Supprimer', exact: true }).click();
    await verifier('confirmation');
    await bouton(page, 'Supprimer l’activité').click();
    const annuler = bouton(page, 'Annuler');
    await expect(annuler).toBeVisible();
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    for (const bas of [false, true]) {
      await page.evaluate((b) => scrollTo(0, b ? 1e6 : 0), bas);
      expect(await annuler.evaluate((e, b) => { const r = e.getBoundingClientRect(), nav = document.querySelector('nav.barre')!.getBoundingClientRect(); return { fixe: getComputedStyle(e.parentElement!).position, libre: r.bottom <= (nav.height ? nav.top : innerHeight - b), touchable: e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; }, bord)).toEqual({ fixe: 'fixed', libre: true, touchable: true });
    }
    await photo(page, `fen-annuler-${nom}`);
    await annuler.click();
    await expect.poll(async () => (await lire(page, 'activite')).length).toBe(n);
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}
