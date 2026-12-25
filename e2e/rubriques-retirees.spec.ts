import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { documentChiffre } from '../tests/document-chiffre.ts';
import { aller, deplier } from './navigation.ts';
import { commencer, photo } from './sans-compte.ts';

const jour = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv', { timeZone: 'Europe/Paris' }); };
const LE = `${jour()}T08:00:00.000Z`, id = (n: number) => `00000000-0000-4000-8000-0000000000${10 + n}`;
/** Un PNG d'un pixel. */
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/** Des fiches telles que la version d'avant les enregistrait, dans les rubriques retirées et dans celles qui restent. */
const AVANT = [
  [id(1), 'objectif', { nom: 'Rouler plus', horizon: '6', debut: jour(-30), fin: jour(6), cible: 500, unite: 'km', statut: 'actif', creeLe: LE }],
  [id(2), 'avancee', { objectifId: id(1), jour: jour(-1), valeur: 120, creeLe: LE }],
  [id(3), 'etape', { parentId: id(1), titre: 'Régler le vélo', jour: jour(4), creeLe: LE }],
  [id(4), 'habitude', { nom: 'Marcher dix minutes', rythme: 'jour', creeLe: LE }],
  [id(5), 'pointage', { habitudeId: id(4), jour: jour(-1), fait: true }],
  [id(6), 'idee', { texte: 'Potager', note: 'Côté sud', creeLe: LE }],
  [id(7), 'document', { nom: 'Passeport', categorie: 'personnel', echeance: jour(20), fichierNom: 'passeport.png', mime: 'image/png', taille: image.length, creeLe: LE }],
  [id(8), 'evenement', { titre: 'Grande sortie', jour: jour(), genre: 'personnel', repetition: 'jamais', objectifId: id(1), creeLe: LE }],
  [id(9), 'activite', { sport: 'marche', jour: jour(), distanceM: 5_000, creeLe: LE }],
  [id(10), 'mouvement', { sens: 'depense', montantCentimes: 1_250, jour: jour(), libelle: 'Marché', creeLe: LE }],
  [id(11), 'jeune', { jour: jour(), genre: 'volontaire' }],
  [id(12), 'reglageAccueil', { blocs: ['idees', 'objectifs'], raccourcis: ['idee', 'document'] }],
] as const;
const RETIREES = ['Objectifs', 'Idées', 'Documents', 'Noter vite', "Vue d'ensemble"];

const lireBase = (page: Page) => page.evaluate(() => new Promise<{ id: string; champs: unknown }[]>((fini, rate) => {
  const o = indexedDB.open('siloto');
  o.onerror = () => rate(o.error);
  o.onsuccess = () => { const r = o.result.transaction('fiches').objectStore('fiches').getAll(); r.onsuccess = () => { o.result.close(); fini(r.result); }; };
}));

test('rubriques retirées : rien de perdu, aucun lien mort, le reste intact', async ({ browser }, info) => {
  const { contexte, page, problemes } = await commencer(browser), boite = page.getByRole('dialog');
  await expect(page.getByRole('main')).toBeVisible();
  const f = await documentChiffre(id(7), 'phrase du coffre', new Uint8Array(image));
  await page.evaluate(({ l, le, f }) => new Promise<void>((fini, rate) => {
    const o = indexedDB.open('siloto');
    o.onerror = () => rate(o.error);
    o.onsuccess = () => {
      const t = o.result.transaction(['fiches', 'fichiers'], 'readwrite');
      for (const [i, type, champs] of l) t.objectStore('fiches').put({ id: i, type, champs, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: le });
      t.objectStore('fichiers').put({ id: f.id, iterations: f.iterations, sel: new Uint8Array(f.sel), iv: new Uint8Array(f.iv), donnees: new Uint8Array(f.donnees).buffer });
      t.oncomplete = () => { o.result.close(); fini(); };
    };
  }), { l: AVANT, le: LE, f: { id: f.id, iterations: f.iterations, sel: [...f.sel], iv: [...f.iv], donnees: [...new Uint8Array(f.donnees)] } });
  await page.reload();

  await test.step("l'accueil et la cloche gardent leurs données", async () => {
    const programme = page.getByRole('region', { name: 'Programme du jour' });
    await expect(programme).toContainText('Grande sortie');
    await expect(programme).not.toContainText('Rouler plus');
    await programme.getByRole('button', { name: 'Marcher dix minutes, à faire' }).click();
    await expect(programme.getByRole('button', { name: 'Marcher dix minutes, réalisé' })).toBeVisible();
    await photo(page, 'n1-accueil');
    await page.getByRole('button', { name: /^Notifications/ }).click();
    // L'échéance reste un simple rappel de date : elle mène au planning, pas à une rubrique.
    await boite.getByRole('link', { name: /Passeport arrive à échéance/ }).click();
    await expect(page.getByRole('heading', { name: 'Planning', level: 1 })).toBeVisible();
  });

  await test.step('aucun menu ne les propose, sur téléphone comme sur ordinateur', async () => {
    const liens = async () => (await page.locator('a[href^="#/"]').evaluateAll((l) => l.map((a) => a.getAttribute('href')!)));
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const p of ['', 'plus', 'recherche', 'calendrier', 'projets', 'bilans', 'finances', 'reglages']) {
        await page.goto(`./#/${p}`);
        await page.getByRole('main').waitFor();
        await page.waitForTimeout(80);
        for (const nom of RETIREES) await expect(page.getByRole('link', { name: nom, exact: true }), `${nom} sur ${p}`).toHaveCount(0);
        expect((await liens()).filter((h) => /^#\/(objectifs|idees|documents|noter|ensemble)/.test(h)), p).toEqual([]);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [ancienne, titre] of [['objectifs', 'Planning'], ['idees', 'Réglages'], [`documents/${id(1)}`, 'Réglages'], ['noter', /^Bon(jour|soir) Camille$/], ['ensemble', /^Bon(jour|soir) Camille$/]] as const) {
      await page.goto(`./#/${ancienne}`);
      await expect(page.getByRole('heading', { name: titre, level: 1 }), ancienne).toBeVisible();
    }
  });

  await test.step('le planning garde les dates et les habitudes', async () => {
    await aller(page, 'Planning');
    const venir = page.getByRole('region', { name: 'À venir' });
    await expect(venir).toContainText('Passeport');
    await venir.getByRole('button', { name: /Passeport/ }).click();
    await expect(boite).toContainText('Échéance du document');
    await expect(boite.getByRole('link')).toHaveCount(0);
    await boite.getByRole('button', { name: 'Fermer' }).click();
    for (const t of ['Rouler plus', 'Régler le vélo']) await expect(page.getByRole('main')).not.toContainText(t);
    await expect(page.getByRole('region', { name: 'Mes habitudes' })).toContainText('Marcher dix minutes');
    await page.getByRole('link', { name: 'Voir toutes les habitudes' }).click();
    const marche = page.getByRole('article', { name: 'Marcher dix minutes' });
    await expect(marche).toContainText('2 fois sur 30 jours');
    await marche.getByRole('button', { name: /^Marcher/ }).click();
    await boite.getByLabel('Suspendre pour le moment').check();
    await boite.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await marche.getByRole('button', { name: 'Reprendre' }).click();
    await expect(marche).toContainText('2 fois sur 30 jours');
    await page.getByRole('link', { name: 'Revenir au Planning' }).click();
    await photo(page, 'n2-planning');
    await page.getByRole('region', { name: 'Jour choisi' }).getByRole('button', { name: 'Ajouter' }).click();
    await expect(boite.getByLabel('Titre')).toBeVisible();
    await expect(boite.getByLabel('Objectif lié')).toHaveCount(0);
    await boite.getByRole('button', { name: 'Fermer' }).click();
    // Modifier un événement qui portait un objectif ne montre plus ce lien, et ne l'efface pas.
    await page.getByRole('region', { name: 'Jour choisi' }).getByRole('button', { name: /Grande sortie/ }).click();
    await expect(boite.getByLabel('Titre')).toHaveValue('Grande sortie');
    await expect(boite.getByLabel('Objectif lié')).toHaveCount(0);
    await boite.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(boite).toHaveCount(0);
  });

  await test.step('les bilans comptent toujours tout', async () => {
    await aller(page, 'Bilans');
    for (const t of ['5 km', '12,50 €', '1 jour', '1 idée notée', 'Marcher dix minutes']) await expect(page.getByRole('main')).toContainText(t);
  });

  await test.step('les anciens contenus se retrouvent et se récupèrent', async () => {
    await aller(page, 'Recherche');
    for (const t of ['potager', 'rouler plus', 'régler', 'passeport']) {
      await page.getByLabel('Rechercher partout').fill(t);
      await expect(page.getByText('Rien ne correspond.'), t).toBeVisible();
    }
    await page.getByLabel('Rechercher partout').fill('marcher');
    await expect(page.getByRole('list', { name: 'Résultats' }).getByRole('listitem')).toHaveCount(1);
    await aller(page, 'Réglages');
    // Replié : aucun ancien contenu ne se lit dans les Réglages.
    for (const t of ['Potager', 'Rouler plus', 'Passeport']) await expect(page.getByText(t)).toBeHidden();
    await deplier(page, 'Tableau pour Excel');
    for (const t of ['Idées', 'Objectifs', 'Documents']) await expect(page.getByRole('button', { name: t, exact: true })).toHaveCount(0);
    const archive = page.getByRole('group', { name: 'Archive des anciennes rubriques' });
    await archive.getByText('Archive des anciennes rubriques').click();
    await expect(archive).toContainText('1 idée, 1 objectif, 1 document');
    const attente = page.waitForEvent('download');
    await archive.getByRole('button', { name: "Enregistrer l'archive" }).click();
    const texte = readFileSync(await (await attente).path(), 'utf8');
    for (const t of ['Potager', 'Côté sud', 'Rouler plus', 'Cible : 500 km', ' : 120 km', 'Étape : Régler le vélo', 'Passeport']) expect(texte).toContain(t);
    await recuperer(page);
    await photo(page, 'n3-reglages');
  });

  // L'événement et l'habitude ont été réenregistrés : leurs champs vides s'ajoutent, rien d'autre ne change.
  const attendu = (l: { id: string; champs: unknown }[]) => { for (const [i, type, champs] of AVANT) expect(l.filter((x) => x.id === i).map((x) => x.champs), type)[type === 'habitude' || type === 'evenement' ? 'toMatchObject' : 'toEqual']([champs]); };
  attendu(await lireBase(page));

  await test.step('une copie les emporte toujours, fichiers compris', async () => {
    await deplier(page, 'Faire une copie');
    await page.getByLabel('Phrase secrète', { exact: true }).fill('phrase de la copie');
    await page.getByLabel('La même phrase, encore une fois').fill('phrase de la copie');
    const attente = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Créer la copie' }).click();
    const copie = info.outputPath('copie.json');
    await (await attente).saveAs(copie);
    await deplier(page, 'Effacer cet appareil');
    await page.getByRole('button', { name: 'Effacer Siloto de cet appareil' }).click();
    await page.getByRole('button', { name: 'Confirmer et tout effacer' }).click();
    await page.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await page.getByLabel('Fichier de copie').setInputFiles(copie);
    await page.getByLabel('Phrase secrète de la copie').fill('phrase de la copie');
    await page.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await aller(page, 'Réglages');
    await page.getByText('Archive des anciennes rubriques').click();
    await recuperer(page);
    attendu(await lireBase(page));
  });

  for (const [nom, width, height] of [['telephone', 360, 800], ['tablette', 820, 1180], ['ordinateur', 1536, 864]] as const) {
    await page.setViewportSize({ width, height });
    for (const p of ['', 'plus', 'calendrier', 'bilans', 'reglages', 'projets', 'recherche']) {
      await page.goto(`./#/${p}`);
      await page.getByRole('main').waitFor();
      await page.waitForTimeout(80);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${p} ${nom}`).toBe(true);
      if (process.env.PHOTOS) await page.screenshot({ path: `${process.env.PHOTOS}/n4-${p || 'accueil'}-${nom}.png`, fullPage: true, animations: 'disabled' });
    }
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});

async function recuperer(page: Page) {
  const conserves = page.getByRole('group', { name: 'Archive des anciennes rubriques' }), voir = conserves.getByRole('button', { name: 'Voir le fichier Passeport' });
  await expect(voir).toBeDisabled();
  await conserves.getByLabel('Phrase du coffre-fort').fill('autre phrase');
  await conserves.getByRole('button', { name: 'Ouvrir le coffre-fort' }).click();
  await expect(conserves.getByRole('alert')).toContainText('n’ouvre aucun document');
  await conserves.getByLabel('Phrase du coffre-fort').fill('phrase du coffre');
  await conserves.getByRole('button', { name: 'Ouvrir le coffre-fort' }).click();
  await voir.click();
  await expect(page.getByRole('img', { name: 'Passeport' })).toBeVisible();
  const attente = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Enregistrer ou partager' }).click();
  expect(readFileSync(await (await attente).path()).equals(image)).toBe(true);
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).click();
}
