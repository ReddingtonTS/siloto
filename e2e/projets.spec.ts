import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { aller } from './navigation.ts';
import { ouvrir, photo } from './sans-compte.ts';

const MAINTENANT = new Date('2026-12-24T09:24:00Z'), creeLe = '2026-12-01T08:00:00.000Z';
const id = (n: number) => `7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f${String(n).padStart(4, '0')}`;
type Semee = readonly [string, string, object];
const projet = (n: number, nom: string, plus: object = {}): Semee => [id(n), 'projet', { nom, statut: 'actif', creeLe, ...plus }];
const etape = (n: number, p: number, titre: string, plus: object = {}): Semee => [id(n), 'etape', { parentId: id(p), titre, creeLe, ...plus }];
/** Données fictives. */
const FICHES: Semee[] = [
  projet(1, 'Aménager le balcon avec des plantes et une petite table', { description: 'Un coin au calme.', objectif: 'Y manger au printemps.', debut: '2026-12-01', fin: '2027-03-20', budgetCentimes: 25_000, lien: 'https://example.org/' }), projet(2, 'Reliure'), projet(3, 'Trier les photos', { fin: '2027-01-31' }), projet(4, 'Commode', { statut: 'pause', budgetCentimes: 8_000 }), projet(5, 'Couloir', { statut: 'termine' }),
  etape(10, 1, 'Mesurer', { faite: true, jour: '2026-12-05' }), etape(11, 1, 'Commander les jardinières', { jour: '2026-12-29' }), etape(12, 1, 'Installer une guirlande'), etape(13, 3, 'Supprimer les doubles'), etape(14, 5, 'Première couche', { faite: true }),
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
  await page.getByRole('heading', { name: 'Projets', level: 1 }).waitFor();
  return r;
}

test('projets, étapes, planning et sauvegarde', async ({ browser }, info) => {
  const { contexte, page, problemes } = await preparer(FICHES, browser, 820, 1180), carte = (nom: string) => page.getByRole('article', { name: nom });

  await test.step('la liste dit où en est chaque projet, sans rien inventer', async () => {
    await expect(region(page, 'En cours').getByRole('article')).toHaveText([/Aménager.*1 sur 3 étapes.*33 %.*Prochaine étape.*Commander les jardinières.*Mar\. 29 déc\..*Sam\. 20 mars 2027.*250,00\s€/, /Trier les photos.*0 sur 1 étape.*0 %/, /Reliure.*Aucune étape notée/]);
    await expect(carte('Reliure')).not.toContainText('%');
    await expect(region(page, 'En pause')).toContainText('Commode');
    await expect(carte('Couloir')).toHaveCount(0);
    await region(page, 'Terminés').getByText('Terminés (1)').click();
    await expect(carte('Couloir')).toContainText('100 %');
  });

  await test.step('cocher la prochaine étape fait avancer, ici et dans le Planning', async () => {
    const balcon = page.getByRole('article', { name: /^Aménager/ });
    await aller(page, 'Planning');
    await expect(region(page, 'À venir')).toContainText('Commander les jardinières');
    await page.goto('./#/projets');
    await balcon.getByRole('checkbox', { name: 'Commander les jardinières' }).click();
    await expect(balcon).toContainText('66 %');
    await expect(balcon).toContainText('Installer une guirlande');
    await aller(page, 'Planning');
    await expect(region(page, 'À venir')).not.toContainText('Commander les jardinières');
    await page.goto('./#/projets');
  });

  const etapes = region(page, 'Étapes'), fiche = region(page, 'Le projet');
  await test.step('créer avec le seul nom, puis écrire ses étapes à la suite', async () => {
    const avant = (await fiches(page)).length;
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await boite(page).getByLabel('Nom du projet').fill('Potager');
    await enregistrer(page);
    await carte('Potager').getByRole('link', { name: 'Voir le projet Potager' }).click();
    const champ = etapes.getByLabel('Nouvelle étape');
    await champ.fill('   ');
    await champ.press('Enter');
    await champ.fill('Semer');
    await champ.press('Enter');
    await expect(champ).toHaveValue('');
    await expect(champ).toBeFocused();
    await champ.fill('Bêcher');
    await etapes.getByLabel('Date, facultative').fill('2026-12-26');
    await etapes.getByRole('button', { name: "Ajouter l'étape" }).click();
    // L'étape datée passe devant.
    await expect(etapes.getByRole('listitem')).toHaveText([/Bêcher.*Sam\. 26 déc\./, /Semer/]);
    expect((await fiches(page)).length).toBe(avant + 3);
  });

  await test.step('modifier, faire, défaire et supprimer une étape', async () => {
    await etapes.getByRole('button', { name: "Modifier l'étape Semer" }).click();
    await boite(page).getByLabel('Étape').fill('Semer les radis');
    await enregistrer(page);
    await etapes.getByRole('checkbox', { name: 'Semer les radis' }).click();
    await etapes.getByText('Étapes faites (1)').click();
    await etapes.getByRole('checkbox', { name: 'Semer les radis' }).click();
    await expect(etapes).toContainText('0 sur 2 étapes');
    await etapes.getByRole('button', { name: "Modifier l'étape Semer les radis" }).click();
    await bouton(page, 'Supprimer').click();
    await expect(etapes).toContainText('0 sur 1 étape');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(etapes).toContainText('0 sur 2 étapes');
  });

  await test.step('mettre en pause, reprendre, terminer, rouvrir', async () => {
    for (const [action, etat] of [['Mettre en pause', 'En pause'], ['Reprendre', 'En cours'], ['Marquer comme terminé', 'Terminé'], ['Rouvrir le projet', 'En cours']] as const) {
      await fiche.getByRole('button', { name: action }).click();
      await expect(fiche.getByRole('definition').first()).toHaveText(etat);
    }
    // Terminer un projet ne coche pas ses étapes à la place de la personne.
    await expect(etapes).toContainText('0 sur 2 étapes');
  });

  await test.step('supprimer le projet, puis revenir en arrière', async () => {
    await fiche.getByRole('button', { name: 'Modifier ou supprimer' }).click();
    await bouton(page, 'Supprimer').click();
    await expect(page.getByRole('heading', { name: 'Projets', level: 1 })).toBeVisible();
    await expect(carte('Potager')).toHaveCount(0);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(etapes).toContainText('Bêcher');
    await page.getByRole('link', { name: 'Revenir aux projets' }).click();
    expect((await fiches(page)).filter((f) => f.type === 'mouvement')).toEqual([]);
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
    await p.goto('./#/projets/' + id(1));
    await expect(region(p, 'Étapes')).toContainText('Commander les jardinières');
    expect(autre.problemes).toEqual([]);
    await autre.contexte.close();
  });
  expect(problemes.filter((p) => !/ERR_INTERNET_DISCONNECTED/.test(p))).toEqual([]);
  await contexte.close();
});

for (const [nom, width, height] of [['telephone-320', 320, 568], ['telephone-360', 360, 640], ['telephone-390', 390, 844], ['telephone-430', 430, 932], ['telephone-paysage', 844, 390], ['tablette-portrait', 820, 1180], ['tablette-paysage', 1180, 820], ['portable', 1366, 768], ['grand-ecran', 1920, 1080]] as const) {
  test(`Projets, écran simulé ${nom}`, async ({ browser }) => {
    const { contexte, page, problemes } = await preparer(FICHES, browser, width, height, nom !== 'portable'), mobile = nom.startsWith('telephone');
    if (mobile) await (await contexte.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } });
    // La barre se mesure à l'ouverture : sur un vrai téléphone, la zone de sécurité est déjà là.
    await page.reload();
    for (const a of ['projets', `projets/${id(1)}`]) {
      await page.goto(`./#/${a}`);
      await expect(page.locator('main.page-projets .panneau').first()).toBeVisible();
      await page.waitForTimeout(120);
      expect(await page.evaluate(() => {
        const main = document.querySelector('main.page-projets')!, vus = [...main.querySelectorAll<HTMLElement>('button, a, summary')].filter((e) => e.getClientRects().length && e.checkVisibility()), nomDe = (e: Element) => `${e.textContent || e.getAttribute('aria-label')} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`;
        const barre = document.querySelector('nav.barre')!.getBoundingClientRect(), limite = barre.height ? barre.top : innerHeight, caches: string[] = [], rects = (e: Element) => { const r = [...e.getClientRects()]; return r.length ? r : [...e.children].flatMap((x) => [...x.getClientRects()]); };
        for (const e of vus) { e.scrollIntoView({ block: 'nearest' }); const r = rects(e)[0]!, la = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4); if (r.bottom > limite + 1 || !e.contains(la)) caches.push(nomDe(e)); }
        scrollTo(0, document.documentElement.scrollHeight);
        const bas = Math.max(...[...main.querySelectorAll('*')].filter((e) => e.getClientRects().length && e.checkVisibility() && !e.closest('.paysage-fa')).map((e) => e.getBoundingClientRect().bottom));
        scrollTo(0, 0);
        return {
          deborde: document.documentElement.scrollWidth > innerWidth, finVisible: bas <= limite, caches, petits: vus.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 35; }).map(nomDe),
          coupes: [...main.querySelectorAll<HTMLElement>('h1, h2, strong, p, span, button, a')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map(nomDe),
        };
      }), `${a} ${nom}`).toEqual({ deborde: false, finVisible: true, caches: [], petits: [], coupes: [] });
    }
    // Une boîte s'ouvre sur place, tient à l'écran et son dernier bouton s'atteint. « Annuler » reste au-dessus de la barre.
    await page.goto('./#/projets');
    const reliure = page.getByRole('button', { name: 'Modifier Reliure' });
    await reliure.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const avant = await page.evaluate(() => scrollY);
    await reliure.click();
    expect(await page.evaluate(() => scrollY)).toBe(avant);
    await boite(page).evaluate((d) => { d.scrollTop = d.scrollHeight; });
    const cadre = (await boite(page).boundingBox())!, dernier = (await bouton(page, 'Supprimer').boundingBox())!;
    expect(cadre.y).toBeGreaterThanOrEqual(0);
    expect(dernier.y + dernier.height).toBeLessThanOrEqual(height - (mobile ? 34 : 0) + 1);
    await photo(page, `pr-boite-${nom}`);
    await bouton(page, 'Supprimer').click();
    const annuler = page.getByRole('button', { name: 'Annuler' }), a = (await annuler.boundingBox())!, barre = await page.locator('nav.barre').boundingBox();
    expect(a.y + a.height).toBeLessThanOrEqual(barre?.y ?? height);
    await photo(page, `pr-annuler-${nom}`);
    await annuler.click();
    await expect(reliure).toBeVisible();
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}
