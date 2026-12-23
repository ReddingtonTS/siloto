import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { commencer, photo } from './sans-compte.ts';

/** Le vrai livre et son inventaire sont personnels et ne sont pas dans le dépôt : COURS_PDF et COURS_INVENTAIRE lancent cet essai. */
const PDF = process.env.COURS_PDF ?? '', INVENTAIRE = process.env.COURS_INVENTAIRE ?? '', CARNET = process.env.COURS_CARNET ?? '';
test.skip(!PDF || !INVENTAIRE, 'COURS_PDF ou COURS_INVENTAIRE non fourni');

interface Source { matieres: { themes: { sous: { notions: { cle: string; nom: string }[] }[] }[] }[]; divergences: { notion: string }[]; elements: { notions: string[]; seance: number }[] }

test('le vrai inventaire : chaque notion et chaque séance, dans la page et sans débordement', async ({ browser }) => {
  test.setTimeout(400_000);
  const { contexte, page, problemes } = await commencer(browser), inv = JSON.parse(readFileSync(INVENTAIRE, 'utf8')) as Source, notions = inv.matieres.flatMap((m) => m.themes.flatMap((t) => t.sous.flatMap((s) => s.notions)));
  await page.goto('./#/religion/cours');
  await page.getByLabel('Votre PDF').setInputFiles(PDF);
  await expect(page.locator('.integrite-livre')).toBeVisible({ timeout: 60_000 });
  await photo(page, 'cours-telephone-avant');
  await page.getByLabel("Fichier de l'inventaire").setInputFiles(INVENTAIRE);
  await expect(page.locator('.matieres-livre > li')).toHaveCount(inv.matieres.length, { timeout: 20_000 });
  if (CARNET) {
    await page.goto('./#/religion/revisions');
    await page.getByLabel('Fichier du carnet').setInputFiles(CARNET);
    await expect(page.getByLabel('Fichier du carnet')).toHaveCount(0);
  }
  const racine = './#/religion/cours/voir/sciences-islamiques/', large = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  for (const n of notions) {
    await page.goto(`${racine}notion/${n.cle}`);
    await expect(page.locator('.vue-livre > h3')).toHaveText(n.nom);
    expect(await page.locator('.elements-livre > li').count(), n.cle).toBe(inv.elements.filter((e) => e.notions.includes(n.cle)).length);
    expect(await large(), n.cle).toBe(true);
  }
  for (let s = 1; s <= 29; s++) {
    await page.goto(`${racine}seance/${s}`);
    await expect(page.locator('.vue-livre > h3')).toHaveText(new RegExp(`^Séance ${s}\\.`));
    expect(await page.locator('.elements-livre > li').count(), String(s)).toBe(inv.elements.filter((e) => e.seance === s).length);
    expect(await large(), String(s)).toBe(true);
  }
  const vues = [['themes', 'themes'], ['matiere', 'themes/2'], ['notion', `notion/${inv.divergences[0]!.notion}`], ['seances', 'seances'], ['seance', 'seance/25'], ['vocabulaire', 'vocabulaire'], ['verifier', 'verifier']] as const;
  for (const [nom, width, height] of [['telephone', 390, 844], ['tablette', 820, 1180], ['ordinateur', 1440, 900]] as const) for (const sombre of nom === 'telephone' ? [false, true] : [false]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: sombre ? 'dark' : 'light' });
    const p = (v: string) => photo(page, `cours-${nom}${sombre ? '-sombre' : ''}-${v}`);
    await page.goto('./#/religion/cours');
    await expect(page.locator('.integrite-livre')).toBeVisible();
    await p('accueil');
    for (const [v, adresse] of vues) {
      await page.goto(racine + adresse);
      if (v === 'matiere' || v === 'verifier') await page.locator('.pli-livre > summary').first().click();
      expect(await large(), `${nom} ${v}`).toBe(true);
      await p(v);
      if (v === 'matiere' || v === 'verifier') await page.locator('.pli-livre > summary').first().click();
    }
    await page.goto(`${racine}themes`);
    await page.getByLabel('Chercher dans vos cours').fill('tahour');
    await expect(page.getByRole('status')).toContainText('notion');
    await p('recherche');
    await page.goto(`${racine}notion/${inv.divergences[0]!.notion}`);
    await page.locator('.elements-livre .source-livre a').first().click();
    await expect(page.locator('.feuille-livre canvas').first()).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1_200);
    await p('lecteur');
    await page.getByRole('link', { name: 'Retour à Mes cours' }).click();
    await expect(page.locator('.vue-livre > h3')).toBeVisible();
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
