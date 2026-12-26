import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { aller, deplier } from './navigation.ts';
import { commencer, photo } from './sans-compte.ts';

const jour = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv', { timeZone: 'Europe/Paris' }); };
const id = (j: string) => `${j.replaceAll('-', '')}-0000-8000-8000-000000000004`;
/** Des fiches telles que l'ancien espace Corps les enregistrait. */
const AVANT = [
  { jour: jour(-40), poidsG: 72_400, tailleMm: 850, sommeilMin: 450, recuperation: '4', note: 'Après le voyage' },
  { jour: jour(-12), poidsG: 71_300 },
  { jour: jour(0), poidsG: null, sommeilMin: 435 },
];

const lire = (page: Page) => page.evaluate(() => new Promise<{ id: string; champs: Record<string, unknown> }[]>((fini, rate) => {
  const o = indexedDB.open('siloto');
  o.onerror = () => rate(o.error);
  o.onsuccess = () => { const r = o.result.transaction('fiches').objectStore('fiches').getAll(); r.onsuccess = () => { o.result.close(); fini(r.result.filter((f: { type: string }) => f.type === 'mesure')); }; };
}));
const fiche = async (page: Page, j: string) => (await lire(page)).filter((f) => f.id === id(j)).map((f) => f.champs);

test('suivi du poids dans Sport : historique, graphique, et rien de perdu', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser), boite = page.getByRole('dialog');
  const suivi = page.getByRole('region', { name: 'Évolution du poids' }), poids = page.getByRole('list', { name: 'Poids notés' }).getByRole('listitem');
  await expect(page.getByRole('main')).toBeVisible();
  await aller(page, 'Sport');
  await expect(suivi).toContainText('Aucun poids noté pour le moment.');
  await page.evaluate(({ l, le }) => new Promise<void>((fini, rate) => {
    const o = indexedDB.open('siloto');
    o.onerror = () => rate(o.error);
    o.onsuccess = () => {
      const t = o.result.transaction('fiches', 'readwrite');
      for (const [i, champs] of l) t.objectStore('fiches').put({ id: i, type: 'mesure', champs, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: le });
      t.oncomplete = () => { o.result.close(); fini(); };
    };
  }), { l: AVANT.map((m) => [id(m.jour), m] as const), le: `${jour(0)}T06:00:00.000Z` });

  await test.step('une ancienne adresse mène à Sport, où les anciens poids sont là', async () => {
    await page.goto('./#/corps');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Sport', level: 1 })).toBeVisible();
    await page.getByRole('region', { name: 'Rubriques de Sport' }).getByRole('link', { name: 'Mon poids' }).click();
    await expect(poids).toHaveCount(2);
    await expect(poids.first()).toContainText('71,3 kg');
    await expect(suivi.getByRole('img', { name: 'Évolution, de 72,4 kg à 71,3 kg' })).toBeVisible();
    for (const t of [/sommeil/i, /taille/i, /récupération/i]) await expect(page.getByRole('main').getByText(t)).toHaveCount(0);
  });

  // L'historique montre les pesées qui entrent à l'écran : une tablette droite les montre toutes les quatre.
  await page.setViewportSize({ width: 820, height: 1180 });
  await test.step('ajouter, corriger, retirer puis rétablir', async () => {
    await page.getByRole('button', { name: 'Ajouter une pesée' }).click();
    await boite.getByLabel('Poids en kg').fill('0');
    await boite.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(boite.getByRole('alert')).toContainText('entre 1 et 500 kg');
    await boite.getByLabel('Poids en kg').fill('70,8');
    await boite.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(poids).toHaveCount(3);
    // Le sommeil noté ce jour-là dans l'ancien espace n'est pas touché.
    expect(await fiche(page, jour(0))).toEqual([AVANT[2]]);
    // La pesée a sa propre fiche.
    expect((await lire(page)).filter((f) => f.champs.jour === jour(0) && f.champs.poidsG === 70_800)).toHaveLength(1);

    await page.getByRole('button', { name: 'Ajouter une pesée' }).click();
    await boite.getByLabel('Date de la pesée').fill(jour(-12));
    await expect(boite.getByRole('status')).toContainText('Déjà noté ce jour : 71,3 kg');
    await boite.getByLabel('Date de la pesée').fill(jour(-5));
    await expect(boite.getByRole('status')).toHaveCount(0);
    await boite.getByLabel('Poids en kg').fill('71');
    await boite.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(poids).toHaveCount(4);

    await poids.last().getByRole('button').click();
    await expect(boite.getByLabel('Poids en kg')).toHaveValue('72,4');
    await boite.getByLabel('Poids en kg').fill('72,5');
    await boite.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(poids.last()).toContainText('72,5 kg');
    expect(await fiche(page, jour(-40))).toEqual([{ ...AVANT[0], poidsG: 72_500 }]);

    await poids.last().getByRole('button').click();
    await boite.getByRole('button', { name: 'Supprimer cette pesée' }).click();
    await expect(poids).toHaveCount(3);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(poids).toHaveCount(4);
    expect(await fiche(page, jour(-40))).toEqual([{ ...AVANT[0], poidsG: 72_500 }]);
    await suivi.scrollIntoViewIfNeeded();
    await photo(page, 'p1-sport');
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await test.step("l'espace Corps a quitté les menus", async () => {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const p of ['', 'plus', 'recherche', 'sport']) {
        await page.goto(`./#/${p}`);
        await page.getByRole('main').waitFor();
        await expect(page.getByRole('link', { name: /^Corps/ }), p).toHaveCount(0);
        await expect(page.locator('a[href="#/corps"]'), p).toHaveCount(0);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
  });

  await test.step('les bilans gardent le poids et le sommeil déjà notés', async () => {
    await aller(page, 'Bilans');
    await page.getByRole('button', { name: 'Jour', exact: true }).click();
    const theme = page.getByRole('region', { name: 'Sport et poids' });
    await expect(theme).toContainText('70,8 kg');
    await expect(theme).toContainText('7 h 15 en moyenne');
    await page.getByRole('button', { name: 'Période précédente' }).click();
    await expect(theme.getByText('Poids', { exact: true })).toBeVisible();
    await expect(theme.getByText('Sommeil', { exact: true })).toHaveCount(0);
  });

  await test.step("l'archive et le tableau", async () => {
    await aller(page, 'Réglages');
    await deplier(page, 'Tableau pour Excel');
    const texte = async (nom: string) => { const attente = page.waitForEvent('download'); await page.getByRole('button', { name: nom, exact: true }).click(); return readFileSync(await (await attente).path(), 'utf8'); };
    const tableau = await texte('Poids');
    expect(tableau).toContain('"72500"');
    expect(tableau).not.toContain('sommeilMin');
    const archive = page.getByRole('group', { name: 'Archive des anciennes rubriques' });
    await archive.getByText('Archive des anciennes rubriques').click();
    await expect(archive).toContainText('sommeil ou mensurations sur 2 jours');
    const garde = await texte("Enregistrer l'archive");
    for (const t of ['SOMMEIL ET MENSURATIONS (2)', 'Sommeil : 7 h 30', 'Tour de taille : 85 cm', 'Récupération : 4 sur 5', 'Note : Après le voyage']) expect(garde).toContain(t);
  });

  for (const [nom, width, height] of [['telephone', 360, 800], ['tablette', 820, 1180], ['ordinateur', 1536, 864]] as const) {
    await page.setViewportSize({ width, height });
    for (const p of ['sport', 'plus', 'bilans', 'reglages']) {
      await page.goto(`./#/${p}`);
      await page.getByRole('main').waitFor();
      await page.waitForTimeout(80);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${p} ${nom}`).toBe(true);
      if (process.env.PHOTOS) await page.screenshot({ path: `${process.env.PHOTOS}/p2-${p}-${nom}.png`, fullPage: true, animations: 'disabled' });
    }
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
