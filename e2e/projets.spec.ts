import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ecrirePropositions } from '../src/partage/projets.ts';
import { aller, deplier } from './navigation.ts';
import { ouvrir, photo } from './sans-compte.ts';

const MAINTENANT = new Date('2026-12-24T09:24:00Z'), creeLe = '2026-12-01T08:00:00.000Z';
const id = (n: number) => `7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f${String(n).padStart(4, '0')}`;
type Semee = readonly [string, string, object];
const projet = (n: number, nom: string, plus: object = {}): Semee => [id(n), 'projet', { nom, statut: 'actif', creeLe, ...plus }];
const etape = (n: number, p: number, titre: string, plus: object = {}): Semee => [id(n), 'etape', { parentId: id(p), titre, creeLe, ...plus }];
/** Données fictives. */
const FICHES: Semee[] = [
  projet(1, 'Aménager le balcon avec des plantes et une petite table', { categorie: 'Maison', priorite: 'basse', description: 'Un coin au calme.', debut: '2026-12-01', fin: '2027-03-20', budgetCentimes: 25_000, lien: 'https://example.org/', coffreId: id(30) }), projet(2, 'Reliure', { creeLe: '2026-12-02T08:00:00.000Z', priorite: 'haute' }), projet(3, 'Trier les photos', { creeLe: '2026-12-03T08:00:00.000Z', fin: '2027-01-31' }), projet(4, 'Commode', { creeLe: '2026-12-04T08:00:00.000Z', statut: 'pause' }), projet(5, 'Couloir', { statut: 'termine' }), projet(6, 'Lac', { statut: 'avenir', categorie: 'Voyage' }),
  etape(10, 1, 'Mesurer', { rang: 0, faite: true, jour: '2026-12-05' }), etape(11, 1, 'Commander les jardinières', { rang: 1, jour: '2026-12-29' }), ...['Poncer', 'Peindre', 'Planter', 'Arroser', 'Installer une guirlande', 'Inviter'].map((t, i) => etape(12 + i, 1, t, { rang: 10 + i })), etape(20, 3, 'Supprimer les doubles'), etape(21, 5, 'Première couche', { faite: true }),
  [id(30), 'coffre', { nom: 'Balcon', genre: 'epargne', objectifCentimes: 40_000, departCentimes: 5_000, creeLe }], [id(31), 'mouvement', { libelle: 'Jardinières', montantCentimes: 6_450, sens: 'depense', jour: '2026-12-10', creeLe }], [id(32), 'mouvement', { libelle: 'Terreau', montantCentimes: 1_200, sens: 'depense', jour: '2026-12-11', creeLe }],
];

const boite = (page: Page) => page.getByRole('dialog');
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const bouton = (page: Page, name: string | RegExp) => boite(page).getByRole('button', { name, exact: typeof name === 'string' });
const ferme = (page: Page) => expect(boite(page)).toHaveCount(0);
const enregistrer = async (page: Page) => { await bouton(page, 'Enregistrer').click(); await ferme(page); };
const fiches = (page: Page) => page.evaluate(() => new Promise<{ id: string; type: string; champs: Record<string, unknown>; supprimeLe: string | null }[]>((fini) => { const o = indexedDB.open('siloto'); o.onsuccess = () => { const r = o.result.transaction('fiches').objectStore('fiches').getAll(); r.onsuccess = () => { o.result.close(); fini(r.result); }; }; }));

async function preparer(semees: Semee[], ...a: Parameters<typeof ouvrir>) {
  const r = await ouvrir(...a), { page } = r;
  await page.getByLabel('Votre prénom').fill('Camille');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.getByRole('main').getByRole('heading', { name: /Camille/ }).waitFor();
  await page.clock.setFixedTime(MAINTENANT);
  if (semees.length) await page.evaluate((l) => new Promise<void>((fini) => {
    const o = indexedDB.open('siloto');
    o.onsuccess = () => { const t = o.result.transaction('fiches', 'readwrite'); for (const [i, type, champs] of l) t.objectStore('fiches').put({ id: i, type, champs, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: '2026-12-24T08:00:00.000Z' }); t.oncomplete = () => { o.result.close(); fini(); }; };
  }), semees);
  await page.goto('./#/projets');
  await page.reload();
  await page.getByRole('heading', { name: 'Mes projets', level: 1 }).waitFor();
  return r;
}

const TITRES = (page: Page) => page.locator('.grille-pr h3');
const options = async (page: Page, nom: string, action: string) => { await page.getByRole('button', { name: `Options, ${nom}` }).click(); await bouton(page, action).click(); };
/** Une vraie image, dessinée par le navigateur. */
const image = async (page: Page, couleur: string, type: 'image/png' | 'image/jpeg' = 'image/png') => Buffer.from(await page.evaluate(([c, t]) => { const x = document.createElement('canvas'); x.width = 2400; x.height = 1200; const d = x.getContext('2d')!; d.fillStyle = c!; d.fillRect(0, 0, 2400, 1200); return x.toDataURL(t).split(',')[1]!; }, [couleur, type]), 'base64');
/** La couleur au centre de la photo montrée. */
const centre = (page: Page, nom: string) => page.getByRole('article', { name: nom }).locator('img').evaluate(async (i: HTMLImageElement) => { await i.decode(); const x = document.createElement('canvas'); x.width = x.height = 1; x.getContext('2d')!.drawImage(i, 0, 0, 1, 1); return { l: i.naturalWidth, c: [...x.getContext('2d')!.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => Math.round(n / 85)) }; });

test('projets : cartes, étapes, ordre, photos, Finances, Planning, hors ligne et sauvegarde', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const { contexte, page, problemes } = await preparer(FICHES, browser, 1440, 900), carte = (nom: string | RegExp) => page.getByRole('article', { name: nom }), balcon = carte(/^Aménager/), etapes = region(page, 'Étapes');

  await test.step('tout se lit sur les cartes, sans rien inventer', async () => {
    await expect(TITRES(page)).toHaveText([/^Aménager/, 'Reliure', 'Trier les photos', 'Commode']);
    await expect(balcon).toContainText(/En cours.*Un coin au calme.*1 sur 8 étapes.*12 %/);
    await expect(balcon).toContainText(/Épargne Balcon50\s€ \/ 400\s€.*Budget cible250\s€/);
    await expect(balcon.getByRole('listitem')).toHaveCount(6);
    await balcon.getByRole('button', { name: 'Voir toutes les étapes (8)' }).click();
    await expect(balcon.getByRole('listitem')).toHaveCount(8);
    await expect(carte('Reliure')).not.toContainText(/%|€/);
    await expect(carte('Commode')).toContainText('En pause');
    await expect(region(page, 'Mes prochains projets')).toContainText('Lac');
    // Trois cartes par ligne, de même hauteur ; la quatrième passe à la ligne.
    const b = await page.locator('.carte-pr').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }));
    expect([b[0], b[1]]).toEqual([b[1], b[2]]);
    expect(b[3]![0]).toBeGreaterThan(b[0]![0]!);
    await page.getByRole('button', { name: 'Terminés (1)' }).click();
    await expect(TITRES(page)).toHaveText(['Couloir']);
    await page.getByRole('button', { name: 'À venir (1)' }).click();
    await expect(TITRES(page)).toHaveText(['Lac']);
    await page.getByRole('button', { name: 'En cours (4)' }).click();
  });

  await test.step('cocher sur la carte fait avancer aussitôt, ici et dans le Planning', async () => {
    await aller(page, 'Planning');
    await expect(region(page, 'À venir')).toContainText('Commander les jardinières');
    await page.goto('./#/projets');
    await balcon.getByRole('checkbox', { name: 'Commander les jardinières' }).click();
    await expect(balcon).toContainText('25 %');
    await aller(page, 'Planning');
    await expect(region(page, 'À venir')).not.toContainText('Commander les jardinières');
    await page.goto('./#/projets');
    await balcon.getByRole('checkbox', { name: 'Commander les jardinières' }).click();
    await expect(balcon).toContainText('12 %');
  });

  await test.step('l’ordre : glisser, boutons, clavier, vue par priorité', async () => {
    const prise = (await page.getByRole('button', { name: 'Déplacer Trier les photos', exact: true }).boundingBox())!, cible = (await carte('Reliure').boundingBox())!;
    await page.mouse.move(prise.x + 20, prise.y + 20);
    await page.mouse.down();
    await page.mouse.move(cible.x + 60, cible.y + 150, { steps: 8 });
    await expect(TITRES(page)).toHaveText([/^Aménager/, 'Trier les photos', 'Reliure', 'Commode']);
    await page.mouse.up();
    await expect(async () => expect((await fiches(page)).filter((f) => f.type === 'projet' && f.champs.rang != null).length).toBe(6)).toPass();
    await options(page, 'Commode', 'Déplacer vers le haut');
    await expect(TITRES(page)).toHaveText([/^Aménager/, 'Trier les photos', 'Commode', 'Reliure']);
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Déplacer Reliure', exact: true }).press('ArrowUp');
    await expect(TITRES(page)).toHaveText([/^Aménager/, 'Trier les photos', 'Reliure', 'Commode']);
    await page.getByRole('button', { name: 'Réorganiser' }).click();
    await page.getByRole('button', { name: 'Déplacer Reliure vers le haut' }).click();
    await expect(TITRES(page)).toHaveText([/^Aménager/, 'Reliure', 'Trier les photos', 'Commode']);
    await page.getByRole('button', { name: 'Terminer', exact: true }).click();
    await page.getByLabel('Affichage').selectOption('priorite');
    await expect(TITRES(page)).toHaveText(['Reliure', /^Aménager/, 'Trier les photos', 'Commode']);
    await page.getByLabel('Affichage').selectOption('moi');
    await options(page, 'Commode', 'Déplacer vers le haut');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.reload();
    await expect(TITRES(page)).toHaveText([/^Aménager/, 'Reliure', 'Commode', 'Trier les photos']);
  });

  await test.step('créer avec le seul nom, puis gérer ses étapes', async () => {
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await boite(page).getByLabel('Nom du projet').fill('Potager');
    await enregistrer(page);
    await expect(TITRES(page).last()).toHaveText('Potager');
    await carte('Potager').getByRole('link', { name: 'Potager', exact: true }).click();
    const champ = etapes.getByLabel('Nouvelle étape'), noms = etapes.locator('ol > li strong');
    for (const t of ['   ', 'Semer', 'Bêcher']) { await champ.fill(t); await champ.press('Enter'); if (t.trim()) await expect(champ).toHaveValue(''); }
    await expect(champ).toBeFocused();
    await expect(noms).toHaveText(['Semer', 'Bêcher']);
    await etapes.getByRole('button', { name: "Monter l'étape Bêcher" }).click();
    await expect(noms).toHaveText(['Bêcher', 'Semer']);
    await etapes.getByRole('button', { name: "Modifier l'étape Semer" }).click();
    await boite(page).getByLabel('Étape', { exact: true }).fill('Semer les radis');
    await boite(page).getByLabel('Description, facultative').fill('En ligne.');
    await boite(page).getByLabel('Échéance, facultative').fill('2026-12-26');
    await boite(page).getByLabel('Sous-tâches, une par ligne').fill('Graines\nArrosoir');
    await enregistrer(page);
    await expect(etapes).toContainText('En ligne.');
    await expect(etapes).toContainText('Sam. 26 déc.');
    await etapes.getByRole('checkbox', { name: 'Graines' }).click();
    // Une sous-tâche ne termine pas l'étape.
    await expect(etapes).toContainText('0 sur 2 étapes');
    await etapes.getByRole('checkbox', { name: 'Semer les radis' }).click();
    await expect(etapes).toContainText('50 %');
    await etapes.getByRole('checkbox', { name: 'Semer les radis' }).click();
    await expect(etapes).toContainText('0 %');
    await etapes.getByRole('button', { name: "Modifier l'étape Bêcher" }).click();
    await bouton(page, 'Supprimer').click();
    await expect(etapes).toContainText('0 sur 1 étape');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(noms).toHaveText(['Bêcher', 'Semer les radis']);
    await page.getByRole('button', { name: 'Modifier le projet' }).click();
    await boite(page).getByLabel('Statut').selectOption('avenir');
    await boite(page).getByLabel('Priorité').selectOption('haute');
    await boite(page).getByLabel('Notes').fill('Au printemps.');
    await enregistrer(page);
    await expect(region(page, 'Le projet')).toContainText(/Au printemps\..*Haute/);
    for (const action of ['Commencer', 'Marquer comme terminé', 'Rouvrir']) await page.getByRole('button', { name: action }).click();
    // Terminer un projet ne coche pas ses étapes à la place de la personne.
    await expect(etapes).toContainText('0 sur 2 étapes');
    await page.getByRole('link', { name: 'Revenir aux projets' }).click();
    await expect(carte('Potager')).toContainText('1 sur 2 sous-tâches');
  });

  await test.step('photo : importer, remplacer, annuler, retirer', async () => {
    const choisir = async (couleur: string) => { await page.getByRole('button', { name: 'Options, Potager' }).click(); await boite(page).locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: await image(page, couleur) }); await ferme(page); };
    await expect(carte('Potager').locator('img')).toHaveCount(0);
    await choisir('#ff0000');
    await expect.poll(() => centre(page, 'Potager')).toEqual({ l: 1600, c: [3, 0, 0] });
    await choisir('#0000ff');
    await expect.poll(() => centre(page, 'Potager')).toEqual({ l: 1600, c: [0, 0, 3] });
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect.poll(() => centre(page, 'Potager')).toEqual({ l: 1600, c: [3, 0, 0] });
    await options(page, 'Potager', 'Retirer la photo');
    await expect(carte('Potager').locator('img')).toHaveCount(0);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(carte('Potager').locator('img')).toHaveCount(1);
    await page.getByRole('button', { name: 'Options, Potager' }).click();
    await boite(page).locator('input[type=file]').setInputFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: Buffer.from('illisible') });
    await expect(boite(page).getByRole('alert')).toContainText('ne peut pas être lue ici');
    await page.getByRole('button', { name: 'Fermer' }).click();
    await page.reload();
    await expect.poll(() => centre(page, 'Potager')).toEqual({ l: 1600, c: [3, 0, 0] });
  });

  await test.step('Finances reste la source : les dépenses sont reliées, jamais copiées', async () => {
    const avant = (await fiches(page)).filter((f) => ['mouvement', 'coffre'].includes(f.type));
    await page.goto('./#/projets/' + id(1));
    const budget = region(page, 'Budget et épargne');
    await budget.getByRole('button', { name: 'Relier des dépenses de Finances' }).click();
    await boite(page).getByRole('checkbox', { name: /Jardinières/ }).click();
    await enregistrer(page);
    await expect(budget).toContainText(/Dépensé64,50\s€.*Reste à financer135,50\s€/);
    expect((await fiches(page)).filter((f) => ['mouvement', 'coffre'].includes(f.type))).toEqual(avant);
    await budget.getByRole('link', { name: /Épargne/ }).click();
    await expect(page.getByRole('main')).toContainText('Balcon');
    await page.goto('./#/projets');
  });

  await test.step('véhicules et scénarios, sans décision imposée', async () => {
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await boite(page).getByLabel('Nom du projet').fill('Changer de voiture');
    await page.clock.setFixedTime(new Date(+MAINTENANT + 60_000));
    await boite(page).getByLabel('Catégorie').selectOption('Automobile');
    await enregistrer(page);
    await carte('Changer de voiture').getByRole('link', { name: 'Changer de voiture', exact: true }).click();
    const r = region(page, 'Véhicules et scénarios');
    await r.getByRole('button', { name: 'Choisir mes critères' }).click();
    await boite(page).getByLabel('Critères, un par ligne').fill('Places\nCoffre');
    await enregistrer(page);
    for (const [ajouter, nom, prix] of [['Ajouter un véhicule envisagé', 'Modèle A', '15 000'], ['Ajouter un véhicule à vendre', 'Actuelle', '']] as const) {
      await r.getByRole('button', { name: ajouter }).click();
      await boite(page).getByLabel('Nom', { exact: true }).fill(nom);
      await boite(page).getByLabel(/^Prix/).fill(prix);
      if (prix) await boite(page).getByLabel('Places').fill('7');
      await enregistrer(page);
    }
    await expect(r).toContainText(/Modèle A15\s000,00\s€Places 7/);
    await r.getByRole('button', { name: 'Ajouter un scénario' }).click();
    await boite(page).getByLabel('Nom', { exact: true }).fill('Échanger');
    await boite(page).getByLabel('Acheter').selectOption({ label: 'Modèle A' });
    await boite(page).getByLabel('Actuelle').click();
    await enregistrer(page);
    await expect(r).toContainText('Reste à financer : prix manquant');
    await r.getByRole('button', { name: 'Modifier Actuelle' }).click();
    await boite(page).getByLabel(/^Prix/).fill('4000');
    await enregistrer(page);
    await expect(r).toContainText(/Reste à financer : 11\s000,00\s€/);
    await page.getByRole('link', { name: 'Revenir aux projets' }).click();
  });

  await test.step('archiver et supprimer demandent confirmation, et s’annulent', async () => {
    await options(page, 'Reliure', 'Supprimer');
    await bouton(page, 'Garder').click();
    await expect(carte('Reliure')).toBeVisible();
    await options(page, 'Reliure', 'Supprimer');
    await bouton(page, 'Supprimer le projet').click();
    await expect(carte('Reliure')).toHaveCount(0);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(carte('Reliure')).toBeVisible();
    await options(page, 'Trier les photos', 'Archiver');
    await bouton(page, 'Archiver le projet').click();
    await expect(carte('Trier les photos')).toHaveCount(0);
    await page.getByText('Projets archivés (1)').click();
    await page.getByRole('button', { name: 'Sortir Trier les photos des archives' }).click();
    await expect(carte('Trier les photos')).toBeVisible();
  });

  await test.step('projets proposés par un lien : rien avant l’accord, jamais de doublon', async () => {
    const n = (await fiches(page)).length, code = ecrirePropositions([{ nom: 'Potager', etapes: ['Rien'] }, { nom: 'Cabane', categorie: 'Maison', etapes: ['Dessiner', 'Bâtir'] }, { nom: 'Kayak' }]);
    await page.goto(`./#/projets/propositions/${code}`);
    await expect(region(page, 'Potager')).toContainText('déjà un projet de ce nom');
    await page.getByRole('checkbox', { name: 'Bâtir' }).click();
    expect((await fiches(page)).length).toBe(n);
    await page.getByRole('button', { name: 'Ajouter ces 2 projets' }).click();
    await expect(TITRES(page)).toHaveText(['Cabane', 'Kayak', /^Aménager/, 'Reliure', 'Commode', 'Trier les photos', 'Potager', 'Changer de voiture']);
    await expect(carte('Cabane')).toContainText('0 sur 1 étape');
    await page.goto('./#/projets/propositions/abime');
    await expect(page.getByRole('main')).toContainText('Rien n’a été ajouté');
    await page.goto('./#/projets');
  });

  await test.step('hors ligne, puis sauvegarde et restauration ailleurs', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await contexte.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await boite(page).getByLabel('Nom du projet').fill('Noté hors ligne');
    await enregistrer(page);
    await page.reload();
    await expect(carte('Noté hors ligne')).toBeVisible();
    await contexte.setOffline(false);
    const chemin = info.outputPath('copie.json'), phrase = 'quatre mots sans lien';
    await aller(page, 'Réglages');
    await deplier(page, 'Faire une copie');
    await page.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
    await page.getByLabel('La même phrase, encore une fois').fill(phrase);
    const attente = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Créer la copie' }).click();
    await (await attente).saveAs(chemin);
    const autre = await ouvrir(browser, 390, 844), p = autre.page, simple = async (x: Page) => (await fiches(x)).map(({ id: i, type, champs, supprimeLe }) => ({ i, type, champs, supprimeLe })).sort((a, b) => a.i.localeCompare(b.i));
    await p.clock.setFixedTime(MAINTENANT);
    await p.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await p.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: readFileSync(chemin) });
    await p.getByLabel('Phrase secrète de la copie').fill(phrase);
    await p.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await p.getByRole('heading', { name: /Camille/ }).waitFor();
    expect(await simple(p)).toEqual(await simple(page));
    await page.goto('./#/projets');
    await expect(carte('Noté hors ligne')).toBeVisible();
    await p.goto('./#/projets');
    // Sur téléphone : un projet par écran, dans le même ordre, avec la photo.
    await expect(p.locator('.defile-pr .carte-pr').first()).toBeVisible();
    expect(await TITRES(p).allTextContents()).toEqual(await TITRES(page).allTextContents());
    await expect.poll(() => centre(p, 'Potager')).toEqual({ l: 1600, c: [3, 0, 0] });
    expect(autre.problemes).toEqual([]);
    await autre.contexte.close();
  });
  expect(problemes.filter((p) => !/ERR_INTERNET_DISCONNECTED/.test(p))).toEqual([]);
  await contexte.close();
});

const seulement = (l: { type: string }[], ...types: string[]) => l.filter((f) => types.includes(f.type));
const montantDe = (page: Page, nom: string) => page.getByRole('article', { name: nom }).locator('.sommes-pr');

test('budget d’un projet et épargne de Finances', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const semees: Semee[] = [
    projet(1, 'Grand voyage', { categorie: 'Voyage' }), projet(2, 'Ancien', { creeLe: '2026-12-02T08:00:00.000Z', budgetCentimes: 90_000 }), projet(3, 'Sans argent', { creeLe: '2026-12-03T08:00:00.000Z' }),
    [id(30), 'coffre', { nom: 'Voyage', genre: 'epargne', objectifCentimes: 700_000, departCentimes: 420_000, creeLe }], [id(33), 'coffre', { nom: 'Épargne été', genre: 'epargne', departCentimes: 10_000, creeLe }], [id(34), 'coffre', { nom: 'Prêt ami', genre: 'pret', creeLe }],
    [id(31), 'mouvement', { libelle: 'Billets', montantCentimes: 145_000, sens: 'depense', jour: '2026-12-10', creeLe }], [id(32), 'mouvement', { libelle: 'Valise', montantCentimes: 5_000, sens: 'depense', jour: '2026-12-11', creeLe }],
  ];
  const { contexte, page, problemes } = await preparer(semees, browser, 820, 1180), argent = region(page, 'Budget et épargne'), champ = (nom: string) => boite(page).getByLabel(nom);
  const ouvrirFiche = async (n: number) => { await page.goto('./#/projets'); await page.goto(`./#/projets/${id(n)}`); await expect(argent).toHaveCount(1); await expect(argent).toBeVisible(); };
  const finances = async () => seulement(await fiches(page), 'mouvement', 'coffre');
  const origine = await finances();

  await test.step('sans budget : rien d’inventé ; ancien projet : son budget reste suivi', async () => {
    await expect(montantDe(page, 'Sans argent')).toHaveCount(0);
    await expect(montantDe(page, 'Ancien')).toHaveText(/^Budget cible900\s€$/);
    await ouvrirFiche(3);
    await expect(argent).toContainText('n’est pas suivi');
    await expect(argent).not.toContainText(/€|%/);
    // Dès la création, le budget se demande ou non.
    await page.goto('./#/projets');
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await champ('Nom du projet').fill('Avec budget');
    await expect(champ('Budget cible en euros')).toBeHidden();
    await champ('Suivre un budget pour ce projet').click();
    await champ('Budget cible en euros').fill('350,50');
    await enregistrer(page);
    await expect(montantDe(page, 'Avec budget')).toHaveText(/^Budget cible350,50\s€$/);
  });

  await test.step('budget autonome : fixer, augmenter, diminuer, historique', async () => {
    await ouvrirFiche(1);
    await argent.getByRole('button', { name: 'Fixer un budget' }).click();
    await expect(champ('Suivre un budget pour ce projet')).toBeChecked();
    for (const montant of ['2000', '7000', '6500', '7000']) {
      if (!(await boite(page).count())) await argent.getByRole('button', { name: 'Modifier le budget' }).click();
      await champ('Budget cible en euros').fill(montant);
      if (montant === '2000') await champ('Déjà mis de côté, en euros').fill('1200');
      await enregistrer(page);
      if (montant === '2000') {
        await expect(argent).toContainText(/Mis de côté, noté ici1\s200,00\s€60 % du budget.*Reste à financer800,00\s€/);
        await page.goto('./#/projets');
        await expect(montantDe(page, 'Grand voyage')).toHaveText(/Budget : mis de côté1\s200\s€ \/ 2\s000\s€/);
        await ouvrirFiche(1);
      }
    }
    await expect(argent).toContainText(/Budget prévu7\s000,00\s€/);
    await argent.getByText('Historique du budget (4)').click();
    await expect(argent.locator('details li')).toHaveText([/De 6\s500,00\s€ à 7\s000,00\s€/, /De 7\s000,00\s€ à 6\s500,00\s€/, /De 2\s000,00\s€ à 7\s000,00\s€/, /Fixé à 2\s000,00\s€/]);
    expect(await finances()).toEqual(origine);
  });

  await test.step('désactiver garde le montant, réactiver le rend', async () => {
    await argent.getByRole('button', { name: 'Modifier le budget' }).click();
    await champ('Suivre un budget pour ce projet').click();
    await enregistrer(page);
    await expect(argent).toContainText(/n’est pas suivi.*7\s000,00\s€ est gardé/);
    await page.goto('./#/projets');
    await expect(montantDe(page, 'Grand voyage')).toHaveCount(0);
    await ouvrirFiche(1);
    await argent.getByRole('button', { name: 'Suivre de nouveau le budget' }).click();
    await expect(argent).toContainText(/Budget prévu7\s000,00\s€/);
  });

  await test.step('associer une épargne : seules les épargnes sont proposées, et rien n’y est modifié', async () => {
    await argent.getByRole('button', { name: 'Associer une épargne' }).click();
    await expect(champ('Épargne associée, facultative').getByRole('option')).toHaveText(['Aucune épargne associée', 'Voyage', 'Épargne été']);
    await champ('Épargne associée, facultative').selectOption({ label: 'Voyage' });
    await enregistrer(page);
    // La somme notée à la main ne s'ajoute pas à l'épargne.
    await expect(argent).toContainText(/Épargné4\s200,00\s€60 % du budget.*Reste à financer2\s800,00\s€/);
    await expect(argent).toContainText(/Épargne Voyage4\s200\s€ \/ 7\s000\s€/);
    expect(await finances()).toEqual(origine);
  });

  await test.step('relier une dépense : quatre montants distincts, aucune opération créée', async () => {
    await argent.getByRole('button', { name: 'Relier des dépenses de Finances' }).click();
    await boite(page).getByRole('checkbox', { name: /Billets/ }).click();
    await enregistrer(page);
    await expect(argent).toContainText(/Budget prévu7\s000,00\s€Épargné4\s200,00\s€60 % du budgetDépensé1\s450,00\s€20 % du budgetReste à financer1\s350,00\s€7\s000,00\s€ de budget, moins 1\s450,00\s€ dépensés, moins 4\s200,00\s€ encore épargnés\./);
    expect(await finances()).toEqual(origine);
    await ouvrirFiche(2);
    await argent.getByRole('button', { name: 'Relier des dépenses de Finances' }).click();
    await expect(boite(page).getByRole('checkbox', { name: /Billets.*déjà reliée à Grand voyage/ })).toBeDisabled();
    await expect(boite(page).getByRole('checkbox', { name: /Valise/ })).toBeEnabled();
    await bouton(page, 'Fermer').click();
  });

  const encart = page.getByRole('article', { name: 'Grand voyage' }).getByRole('link', { name: /Épargne Voyage/ });
  const noter = async (action: string, somme: string) => { await bouton(page, action).click(); await boite(page).getByLabel(/^Montant/).fill(somme); await boite(page).getByRole('button', { name: 'Enregistrer', exact: true }).click(); await ferme(page); };
  await test.step('l’encart ouvre le détail ; verser, retirer et changer l’objectif se voient dans Projets', async () => {
    await page.goto('./#/projets');
    await encart.click();
    await expect(page.getByRole('dialog', { name: 'Voyage' })).toContainText(/Solde actuel4\s200,00\s€/);
    await noter('Verser', '300');
    await expect(page).toHaveURL(/#\/finances\/epargne$/);
    await page.goto('./#/projets');
    await expect(encart).toContainText(/4\s500\s€ \/ 7\s000\s€/);
    await encart.click();
    await noter('Retirer', '1000');
    await page.goto('./#/projets');
    await expect(encart).toContainText(/3\s500\s€ \/ 7\s000\s€/);
    await encart.click();
    await bouton(page, 'Modifier').click();
    await boite(page).getByLabel(/^Objectif/).fill('8000');
    await bouton(page, 'Enregistrer').click();
    await expect(page.getByRole('dialog', { name: 'Voyage' })).toContainText(/Objectif8\s000,00\s€/);
    await bouton(page, 'Fermer').click();
    await ferme(page);
    await page.goto('./#/projets');
    await expect(encart).toContainText(/3\s500\s€ \/ 8\s000\s€/);
    await expect(montantDe(page, 'Grand voyage')).toContainText(/Budget cible7\s000\s€ · 1\s450\s€ dépensés/);
    await ouvrirFiche(1);
    await expect(argent).toContainText(/Reste à financer2\s050,00\s€/);
  });

  await test.step('changer le budget ne touche ni l’épargne ni les opérations', async () => {
    const avant = await finances();
    for (const montant of ['9000', '4000']) { await argent.getByRole('button', { name: 'Modifier le budget' }).click(); await champ('Budget cible en euros').fill(montant); await enregistrer(page); }
    await expect(argent).toContainText(/Reste à financer0,00\s€.*950,00\s€ de plus que le budget/);
    expect(await finances()).toEqual(avant);
  });

  await test.step('remplacer puis retirer le lien, l’épargne reste entière', async () => {
    const avant = await finances(), lien = async () => (await fiches(page)).find((f) => f.id === id(1))!.champs.coffreId;
    await argent.getByRole('button', { name: 'Remplacer' }).click();
    await champ('Épargne associée, facultative').selectOption({ label: 'Épargne été' });
    await enregistrer(page);
    await expect(argent.getByRole('link', { name: /Épargne été/ })).toContainText(/^Épargne été100\s€$/);
    await argent.getByRole('button', { name: 'Retirer le lien' }).click();
    await expect(argent).toContainText('Aucune. Le budget fonctionne aussi sans elle.');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect.poll(lien).toBe(id(33));
    await argent.getByRole('button', { name: 'Retirer le lien' }).click();
    await expect.poll(lien).toBeNull();
    expect(await finances()).toEqual(avant);
    await argent.getByRole('button', { name: 'Associer une épargne' }).click();
    await champ('Épargne associée, facultative').selectOption({ label: 'Voyage' });
    await enregistrer(page);
  });

  await test.step('une épargne partagée le dit ; supprimée de Finances, son lien attend son retour', async () => {
    await ouvrirFiche(2);
    await argent.getByRole('button', { name: 'Associer une épargne' }).click();
    await champ('Épargne associée, facultative').selectOption({ label: 'Voyage (aussi pour Grand voyage)' });
    await enregistrer(page);
    await expect(argent).toContainText('aussi associée à Grand voyage');
    await argent.getByRole('link', { name: /Épargne Voyage/ }).click();
    await bouton(page, 'Modifier').click();
    await boite(page).getByRole('button', { name: /^Supprimer/ }).click();
    const annuler = page.getByRole('button', { name: 'Annuler' });
    await expect(annuler).toBeVisible();
    await ouvrirFiche(2);
    await expect(argent).toContainText('supprimée de Finances');
    // Modifier le projet entre-temps ne perd pas le lien.
    await page.getByRole('button', { name: 'Modifier le projet' }).click();
    await enregistrer(page);
    expect((await fiches(page)).find((f) => f.id === id(2))!.champs.coffreId).toBe(id(30));
    await page.goto('./#/reglages/corbeille');
    await page.getByRole('button', { name: 'Restaurer Voyage', exact: true }).click();
    await ouvrirFiche(2);
    await expect(argent.getByRole('link', { name: /Épargne Voyage/ })).toContainText(/3\s500\s€/);
  });

  await test.step('supprimer le projet ne supprime ni épargne ni opération', async () => {
    const avant = await finances();
    await page.goto('./#/projets');
    await options(page, 'Ancien', 'Supprimer');
    await bouton(page, 'Supprimer le projet').click();
    await expect(page.getByRole('article', { name: 'Ancien' })).toHaveCount(0);
    expect(await finances()).toEqual(avant);
    await aller(page, 'Finances');
    await expect(page.getByRole('main')).toContainText('Épargne');
  });

  await test.step('sauvegarde et restauration : liens, historique et montants identiques', async () => {
    const chemin = info.outputPath('budget.json'), phrase = 'quatre mots sans lien';
    await page.goto('./#/reglages');
    await deplier(page, 'Faire une copie');
    await page.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
    await page.getByLabel('La même phrase, encore une fois').fill(phrase);
    const attente = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Créer la copie' }).click();
    await (await attente).saveAs(chemin);
    const autre = await ouvrir(browser, 390, 844), q = autre.page, simple = async (x: Page) => (await fiches(x)).map(({ id: i, type, champs, supprimeLe }) => ({ i, type, champs, supprimeLe })).sort((a, b) => a.i.localeCompare(b.i));
    await q.clock.setFixedTime(MAINTENANT);
    await q.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await q.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: readFileSync(chemin) });
    await q.getByLabel('Phrase secrète de la copie').fill(phrase);
    await q.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await q.getByRole('heading', { name: /Camille/ }).waitFor();
    expect(await simple(q)).toEqual(await simple(page));
    await q.goto('./#/projets/' + id(1));
    await expect(region(q, 'Budget et épargne')).toContainText(/Budget prévu4\s000,00\s€Épargné3\s500,00\s€87 % du budgetDépensé1\s450,00\s€/);
    await autre.contexte.close();
  });

  await test.step('thèmes clair et sombre : mêmes couleurs, rien ne déborde', async () => {
    const vues: unknown[] = [];
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto('./#/projets');
      await expect(encart).toBeVisible();
      await photo(page, `budget-cartes-${colorScheme}`);
      await ouvrirFiche(1);
      vues.push(await argent.evaluate((e) => [e.scrollWidth <= e.clientWidth, ...[...e.querySelectorAll('b, small, h3, .discret, .reste-pr')].map((x) => `${getComputedStyle(x).color} ${getComputedStyle(x).backgroundColor}`)]));
      await argent.scrollIntoViewIfNeeded();
      await photo(page, `budget-fiche-${colorScheme}`);
    }
    expect(vues[0]).toEqual(vues[1]);
    expect((vues[0] as unknown[])[0]).toBe(true);
  });
  expect(problemes).toEqual([]);
  await contexte.close();
});

/** Sur téléphone : on glisse d'un projet à l'autre, chacun tient au-dessus de la barre, et rien n'a disparu. */
async function unParEcran(page: Page, entier: boolean) {
  const carte = (nom: string | RegExp) => page.getByRole('article', { name: nom }), place = page.locator('.place-p'), largeur = page.viewportSize()!.width;
  const glisser = async (sens: 1 | -1) => {
    const cdp = await page.context().newCDPSession(page), y = (await carte(/^Aménager/).boundingBox())!.y + 30, doigt = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
    await doigt('touchStart', largeur * (0.5 + 0.3 * sens));
    for (let i = 1; i <= 10; i++) await doigt('touchMove', largeur * (0.5 + 0.3 * sens - (0.6 * sens * i) / 10));
    await doigt('touchEnd');
  };
  await page.locator('.defile-pr').evaluate((e) => { e.scrollLeft = 0; scrollTo(0, 0); });
  await expect(place).toHaveText('1 sur 4');
  if (entier) expect(await page.evaluate(() => document.querySelector('.place-p')!.getBoundingClientRect().bottom <= document.querySelector('nav.barre')!.getBoundingClientRect().top && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  // Le bord du projet suivant dépasse.
  expect((await carte('Reliure').boundingBox())!.x).toBeLessThan(largeur - 8);
  // Les huit étapes sont dans la carte, la première à faire est visible sans rien toucher.
  await expect(carte(/^Aménager/).getByRole('checkbox')).toHaveCount(8);
  await expect(carte(/^Aménager/).getByRole('checkbox', { name: 'Commander les jardinières' })).toBeInViewport();
  await glisser(1);
  await expect(place).toHaveText('2 sur 4');
  await expect.poll(async () => Math.round((await carte('Reliure').boundingBox())!.x)).toBe(16);
  // Au retour de la page d'un projet, on le retrouve.
  await carte('Reliure').getByRole('link', { name: 'Reliure', exact: true }).click();
  await page.getByRole('link', { name: 'Revenir aux projets' }).click();
  await expect(place).toHaveText('2 sur 4');
  await glisser(-1);
  await expect(place).toHaveText('1 sur 4');
  await page.getByRole('button', { name: 'Afficher et ranger' }).click();
  await bouton(page, 'Par priorité').click();
  await expect(TITRES(page)).toHaveText(['Reliure', /^Aménager/, 'Trier les photos', 'Commode']);
  await page.getByRole('button', { name: 'Afficher et ranger' }).click();
  await bouton(page, 'Mon ordre').click();
  await expect(TITRES(page)).toHaveText([/^Aménager/, 'Reliure', 'Trier les photos', 'Commode']);
  await page.getByRole('button', { name: 'À venir (1)' }).click();
  await expect(TITRES(page)).toContainText(['Lac']);
  await page.getByRole('button', { name: 'En cours (4)' }).click();
  // Un nouveau projet se montre aussitôt.
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await boite(page).getByLabel('Nom du projet').fill('Tout neuf');
  await enregistrer(page);
  await expect(place).toHaveText('5 sur 5');
  await options(page, 'Tout neuf', 'Supprimer');
  await bouton(page, 'Supprimer le projet').click();
  await expect(TITRES(page)).toHaveCount(4);
  // Le message « Projet supprimé » s'en va avant la suite.
  await expect(page.getByRole('button', { name: 'Annuler' })).toHaveCount(0, { timeout: 15_000 });
}

for (const [nom, width, height] of [['telephone-320', 320, 568], ['telephone-360', 360, 640], ['telephone-390', 390, 844], ['telephone-430', 430, 932], ['telephone-paysage', 844, 390], ['tablette-portrait', 820, 1180], ['tablette-paysage', 1180, 820], ['portable', 1366, 768], ['grand-ecran', 1920, 1080]] as const) {
  test(`Projets, écran simulé ${nom}`, async ({ browser }) => {
    const { contexte, page, problemes } = await preparer(FICHES, browser, width, height, nom !== 'portable'), mobile = nom.startsWith('telephone');
    if (mobile) await (await contexte.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } });
    // La barre se mesure à l'ouverture : sur un vrai téléphone, la zone de sécurité est déjà là.
    await page.reload();
    for (const a of ['projets', `projets/${id(1)}`]) {
      await page.goto(`./#/${a}`);
      await expect(page.locator('main.page-projets :is(.panneau, article)').first()).toBeVisible();
      await page.waitForTimeout(120);
      expect(await page.evaluate(() => {
        const main = document.querySelector('main.page-projets')!, vus = [...main.querySelectorAll<HTMLElement>('button, a:not([aria-hidden]), summary')].filter((e) => e.getClientRects().length && e.checkVisibility()), nomDe = (e: Element) => `${e.textContent || e.getAttribute('aria-label')} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`;
        const barre = document.querySelector('nav.barre')!.getBoundingClientRect(), limite = barre.height ? barre.top : innerHeight, caches: string[] = [], rects = (e: Element) => { const r = [...e.getClientRects()]; return r.length ? r : [...e.children].flatMap((x) => [...x.getClientRects()]); };
        for (const e of vus) { e.scrollIntoView({ block: 'nearest' }); const r = rects(e)[0]!, la = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4); if (r.bottom > limite + 1 || !e.contains(la)) caches.push(nomDe(e)); }
        scrollTo(0, document.documentElement.scrollHeight);
        // Dans la carte d'un téléphone, ce qui dépasse défile dedans : « caches » l'a déjà vérifié.
        const bas = Math.max(...[...main.querySelectorAll('*')].filter((e) => e.getClientRects().length && e.checkVisibility() && !e.closest('.paysage-fa') && !e.matches('.defile-pr *')).map((e) => e.getBoundingClientRect().bottom));
        scrollTo(0, 0);
        return {
          deborde: document.documentElement.scrollWidth > innerWidth, finVisible: bas <= limite, caches, petits: vus.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 35; }).map(nomDe),
          coupes: [...main.querySelectorAll<HTMLElement>('h1, h2, strong, p, span, button, a')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map(nomDe),
        };
      }), `${a} ${nom}`).toEqual({ deborde: false, finVisible: true, caches: [], petits: [], coupes: [] });
    }
    // Le menu d'une carte et sa confirmation tiennent à l'écran. « Annuler » reste au-dessus de la barre.
    await page.goto('./#/projets');
    await expect(page.getByRole('article')).toHaveCount(4);
    const lignes = await page.locator('.carte-pr').evaluateAll((l) => new Set(l.map((e) => Math.round(e.getBoundingClientRect().top))).size);
    expect(lignes).toBe(width < 620 ? 1 : 2);
    if (width < 620) await unParEcran(page, height > 700);
    if (nom === 'telephone-390') {
      // Au doigt : la poignée déplace la carte, la page ne défile pas à sa place.
      await page.getByRole('button', { name: 'Afficher et ranger' }).click();
      await bouton(page, 'Réorganiser').click();
      const cdp = await contexte.newCDPSession(page), prise = page.getByRole('button', { name: 'Déplacer Trier les photos', exact: true });
      await prise.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      const d = (await prise.boundingBox())!, x = d.x + 20, y = d.y + 20, h = (await page.getByRole('article', { name: 'Trier les photos' }).boundingBox())!.height, doigt = (type: 'touchStart' | 'touchMove' | 'touchEnd', v = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - v }] });
      await doigt('touchStart');
      for (let i = 1; i <= 10; i++) await doigt('touchMove', (h * 0.9 * i) / 10);
      await doigt('touchEnd');
      await expect(TITRES(page)).toHaveText([/^Aménager/, 'Trier les photos', 'Reliure', 'Commode']);
      await photo(page, 'pr-ranger-telephone-390');
      await page.getByRole('button', { name: 'Terminer', exact: true }).click();
      await expect.poll(async () => (await fiches(page)).find((f) => f.id === id(3))?.champs.rang).toBeLessThan((await fiches(page)).find((f) => f.id === id(2))!.champs.rang as number);
    }
    const menu = page.getByRole('button', { name: 'Options, Reliure' });
    await menu.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const avant = await page.evaluate(() => scrollY);
    await menu.click();
    expect(await page.evaluate(() => scrollY)).toBe(avant);
    await boite(page).evaluate((d) => { d.scrollTop = d.scrollHeight; });
    const cadre = (await boite(page).boundingBox())!, dernier = (await bouton(page, 'Supprimer').boundingBox())!;
    expect(cadre.y).toBeGreaterThanOrEqual(0);
    expect(dernier.y + dernier.height).toBeLessThanOrEqual(height - (mobile ? 34 : 0) + 1);
    await photo(page, `pr-boite-${nom}`);
    await bouton(page, 'Supprimer').click();
    await bouton(page, 'Supprimer le projet').click();
    const annuler = page.getByRole('button', { name: 'Annuler' }), a = (await annuler.boundingBox())!, barre = await page.locator('nav.barre').boundingBox();
    expect(a.y + a.height).toBeLessThanOrEqual(barre?.y ?? height);
    await photo(page, `pr-annuler-${nom}`);
    await annuler.click();
    await expect(menu).toBeVisible();
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}

test('catégorie d’un projet : la liste s’ouvre sur tous les écrans, une catégorie écrite à la main est gardée', async ({ browser }) => {
  for (const [nom, width, height] of [['tablette-portrait', 820, 1180], ['tablette-paysage', 1180, 820], ['telephone-etroit', 360, 740], ['telephone-large', 430, 932], ['portable', 1366, 768], ['grand-ecran', 1920, 1080]] as const) {
    const { page, contexte } = await preparer([projet(1, 'Reliure', { categorie: 'Artisanat' })], browser, width, height, true);
    const categorie = boite(page).getByRole('combobox', { name: 'Catégorie', exact: true }), ecrite = boite(page).getByLabel('Catégorie à écrire');
    const lire = async () => (await fiches(page)).find((f) => f.id === id(1))!.champs.categorie;
    await options(page, 'Reliure', 'Modifier le projet');
    // Une vraie liste, sans clavier : la catégorie déjà écrite y figure.
    await expect(categorie).toHaveJSProperty('tagName', 'SELECT');
    await expect(categorie).toHaveValue('Artisanat');
    await expect(categorie.getByRole('option')).toHaveText(['Non renseigné', 'Artisanat', 'Voyage', 'Voyage et spiritualité', 'Automobile', 'Maison', 'Famille', 'Apprentissage', 'Santé', 'Création', 'Autre…']);
    await enregistrer(page);
    expect(await lire()).toBe('Artisanat');
    await options(page, 'Reliure', 'Modifier le projet');
    await categorie.selectOption('Maison');
    await categorie.scrollIntoViewIfNeeded();
    await photo(page, `categorie-${nom}`);
    await enregistrer(page);
    expect(await lire()).toBe('Maison');
    await options(page, 'Reliure', 'Modifier le projet');
    await categorie.selectOption({ label: 'Autre…' });
    await expect(ecrite).toBeFocused();
    await ecrite.fill('Papeterie');
    await photo(page, `categorie-autre-${nom}`);
    expect(await boite(page).evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
    await enregistrer(page);
    expect(await lire()).toBe('Papeterie');
    await options(page, 'Reliure', 'Modifier le projet');
    await categorie.selectOption('');
    await enregistrer(page);
    expect(await lire()).toBeNull();
    await contexte.close();
  }
});
