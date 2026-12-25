import { chromium, expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chercher, type IndexOuvrage } from '../src/partage/ouvrage.ts';
import { commencer, photo } from './sans-compte.ts';
import { deplier } from './navigation.ts';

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

  // Aucun morceau du PDF ne manque à la recherche, sauf l'en-tête et le pied que l'impression répète sur chaque page.
  expect(index.signalements.join(' ')).not.toContain('à vérifier');
  const lettres = (t: string) => t.replace(/[^\p{L}\p{N}]/gu, ''), partout = index.textes.map((l) => lettres(l.map((x) => x.t).join('')));
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'), doc = await getDocument({ data: new Uint8Array(original), verbosity: 0 }).promise;
  const absents: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items.flatMap((i) => ('str' in i && lettres(i.str) ? [{ t: i.str, y: i.transform[5] as number, corps: Math.hypot(i.transform[2], i.transform[3]) }] : []));
    const corps = items.filter((i) => !(i.corps < 8.3 && (i.y < 27 || i.y > 815))), haut = Math.max(...corps.map((i) => i.y)), bas = Math.min(...corps.map((i) => i.y));
    for (const i of corps) {
      // Un débris de ligne coupée se retrouve lettre à lettre dans la ligne entière, sur cette page ou sa voisine.
      const bord = i.y > haut - 1 || i.y < bas + 1, ou = bord ? [partout[n - 2], partout[n - 1], partout[n]].filter((x) => x !== undefined) : [partout[n - 1]!];
      const debris = (page: string) => { const cible = lettres(i.t); return new RegExp([...cible].join('.{0,3}?'), 'u').test(page); };
      if (!ou.some((x) => x.includes(lettres(i.t)) || (bord && debris(x)))) absents.push(`p. ${n} : ${i.t}`);
    }
  }
  expect(absents).toEqual([]);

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

/** Tout ce qui compte pour comparer deux appareils : octets du PDF, index et dernière lecture. */
const etat = (page: Page) => page.evaluate(async () => {
  const lire = (t: string) => new Promise<Record<string, unknown>[]>((ok) => { const o = indexedDB.open('siloto'); o.onsuccess = () => { const r = o.result.transaction(t).objectStore(t).getAll(); r.onsuccess = () => { o.result.close(); ok(r.result as Record<string, unknown>[]); }; }; });
  const sha = async (b: BufferSource) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const [livre] = await lire('ouvrages'), lecture = (await lire('fiches')).find((f) => f.type === 'lectureOuvrage');
  const trier = (v: unknown): unknown => (Array.isArray(v) ? v.map(trier) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, trier(x)])) : v);
  return { pdf: await sha(livre!.octets as ArrayBuffer), index: await sha(new TextEncoder().encode(JSON.stringify(trier(livre!.index)))), page: (lecture?.champs as { page: number } | undefined)?.page };
});

test('le vrai livre : copie chiffrée, autre appareil, navigateur fermé et hors ligne', async ({}, info) => {
  const original = readFileSync(PDF), sha = createHash('sha256').update(original).digest('hex'), phrase = 'quatre mots sans lien';
  // Dossier au nom court et sans accent : sinon, Chromium n'ouvre ni sa base ni le fichier choisi.
  const dossier = mkdtempSync(join(tmpdir(), 'siloto-')), fichier = join(dossier, 'copie.json');
  // Deux profils de navigateur séparés, gardés sur le disque : deux appareils, que l'on peut vraiment fermer.
  const demarrer = async (nom: string) => { const c = await chromium.launchPersistentContext(join(dossier, nom), { ...info.project.use.launchOptions, baseURL: info.project.use.baseURL!, locale: 'fr-FR', viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true }); return { c, p: c.pages()[0] ?? (await c.newPage()) }; };
  let a = await demarrer('appareil-a');
  await a.p.goto('./');
  await a.p.getByLabel('Votre prénom').fill('Camille');
  await a.p.getByRole('button', { name: 'Commencer' }).click();
  await a.p.goto('./#/religion/cours');
  await a.p.getByLabel('Votre PDF').setInputFiles(PDF);
  await expect(a.p.locator('.integrite-livre')).toBeVisible({ timeout: 60_000 });
  await a.p.goto('./#/religion/cours/sciences-islamiques/47/266');
  await expect.poll(async () => (await etat(a.p)).page).toBe(47);
  const depart = await etat(a.p);
  expect(depart.pdf).toBe(sha);

  await a.p.goto('./#/reglages');
  await deplier(a.p, 'Faire une copie');
  await a.p.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
  await a.p.getByLabel('La même phrase, encore une fois').fill(phrase);
  const attente = a.p.waitForEvent('download');
  await a.p.getByRole('button', { name: 'Créer la copie' }).click();
  await (await attente).saveAs(fichier);
  // Rien du livre n'est lisible dans le fichier.
  const copie = readFileSync(fichier, 'latin1');
  for (const clair of ['%PDF', original.subarray(0, 60).toString('base64'), 'qullah', 'sciences-islamiques', sha]) expect(copie.includes(clair), clair.slice(0, 12)).toBe(false);

  let b = await demarrer('appareil-b');
  await b.p.goto('./');
  await b.p.getByRole('button', { name: "J'ai déjà une copie" }).click();
  await b.p.getByLabel('Fichier de copie').setInputFiles(fichier);
  await b.p.getByLabel('Phrase secrète de la copie').fill(phrase);
  await b.p.getByRole('button', { name: 'Reprendre cette copie' }).click();
  await expect(b.p.getByRole('heading', { name: /Camille/ })).toBeVisible();
  // Avant d'ouvrir Mes cours : l'index vient de la copie, il n'a pas été refait.
  expect(await etat(b.p)).toEqual(depart);
  for (const x of [a, b]) await x.p.evaluate(async () => { await navigator.serviceWorker.ready; });

  // Navigateurs entièrement fermés, puis rouverts sans réseau.
  for (const nom of ['appareil-a', 'appareil-b']) {
    await (nom === 'appareil-a' ? a : b).c.close();
    const x = await demarrer(nom);
    await x.c.setOffline(true);
    await x.p.goto('./#/religion/cours');
    await expect(x.p.locator('.integrite-livre'), nom).toBeVisible();
    await expect(x.p.getByText('Dernière lecture : page 47')).toBeVisible();
    expect(await etat(x.p), nom).toEqual(depart);
    await x.p.getByRole('link', { name: 'Reprendre la lecture' }).click();
    await expect(x.p.locator('[data-page="47"] .texte-livre')).toContainText('qullahs');
    const telecharge = x.p.waitForEvent('download');
    await x.p.getByRole('button', { name: "Télécharger le PDF d'origine" }).click();
    expect(createHash('sha256').update(readFileSync(await (await telecharge).path())).digest('hex'), nom).toBe(sha);

    // La divergence se lit dans la marge et dans les définitions, avec un lien vers chaque passage.
    await x.p.getByRole('button', { name: 'Divergence entre les séances 21 et 25' }).first().click();
    const boite = x.p.getByRole('dialog');
    await photo(x.p, `livre-divergence-${nom}`);
    await boite.getByRole('link', { name: /séance 25/ }).click();
    await expect(x.p.getByLabel('Aller à la page')).toHaveValue('55');
    const cote = x.p.getByRole('complementary');
    await cote.getByRole('button', { name: 'Définitions', exact: true }).click();
    await cote.getByLabel('Filtrer la liste').fill('qul');
    await expect(cote.getByRole('note')).toHaveCount(2);
    await photo(x.p, `livre-divergence-liste-${nom}`);
    await x.c.close();
  }
});
