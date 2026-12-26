import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { carnetInvente, imprimerLivre, lire, poserLivre, SENS } from './livre-invente.ts';
import { commencer } from './sans-compte.ts';

type Fiche = { id: string; type: string; champs: Record<string, unknown>; modifieLe: string };
const S1 = '00000000-0000-4000-8000-000000000001', S2 = '00000000-0000-4000-8000-000000000002';
const reponse = (n: number, sessionId: string, question: string, genre: string, resultat: string | null, le: string, plus: object = {}) => ({ id: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`, type: 'reponseRevision', champs: { sessionId, ouvrage: 'essai', question, enonce: `Énoncé enregistré ${question}`, genre, niveau: 1, notions: ['Salat'], seances: [1], reponse: `Ma réponse ${question}`, choix: null, resultat, creeLe: le, ...plus } });
/** Deux sessions telles que la version précédente les enregistrait. « court » a deux réponses dans la même session, et « relie » a été reposée le lendemain. */
const ANCIENNES = [
  { id: S1, type: 'sessionRevision', champs: { ouvrage: 'essai', mode: 'ratees', cible: null, niveau: null, questions: ['choix', 'court', 'relie', 'absente', 'retiree', 'def-1-salat'], place: 3, finieLe: '2026-02-01T10:30:00.000Z', creeLe: '2026-02-01T10:00:00.000Z' } },
  reponse(1, S1, 'choix', 'qcm', 'partielle', '2026-02-01T10:01:00.000Z', { choix: [0, 2], reponse: 'Premier choix ; Troisième choix' }),
  reponse(2, S1, 'court', 'courte', 'aRevoir', '2026-02-01T10:02:00.000Z'), reponse(3, S1, 'court', 'courte', 'reussie', '2026-02-01T10:03:00.000Z'),
  reponse(4, S1, 'relie', 'synthese', 'partielle', '2026-02-01T10:04:00.000Z'), reponse(5, S1, 'retiree', 'ouverte', 'aRevoir', '2026-02-01T10:05:00.000Z'), reponse(6, S1, 'def-1-salat', 'definition', 'aRevoir', '2026-02-01T10:06:00.000Z'),
  { id: S2, type: 'sessionRevision', champs: { ouvrage: 'essai', mode: 'tout', cible: null, niveau: null, questions: ['relie'], place: 0, finieLe: '2026-02-02T10:30:00.000Z', creeLe: '2026-02-02T10:00:00.000Z' } },
  reponse(7, S2, 'relie', 'synthese', 'aRevoir', '2026-02-02T10:01:00.000Z'),
];

async function preparer(page: Page, pdf: Buffer) {
  await page.goto('./#/religion/revisions');
  await poserLivre(page, pdf);
  await page.evaluate((fiches) => new Promise<void>((ok) => {
    const o = indexedDB.open('siloto');
    o.onsuccess = () => { const t = o.result.transaction('fiches', 'readwrite'); for (const f of fiches) t.objectStore('fiches').put({ ...f, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: f.champs.creeLe }); t.oncomplete = () => { o.result.close(); ok(); }; };
  }), ANCIENNES);
  await page.reload();
  await page.getByLabel('Fichier du carnet').setInputFiles({ name: 'carnet.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(carnetInvente(createHash('sha256').update(pdf).digest('hex')))) });
  await expect(page.getByRole('region', { name: 'Réviser mes cours' })).toContainText('7 questions, toutes rattachées');
}
const revisions = async (page: Page) => (await lire(page, 'fiches') as Fiche[]).filter((f) => /[rR]evision/.test(f.type)).sort((a, b) => a.id.localeCompare(b.id));
const chiffre = (page: Page, nom: string) => page.locator('.legende-revision div').filter({ hasText: nom }).locator('dd');
const chiffres = async (page: Page, l: Record<string, number>) => { for (const [nom, n] of Object.entries(l)) await expect(chiffre(page, nom), nom).toHaveText(String(n)); };

test('reprise par évaluation, ancienne session consultée sans changement, évaluation modifiée', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser), pdf = await imprimerLivre(browser);
  await preparer(page, pdf);
  await chiffres(page, { 'Réussies': 1, 'En partie': 1, 'À retravailler': 2, 'Pas encore posées': 3 });
  const origines = page.locator('.origines-revision');
  await expect(origines).toContainText('0 réussie sur 1 évaluée, 3 au total');
  await expect(origines).toContainText('1 réussie sur 3 évaluées, 4 au total');

  // L'une, l'autre ou les deux. Jamais une question qui n'a pas été posée.
  const zone = page.getByRole('region', { name: 'Réviser mes cours' }), etat = zone.getByRole('status'), eval_ = (n: RegExp) => zone.getByRole('group', { name: 'Votre dernière évaluation' }).getByRole('button', { name: n });
  await zone.getByRole('button', { name: /^À reprendre/ }).click();
  await expect(etat).toContainText('3 questions sur 3 disponibles');
  await eval_(/^En partie \(1\)/).click();
  await expect(etat).toContainText('2 questions sur 2 disponibles');
  await eval_(/^À retravailler \(2\)/).click();
  await expect(etat).toHaveText('Choisissez au moins une évaluation.');
  await eval_(/^En partie/).click();
  await expect(etat).toContainText('1 question sur 1 disponible');
  await eval_(/^À retravailler/).click();
  await zone.getByRole('button', { name: 'Commencer' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Question 1 sur 3');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Reprise : À retravailler et en partie');
  const lancee = (await revisions(page)).find((f) => f.type === 'sessionRevision' && ![S1, S2].includes(f.id))!;
  expect([...lancee.champs.questions as string[]].sort()).toEqual(['choix', 'def-1-salat', 'relie']);
  await page.getByRole('link', { name: 'Quitter et reprendre plus tard' }).click();
  await zone.getByRole('button', { name: /^Déjà traitées/ }).click();
  await expect(etat).toContainText('4 questions sur 4 disponibles');

  // Consulter la session de la version précédente : tout y est, et rien ne change.
  const avant = await revisions(page);
  await page.getByRole('region', { name: 'Sessions réalisées' }).getByRole('link', { name: /1 réussie sur 5 évaluées/ }).click();
  const resultat = page.getByRole('region', { name: 'Résultat de la session' }), questions = page.getByRole('region', { name: 'Questions de la session' }), ligne = (i: number) => questions.locator(`[data-place="${i}"]`), ouvrir = (i: number) => ligne(i).getByRole('button').first().click();
  await expect(resultat).toContainText('1 sur 5');
  await expect(questions.getByRole('listitem').filter({ has: page.locator('[aria-expanded]') })).toHaveCount(6);
  await ouvrir(0);
  await expect(ligne(0)).toContainText('Notée par Siloto : En partie');
  await expect(ligne(0).getByText("Inexacte, vous l'aviez choisie.")).toHaveCount(1);
  await expect(ligne(0)).toContainText("Ce n'est pas une citation");
  await expect(ligne(0).getByRole('checkbox').first()).toBeDisabled();
  await ouvrir(3);
  await expect(ligne(3)).toContainText("Vous n'avez pas répondu");
  await expect(ligne(3)).not.toContainText('Réponse attendue');
  await ouvrir(4);
  await expect(ligne(4)).toContainText('Ma réponse retiree');
  await expect(ligne(4)).toContainText("n'est plus dans le carnet");
  await ouvrir(5);
  await expect(ligne(5)).toContainText('Définition extraite de la séance 1, mot pour mot.');
  await expect(ligne(5).getByRole('blockquote')).toHaveText(SENS);
  await ouvrir(2);
  await expect(ligne(2)).toContainText('Ma réponse relie');
  await expect(ligne(2)).toContainText('Les deux séances diffèrent ici.');
  await expect(ligne(2)).toContainText('Vous avez répondu de nouveau à cette question le 2 février');
  await ligne(2).getByRole('link', { name: 'Séance 2, page 2' }).click();
  await expect(page.locator('[data-page="2"] .texte-livre')).toContainText('Wudu');
  await page.getByRole('link', { name: 'Retour à la révision' }).click();
  await expect(ligne(2)).toContainText('Ma réponse relie');
  await expect(ligne(2)).toBeInViewport();
  expect(await revisions(page)).toEqual(avant);

  // Changer l'évaluation d'une définition : la même réponse, une nouvelle évaluation, et des statistiques à jour.
  await questions.getByRole('button', { name: /^À retravailler/ }).click();
  await ouvrir(5);
  await ligne(5).getByRole('button', { name: 'Modifier mon évaluation' }).click();
  await ligne(5).getByRole('button', { name: 'Réussie', exact: true }).click();
  await expect(ligne(5)).toContainText('Votre évaluation : Réussie');
  await expect(resultat).toContainText('2 sur 5');
  const apres = await revisions(page);
  expect(apres.length).toBe(avant.length);
  expect(apres.filter((f, i) => JSON.stringify(f.champs) !== JSON.stringify(avant[i]!.champs)).map((f) => [f.champs.question, f.champs.resultat, f.champs.creeLe])).toEqual([['def-1-salat', 'reussie', '2026-02-01T10:06:00.000Z']]);
  // Une réponse remplacée depuis par une plus récente change sa session, pas la progression.
  await questions.getByRole('button', { name: /^Toutes/ }).click();
  await ouvrir(2);
  await ligne(2).getByRole('button', { name: 'Modifier mon évaluation' }).click();
  await ligne(2).getByRole('button', { name: 'Réussie', exact: true }).click();
  await expect(resultat).toContainText('3 sur 5');
  await page.getByRole('link', { name: 'Retour aux révisions' }).first().click();
  await page.reload();
  await chiffres(page, { 'Réussies': 2, 'En partie': 1, 'À retravailler': 1, 'Pas encore posées': 3 });

  // Retrouver une question traitée, par évaluation, par mot et par origine.
  const traitees = page.getByRole('region', { name: 'Questions déjà traitées' });
  await expect(traitees.getByRole('listitem')).toHaveCount(4);
  await traitees.getByLabel('Origine des questions').selectOption('extraites');
  await expect(traitees.getByRole('listitem')).toHaveCount(1);
  await traitees.getByLabel('Origine des questions').selectOption('toutes');
  await traitees.getByRole('button', { name: /^À retravailler \(1\)/ }).click();
  await expect(traitees.getByRole('listitem')).toHaveCount(1);
  await traitees.getByRole('link', { name: /Que relient ces deux séances/ }).click();
  await expect(ligne(0)).toContainText('Ma réponse relie');
  await expect(resultat).toContainText('0 sur 1');
  expect(problemes).toEqual([]);
  await contexte.close();
});

test('rien ne reste sous la barre du bas, quel que soit le téléphone', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  await preparer(page, await imprimerLivre(browser));
  const cdp = await contexte.newCDPSession(page);
  // Place entre le dernier élément visible et ce qui est posé au bas de l'écran, une fois la page déroulée jusqu'au bout.
  const reste = () => page.evaluate(() => {
    scrollTo(0, document.documentElement.scrollHeight);
    // Sur téléphone, un bloc plus haut que l'écran défile dans son cadre : lui aussi est déroulé jusqu'au bout.
    for (const e of document.querySelectorAll('.defile-p *')) e.scrollTop = e.scrollHeight;
    const main = document.querySelector('main')!, barre = [...document.querySelectorAll('nav.barre, .seance-revision > nav')].find((n) => getComputedStyle(n).display !== 'none');
    const bas = Math.max(...[...main.querySelectorAll('*')].filter((e) => !e.closest('nav') && !e.children.length && e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom));
    return { place: Math.round((barre ? barre.getBoundingClientRect().top : innerHeight) - bas), large: document.documentElement.scrollWidth <= innerWidth };
  });
  for (const [nom, width, height, marge] of [['petit', 320, 568, 0], ['compact', 360, 640, 0], ['avec bouton', 375, 667, 0], ['courant', 390, 844, 34], ['grand', 430, 932, 34], ['couché', 844, 390, 21], ['tablette', 820, 1180, 20], ['ordinateur', 1440, 900, 0]] as const) {
    await page.setViewportSize({ width, height });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: marge } });
    for (const adresse of ['religion/revisions', `religion/revisions/historique/${S1}/2`]) {
      await page.goto(`./#/${adresse}`);
      await page.reload();
      await expect(page.locator('main .carte').first()).toBeVisible();
      if (adresse === 'religion/revisions') {
        // Les parties repliées n'arrivent qu'avec les questions du livre.
        await expect(page.locator('.legende-revision')).toBeVisible();
        for (const d of await page.locator('.page-revisions details').all()) await d.evaluate((e) => { (e as HTMLDetailsElement).open = true; });
      }
      const r = await reste();
      expect(r.large, `${nom}, ${adresse}`).toBe(true);
      expect(r.place, `${nom}, ${adresse}`).toBeGreaterThanOrEqual(12);
    }
    // Une session : la question, puis sa correction complète.
    await page.goto('./#/religion/revisions');
    const zone = page.getByRole('region', { name: 'Réviser mes cours' });
    await zone.getByRole('button', { name: /^À reprendre/ }).click();
    await zone.getByRole('button', { name: 'Commencer' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Question 1');
    expect((await reste()).place, `${nom}, question`).toBeGreaterThanOrEqual(12);
    await page.getByRole('button', { name: 'Je ne sais pas' }).click();
    await expect(page.getByRole('region', { name: 'Correction' })).toBeVisible();
    expect((await reste()).place, `${nom}, correction`).toBeGreaterThanOrEqual(12);
    // Au clavier, l'élément choisi n'est jamais caché par la barre.
    await page.goto('./#/religion/revisions');
    await expect(page.locator('.legende-revision')).toBeVisible();
    await page.evaluate(() => scrollTo(0, 0));
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Tab');
      const cache = await page.evaluate(() => { const e = document.activeElement!, b = document.querySelector('nav.barre')!; if (!e.closest('main') || getComputedStyle(b).display === 'none') return false; const r = e.getBoundingClientRect(); return r.height < innerHeight / 2 && r.bottom > b.getBoundingClientRect().top + 1 ? e.textContent || e.tagName : false; });
      expect(cache, nom).toBe(false);
    }
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
