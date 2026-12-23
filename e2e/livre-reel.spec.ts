import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { chercher, type IndexOuvrage } from '../src/partage/ouvrage.ts';
import { commencer, photo } from './sans-compte.ts';

/** Le vrai livre est personnel et n'est pas dans le dépôt : COURS_PDF=chemin/du/livre.pdf lance ces essais. */
const PDF = process.env.COURS_PDF ?? '';
test.skip(!PDF, 'COURS_PDF non fourni');

test('le vrai livre : intégrité, 29 séances, correspondance des pages, thèmes, reprise', async ({ browser }) => {
  test.setTimeout(300_000);
  const { contexte, page, problemes } = await commencer(browser), original = readFileSync(PDF);
  await page.goto('./#/religion/cours');
  // Un seul octet différent : refusé.
  const abime = Buffer.from(original); abime[abime.length - 20]! ^= 1;
  await page.getByLabel('Votre PDF').setInputFiles({ name: 'livre.pdf', mimeType: 'application/pdf', buffer: abime });
  await expect(page.getByRole('alert')).toContainText("n'est pas identique au livre attendu");
  await photo(page, 'livre-refus');
  await page.getByLabel('Votre PDF').setInputFiles({ name: 'livre.pdf', mimeType: 'application/pdf', buffer: original });
  const livre = page.getByRole('region', { name: 'Livre de cours' });
  await expect(livre.getByText("Identique à l'original")).toBeVisible({ timeout: 60_000 });
  await expect(livre).toContainText('29 séances, 80 pages');
  await expect(livre.getByRole('button', { name: /Contenu de la séance/ })).toHaveCount(29);

  const attente = page.waitForEvent('download');
  await livre.getByRole('button', { name: "PDF d'origine" }).click();
  expect(createHash('sha256').update(readFileSync(await (await attente).path())).digest('hex')).toBe(createHash('sha256').update(original).digest('hex'));

  const index = await page.evaluate(() => new Promise<unknown>((ok) => { const o = indexedDB.open('siloto'); o.onsuccess = () => { const r = o.result.transaction('ouvrages').objectStore('ouvrages').getAll(); r.onsuccess = () => { o.result.close(); ok((r.result[0] as { index: unknown }).index); }; }; })) as IndexOuvrage;
  if (process.env.COURS_INDEX) writeFileSync(process.env.COURS_INDEX, JSON.stringify(index));

  // Chaque séance s'ouvre à sa page, et la page affichée porte bien son titre à la hauteur annoncée.
  await page.setViewportSize({ width: 1440, height: 900 });
  const plat = (t: string) => t.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const ecrit = async (l: { page: number; haut: number }, debut: string) => {
    await page.goto(`./#/religion/cours/sciences-islamiques/${l.page}/${Math.round(l.haut * 1000)}`);
    const feuille = page.locator(`[data-page="${l.page}"]`);
    await expect.poll(() => feuille.evaluate((f, haut) => {
      const h = f.getBoundingClientRect();
      return [...f.querySelectorAll('.texte-livre span')].filter((s) => { const r = s.getBoundingClientRect(), bas = (r.bottom - h.top) / h.height; return bas > haut - 0.012 && bas < haut + 0.016; }).map((s) => s.textContent).join('');
    }, l.haut).then(plat), { message: `${debut} p. ${l.page}`, timeout: 15_000 }).toContain(plat(debut).slice(0, 14));
  };
  for (const s of index.seances) await ecrit(s, `Chapitre ${s.n}. Séance ${s.n}`);
  // Tous les sous-chapitres, sections et définitions sont contrôlés dans le texte de la page ; un sur dix l'est aussi à l'écran.
  const elements = index.seances.flatMap((s) => [...s.sousChapitres.map((x) => ({ ...x, t: x.nom })), ...s.sections.map((x) => ({ ...x, t: x.nom })), ...s.definitions.map((x) => ({ ...x, t: x.terme }))]);
  for (const e of elements) {
    const debut = plat(e.t).slice(0, 8), suite = index.textes[e.page - 1]!.filter((l) => l.haut >= e.haut - 0.001).slice(0, 8).map((l) => plat(l.t)).join('');
    // Un terme coupé en bas de page finit en haut de la suivante.
    expect(suite.includes(debut) || (e.haut > 0.94 && suite.startsWith(debut.slice(0, 4))), `${e.t} p. ${e.page}`).toBe(true);
  }
  // Le glossaire imprimé et les définitions relevées dans les séances contiennent exactement les mêmes termes.
  const termes = (l: { terme: string }[]) => [...new Set(l.map((d) => plat(d.terme.normalize('NFD').replace(/\p{Diacritic}/gu, ''))))].sort();
  expect(termes(index.seances.flatMap((s) => s.definitions))).toEqual(termes(index.glossaire));
  for (const e of elements.filter((_, i) => i % 10 === 0)) await ecrit(e, e.t.slice(0, 5));
  console.log(`${elements.length} éléments contrôlés, ${index.glossaire.length} entrées de glossaire, ${chercher(index, 'eau').length} passages pour « eau »`);

  for (const [nom, width, height] of [['telephone', 390, 844], ['tablette', 820, 1180], ['ordinateur', 1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./#/religion/cours');
    await expect(livre.getByText("Identique à l'original")).toBeVisible();
    await photo(page, `livre-biblio-${nom}`);
    await livre.getByRole('button', { name: 'Thèmes' }).click();
    await livre.getByText('Purification (Tahara)', { exact: true }).click();
    await livre.getByText('Purification (Tahara)', { exact: true }).scrollIntoViewIfNeeded();
    await photo(page, `livre-themes-${nom}`);
    await livre.getByRole('button', { name: 'Recherche' }).click();
    await livre.getByLabel('Chercher dans le livre').fill('bidah');
    await livre.getByLabel('Chercher dans le livre').scrollIntoViewIfNeeded();
    await photo(page, `livre-recherche-${nom}`);
    await page.goto('./#/religion/cours/sciences-islamiques/14/300');
    await page.waitForTimeout(1500);
    await photo(page, `livre-lecture-${nom}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), nom).toBe(true);
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
