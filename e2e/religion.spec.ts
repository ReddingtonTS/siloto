import { expect, test, type Page } from '@playwright/test';
import { commencer, photo } from './sans-compte.ts';

const LE = '2026-08-10T10:00:00.000Z', id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
/** Des fiches telles que la version d'avant les enregistrait. */
const AVANT = [
  [id(1), 'mouvement', { sens: 'depense', montantCentimes: 2_000, jour: '2026-08-10', libelle: 'Ancien don', don: 'sadaqa', creeLe: LE }],
  [id(2), 'dhikr', { nom: 'Mon invocation', texte: 'Le matin', compte: 3, source: 'Mon livre, page 12', creeLe: LE }],
  [id(3), 'dhikrJour', { dhikr: id(2), jour: '2026-08-10', compte: 3 }],
  [id(4), 'carte', { matiere: 'tajwid', question: 'Ancienne question', reponse: 'Ancienne réponse', source: 'Ancienne source', boite: 2, prochaine: '2026-08-12', creeLe: LE }],
  ['00000000-0000-8000-8004-000000000001', 'reglageAccueil', { blocs: ['jour'], raccourcis: ['adhkar', 'depense'] }],
] as const;
const lireBase = (page: Page) => page.evaluate(() => new Promise<{ id: string; champs: unknown }[]>((fini, rate) => {
  const o = indexedDB.open('siloto');
  o.onerror = () => rate(o.error);
  o.onsuccess = () => { const r = o.result.transaction('fiches').objectStore('fiches').getAll(); r.onsuccess = () => { o.result.close(); fini(r.result); }; };
}));

test('cinq rubriques, dons dans Finances, et rien de perdu', async ({ browser }) => {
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
  await page.getByRole('link', { name: /Vos dons et le calcul de la zakat/ }).click();
  await expect(page.getByRole('heading', { name: 'Dons et zakat', level: 1 })).toBeVisible();
  await page.goto('./#/religion/adhkar');
  const parties = page.getByRole('group', { name: 'Parties de Religion' }).getByRole('link');
  await expect(parties).toHaveText(['Lecture', 'Mémorisation', 'Jeûnes', 'Mes cours', 'Révisions']);
  await expect(parties.first()).toHaveAttribute('aria-current', 'page');

  // Un ancien réglage d'accueil reste lisible, sans raccourci mort.
  await page.goto('./#/ensemble');
  const rapides = page.getByRole('region', { name: 'Accès rapides' });
  await expect(rapides.getByRole('link')).toHaveText(['Une dépense']);

  // L'invocation personnelle se retrouve par la recherche et s'exporte.
  await page.goto('./#/recherche');
  await page.getByLabel('Rechercher partout').fill('invocation');
  await page.getByRole('link', { name: /Mon invocation/ }).click();
  const fichier = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Invocations' }).click();
  expect((await fichier).suggestedFilename()).toMatch(/^siloto-invocations/);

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
  await page.getByRole('region', { name: 'Mes cours' }).getByRole('button', { name: /Mon premier cours/ }).click();
  await photo(page, 'r2-cours');
  await boite.getByRole('button', { name: 'Ajouter une question' }).click();
  await expect(boite.getByLabel('Cours')).toHaveValue(/.+/);
  await expect(boite.getByLabel('Source')).toHaveValue('Mon livre, page 3');
  await boite.getByLabel('Question').fill('Nouvelle question');
  await boite.getByLabel('Réponse').fill('Nouvelle réponse');
  await enregistrer();
  await page.getByRole('link', { name: 'Révisions' }).click();
  const cartes = page.getByRole('region', { name: 'Vos cartes' });
  await expect(cartes.getByRole('article')).toHaveCount(2);
  await photo(page, 'r3-revisions');
  await cartes.getByRole('button', { name: 'Mon premier cours', exact: true }).click();
  await expect(cartes.getByRole('article')).toHaveCount(1);
  await expect(cartes.getByRole('article')).toContainText('Nouvelle question');

  // Supprimer le cours garde sa question.
  await page.getByRole('link', { name: 'Mes cours' }).click();
  await page.getByRole('region', { name: 'Mes cours' }).getByRole('button', { name: /Mon premier cours/ }).click();
  await boite.getByRole('button', { name: 'Modifier' }).click();
  await boite.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('link', { name: 'Révisions' }).click();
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
