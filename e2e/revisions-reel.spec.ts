import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { commencer, photo } from './sans-compte.ts';

/** Le vrai livre et son carnet sont personnels et ne sont pas dans le dépôt : COURS_PDF et COURS_CARNET lancent cet essai. */
const PDF = process.env.COURS_PDF ?? '', CARNET = process.env.COURS_CARNET ?? '';
test.skip(!PDF || !CARNET, 'COURS_PDF ou COURS_CARNET non fourni');

const TAILLES = [['telephone', 390, 844], ['tablette', 820, 1180], ['ordinateur', 1440, 900]] as const;
const large = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('le vrai livre : carnet vérifié, session, divergence, absence, passage, historique', async ({ browser }) => {
  test.setTimeout(300_000);
  const { contexte, page, problemes } = await commencer(browser), carnet = JSON.parse(readFileSync(CARNET, 'utf8')) as { questions: { id: string; enonce: string; points?: string[]; sources: { seance: number; page: number; extrait: string }[] }[] };
  await page.goto('./#/religion/cours');
  await page.getByLabel('Votre PDF').setInputFiles(PDF);
  await expect(page.locator('.integrite-livre')).toBeVisible({ timeout: 60_000 });
  await page.goto('./#/religion/cours/sciences-islamiques/20/100');
  await page.waitForTimeout(900);
  await page.goto('./#/religion/revisions');
  // Un seul extrait changé : tout est refusé.
  const faux = structuredClone(carnet); faux.questions[0]!.sources[0]!.extrait += ' ajout';
  await page.getByLabel('Fichier du carnet').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(faux)) });
  await expect(page.getByRole('alert')).toContainText('1 question cite un passage introuvable');
  await page.getByLabel('Fichier du carnet').setInputFiles(CARNET);
  const preparer = page.getByRole('region', { name: 'Réviser mes cours' });
  await expect(page.getByLabel('Fichier du carnet')).toHaveCount(0);
  await expect(preparer).toContainText(/\d{3} questions, toutes rattachées/);
  console.log(await preparer.getByText(/questions, toutes/).textContent());

  // Chaque question dans une session à part, sur les trois écrans.
  const ouvrir = async (id: string) => {
    await page.evaluate((q) => new Promise<void>((ok) => {
      const s = crypto.randomUUID(), le = new Date().toISOString(), o = indexedDB.open('siloto');
      o.onsuccess = () => { const t = o.result.transaction('fiches', 'readwrite'); t.objectStore('fiches').put({ id: s, type: 'sessionRevision', champs: { ouvrage: 'sciences-islamiques', mode: 'tout', cible: null, niveau: null, questions: [q], place: 0, finieLe: null, creeLe: le }, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: le }); t.oncomplete = () => { o.result.close(); location.hash = `#/religion/revisions/session/${s}`; ok(); }; };
    }), id);
    await page.reload();
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(carnet.questions.find((q) => q.id === id)!.enonce);
  };
  for (const [nom, width, height] of TAILLES) {
    await page.setViewportSize({ width, height });
    await page.goto('./#/religion/revisions');
    await expect(preparer).toBeVisible();
    await page.evaluate(() => scrollTo(0, 0));
    await photo(page, `rev-accueil-${nom}`);
    await ouvrir('s13-regles');
    await photo(page, `rev-qcm-${nom}`);
    await page.getByRole('checkbox').first().check();
    await page.getByRole('button', { name: 'Valider ma réponse' }).click();
    await page.evaluate(() => scrollTo(0, 0));
    await photo(page, `rev-qcm-corrige-${nom}`);
    await page.getByRole('region', { name: 'Correction' }).scrollIntoViewIfNeeded();
    await photo(page, `rev-qcm-explication-${nom}`);
    expect(await large(page), nom).toBe(true);
    await ouvrir('syn-tayammum');
    await page.getByLabel('Votre réponse').fill(carnet.questions.find((q) => q.id === 'syn-tayammum')!.points!.slice(0, 2).join('\n'));
    await page.getByRole('button', { name: 'Valider ma réponse' }).click();
    const correction = page.getByRole('region', { name: 'Correction' });
    await expect(correction).toContainText('Vos cours ne disent pas tous la même chose');
    await correction.getByRole('checkbox').first().check();
    await correction.getByRole('checkbox').nth(1).check();
    await photo(page, `rev-synthese-${nom}`);
    await page.getByText('Réponse attendue').evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 80));
    await photo(page, `rev-divergence-${nom}`);
    await correction.getByRole('button', { name: 'En partie' }).click();
    await ouvrir('abs-ihsan');
    await page.getByRole('checkbox', { name: 'Cette information ne figure pas dans tes cours.' }).check();
    await page.getByRole('button', { name: 'Valider ma réponse' }).click();
    await expect(page.getByText('Bonne réponse')).toBeVisible();
    await photo(page, `rev-absente-${nom}`);
    await page.getByRole('button', { name: 'Voir le résultat' }).click();
    await photo(page, `rev-resultat-${nom}`);
    expect(await large(page), nom).toBe(true);
    // Le passage, puis le retour : la lecture du livre n'a pas bougé.
    await ouvrir('s29-hijra');
    await page.getByRole('button', { name: 'Je ne sais pas' }).click();
    await page.getByRole('link', { name: 'Séance 29, page 65' }).click();
    await expect(page.locator('[data-page="65"] .texte-livre')).toContainText('Hijra', { timeout: 15_000 });
    await page.waitForTimeout(1200);
    await photo(page, `rev-passage-${nom}`);
    await page.getByRole('link', { name: 'Retour à la révision' }).click();
    await expect(page.getByRole('region', { name: 'Correction' })).toBeVisible();
    await page.goto('./#/religion/cours');
    await expect(page.getByText(/Dernière lecture : page 20/)).toBeVisible();
    await page.goto('./#/religion/revisions');
    await page.getByRole('region', { name: 'Votre progression' }).scrollIntoViewIfNeeded();
    await page.getByRole('region', { name: 'Votre progression' }).evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 70));
    await photo(page, `rev-progression-${nom}`);
    // Reprise, questions traitées, bas de page, puis une ancienne session et son évaluation.
    const cadrer = (nomRegion: string) => page.getByRole('region', { name: nomRegion }).evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 70));
    await expect(preparer).toContainText('186 définitions extraites du cours et 151 questions rédigées');
    await preparer.getByRole('button', { name: /^À reprendre/ }).click();
    await preparer.getByText('Votre dernière évaluation').evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 190));
    await photo(page, `rev-reprise-${nom}`);
    await cadrer('Questions déjà traitées');
    await photo(page, `rev-traitees-${nom}`);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await photo(page, `rev-bas-${nom}`);
    await page.getByRole('region', { name: 'Questions déjà traitées' }).getByRole('link', { name: /tayammum/ }).click();
    const ancienne = page.getByRole('region', { name: 'Questions de la session' });
    await expect(ancienne).toContainText('Vos cours ne disent pas tous la même chose');
    await expect(ancienne.getByRole('link', { name: /^Séance 2[68], page/ })).toHaveCount(2);
    await photo(page, `rev-historique-${nom}`);
    await ancienne.getByRole('button', { name: 'Modifier mon évaluation' }).click();
    await ancienne.getByRole('button', { name: 'Modifier mon évaluation' }).or(ancienne.getByRole('button', { name: 'Annuler' })).evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 160));
    await photo(page, `rev-evaluation-${nom}`);
    expect(await large(page), nom).toBe(true);
    await page.goto('./#/religion/revisions');
    expect(await large(page), nom).toBe(true);
  }
  // Chaque lien du carnet mène à la page annoncée : contrôlé pour tous les extraits par le module, et ici pour quelques-uns à l'écran.
  const plat = (t: string) => t.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  for (const s of carnet.questions.flatMap((q) => q.sources).filter((_, i) => i % 16 === 0)) {
    await page.goto(`./#/religion/cours/sciences-islamiques/${s.page}/0`);
    await expect.poll(() => page.locator(`[data-page="${s.page}"] .texte-livre`).textContent().then((t) => plat(t ?? '')), { timeout: 15_000 }).toContain(plat(s.extrait).slice(0, 25));
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
