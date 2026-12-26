import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { commencer, photo } from './sans-compte.ts';
import { deplier, rubrique } from './navigation.ts';

const LE = '2026-08-10T10:00:00.000Z', id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
/** Première invocation que l'ancienne rubrique Adhkar proposait. */
const PROPOSEE = '00000000-0000-8000-8002-000000000001';
/** Des fiches telles que la version d'avant les enregistrait. */
const AVANT = [
  [id(1), 'mouvement', { sens: 'depense', montantCentimes: 2_000, jour: '2026-08-10', libelle: 'Ancien don', don: 'sadaqa', creeLe: LE }],
  [id(2), 'dhikr', { nom: 'Mon invocation', texte: 'Le matin', compte: 3, source: 'Mon livre, page 12', creeLe: LE }],
  [id(3), 'dhikrJour', { dhikr: id(2), jour: '2026-08-10', compte: 3 }],
  [id(5), 'dhikrJour', { dhikr: PROPOSEE, jour: '2026-08-11', compte: 33 }],
  [id(4), 'carte', { matiere: 'tajwid', question: 'Ancienne question', reponse: 'Ancienne réponse', source: 'Ancienne source', boite: 2, prochaine: '2026-08-12', creeLe: LE }],
  ['00000000-0000-8000-8004-000000000001', 'reglageAccueil', { blocs: ['jour'], raccourcis: ['adhkar', 'depense'] }],
] as const;
const lireBase = (page: Page) => page.evaluate(() => new Promise<{ id: string; champs: unknown }[]>((fini, rate) => {
  const o = indexedDB.open('siloto');
  o.onerror = () => rate(o.error);
  o.onsuccess = () => { const r = o.result.transaction('fiches').objectStore('fiches').getAll(); r.onsuccess = () => { o.result.close(); fini(r.result); }; };
}));

test('six rubriques, dons dans Finances, et rien de perdu', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(({ l, le }) => new Promise<void>((fini, rate) => {
    const o = indexedDB.open('siloto');
    o.onerror = () => rate(o.error);
    o.onsuccess = () => {
      const t = o.result.transaction('fiches', 'readwrite');
      for (const [i, type, champs] of l) t.objectStore('fiches').put({ id: i, type, champs, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: le });
      t.oncomplete = () => { o.result.close(); fini(); };
    };
  }), { l: AVANT, le: LE });

  // Les anciennes adresses mènent au bon endroit.
  await page.goto('./#/religion/dons');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dons et zakat', level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Dons', exact: true })).toContainText('Ancien don');
  await photo(page, 'r1-dons');
  await page.getByRole('link', { name: 'Finances', exact: true }).first().click();
  await page.getByRole('link', { name: 'Plus', exact: true }).click();
  await page.getByRole('main').getByRole('link', { name: /Dons et zakat/ }).click();
  await expect(page.getByRole('heading', { name: 'Dons et zakat', level: 1 })).toBeVisible();
  await page.goto('./#/religion/adhkar');
  await page.getByRole('button', { name: 'Lecture', exact: true }).click();
  const parties = page.getByRole('dialog').getByRole('group', { name: 'Parties de Religion' }).getByRole('link');
  await expect(parties).toHaveText(['Lecture', 'Mémorisation', 'Jeûnes', 'Mes cours', 'Révisions', 'Ma bibliothèque']);
  await expect(parties.first()).toHaveAttribute('aria-current', 'page');

  // Adhkar : aucun accès ni lien nulle part. Ses anciennes fiches se récupèrent seulement par l'archive des Réglages.
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const p of ['', 'plus', 'religion/coran', 'religion/memorisation', 'religion/jeunes', 'religion/cours', 'religion/revisions', 'religion/bibliotheque', 'calendrier', 'bilans', 'recherche', 'reglages']) {
      await page.goto(`./#/${p}`);
      await page.getByRole('main').waitFor();
      await page.waitForTimeout(80);
      await expect(page.locator('a[href*="adhkar"]'), p).toHaveCount(0);
      await expect(page.getByText(/adhkar|invocation/i).filter({ visible: true }), p).toHaveCount(0);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/recherche');
  await page.getByLabel('Rechercher partout').fill('invocation');
  await expect(page.getByText('Rien ne correspond.')).toBeVisible();
  await page.goto('./#/reglages');
  await deplier(page, 'Tableau pour Excel');
  await expect(page.getByRole('button', { name: 'Invocations' })).toHaveCount(0);
  const archive = page.getByRole('group', { name: 'Archive des anciennes rubriques' });
  await archive.getByText('Archive des anciennes rubriques').click();
  await expect(archive).toContainText('1 invocation, 2 comptes d’invocations');
  const attente = page.waitForEvent('download');
  await archive.getByRole('button', { name: "Enregistrer l'archive" }).click();
  const texte = readFileSync(await (await attente).path(), 'utf8');
  for (const t of ['Mon invocation', 'Source : Mon livre, page 12', 'Compté le 10/08/2026 : 3', 'Subḥāna Llāh', 'Compté le 11/08/2026 : 33']) expect(texte).toContain(t);

  // Mes cours, puis une question liée, à côté des anciennes.
  const boite = page.getByRole('dialog'), enregistrer = async () => { await boite.getByRole('button', { name: 'Enregistrer' }).click(); await expect(boite).toBeHidden(); };
  await page.goto('./#/religion/cours');
  await page.getByRole('button', { name: 'Ajouter un cours' }).click();
  await boite.getByLabel('Titre').fill('Mon premier cours');
  await boite.getByLabel('Vos notes').fill('Première ligne\nDeuxième ligne');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(boite).toBeVisible();
  await boite.getByLabel('Source').fill('Mon livre, page 3');
  await enregistrer();
  await page.getByRole('region', { name: 'Mes fiches de cours' }).getByRole('button', { name: /Mon premier cours/ }).click();
  await photo(page, 'r2-cours');
  await boite.getByRole('button', { name: 'Ajouter une question' }).click();
  await expect(boite.getByLabel('Cours')).toHaveValue(/.+/);
  await expect(boite.getByLabel('Source')).toHaveValue('Mon livre, page 3');
  await boite.getByLabel('Question').fill('Nouvelle question');
  await boite.getByLabel('Réponse').fill('Nouvelle réponse');
  await enregistrer();
  await rubrique(page, 'Révisions');
  const cartes = page.getByRole('region', { name: 'Vos cartes' });
  await expect(cartes.getByRole('article')).toHaveCount(2);
  await photo(page, 'r3-revisions');
  await cartes.getByRole('combobox').selectOption({ label: 'Mon premier cours' });
  await expect(cartes.getByRole('article')).toHaveCount(1);
  await expect(cartes.getByRole('article')).toContainText('Nouvelle question');

  // Supprimer le cours garde sa question.
  await rubrique(page, 'Mes cours');
  await page.getByRole('region', { name: 'Mes fiches de cours' }).getByRole('button', { name: /Mon premier cours/ }).click();
  await boite.getByRole('button', { name: 'Modifier' }).click();
  await boite.getByRole('button', { name: 'Supprimer' }).click();
  await rubrique(page, 'Révisions');
  await expect(cartes.getByRole('article')).toHaveCount(2);

  // Aucune ancienne fiche n'a été modifiée, doublée ou retirée.
  const base = await lireBase(page);
  for (const [i, , champs] of AVANT) expect(base.filter((f) => f.id === i).map((f) => f.champs)).toEqual([champs]);
  expect(base).toHaveLength(AVANT.length + 2);

  for (const [nom, width, height] of [['telephone', 360, 800], ['tablette', 820, 1180], ['ordinateur', 1536, 864]] as const) {
    await page.setViewportSize({ width, height });
    for (const p of ['religion/cours', 'religion/revisions', 'finances', 'finances/dons']) {
      await page.goto(`./#/${p}`);
      await expect(page.getByRole('main')).toBeVisible();
      await page.waitForTimeout(80);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${p} ${nom}`).toBe(true);
      if (process.env.PHOTOS) await page.screenshot({ path: `${process.env.PHOTOS}/r4-${p.replace('/', '-')}-${nom}.png`, fullPage: true, animations: 'disabled' });
    }
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});

test('même vert et or partout : en-tête et onglets à la même place, dans les deux thèmes', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  for (const [theme, width, height] of [['clair', 820, 1180], ['sombre', 1180, 820], ['clair', 390, 844], ['sombre', 320, 640], ['clair', 1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate((t) => localStorage.setItem('siloto-theme', t), theme);
    const vues: unknown[] = [];
    for (const partie of ['coran', 'memorisation', 'jeunes', 'cours', 'revisions', 'bibliotheque']) {
      await page.goto(`./#/religion/${partie}`);
      await page.reload();
      // Sur téléphone, le titre remplace les onglets et ouvre leur liste.
      if (width < 620) await page.locator('.tete-r h1 button').click();
      await expect(page.getByRole('group', { name: 'Parties de Religion' }).locator('[aria-current=page]')).toHaveAttribute('href', `#/religion/${partie}`);
      vues.push(await page.evaluate(() => {
        const main = document.querySelector('main')!, t = main.querySelector('.tete-r h1 button')?.getBoundingClientRect(), r = main.querySelector('.parties-r')!.getBoundingClientRect(), s = getComputedStyle(main.querySelector('.parties-r a:not([aria-current])')!);
        return { fond: getComputedStyle(main.parentElement!).backgroundImage, encre: getComputedStyle(main).color, onglet: s.backgroundColor, place: [r.left, r.top, r.width, r.height, t?.left ?? 0, t?.top ?? 0, t?.height ?? 0].map(Math.round), tient: document.documentElement.scrollWidth <= innerWidth };
      }));
    }
    expect(vues[0]).toMatchObject({ fond: expect.stringContaining('rgb(4, 37, 28)'), encre: 'rgb(255, 255, 255)', tient: true });
    for (const v of vues) expect(v, `${theme}, ${width}`).toEqual(vues[0]);
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
