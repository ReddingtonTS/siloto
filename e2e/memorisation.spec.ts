import { expect, test, type Browser, type Page } from '@playwright/test';
import { photo } from './sans-compte.ts';

/**
 * Le lecteur est essayé avec un signal de synthèse, servi à la place de la source : il remplace le réseau, jamais la récitation dans Siloto.
 * Chaque verset dure 500 ms après 300 ms d'introduction. La sourate 112 en compte quatre.
 */
const INTRO = 300, DUREE = 500;
const VERSETS: Record<string, number> = { 1: 7, 9: 129, 32: 30, 33: 73, 112: 4, 113: 5 };
const bornes = (n: number) => [{ ayah: 0, start_time: 0, end_time: INTRO }, ...Array.from({ length: n }, (_, i) => ({ ayah: i + 1, start_time: INTRO + i * DUREE, end_time: INTRO + (i + 1) * DUREE }))];
function signal(ms: number) {
  const f = 8000, n = Math.round((ms / 1000) * f), b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(f, 24); b.writeUInt32LE(f, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(20 * Math.sin((i / f) * 2 * Math.PI * 220));
  return b;
}

async function ouvrirMemo(browser: Browser, sourate: number, { width = 1440, height = 1000, sombre = false } = {}) {
  const contexte = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', colorScheme: sombre ? 'dark' : 'light' }), page = await contexte.newPage();
  const demandes: string[] = [], problemes: string[] = [], casse = { audio: false, deplacement: false, minutages: '' as '' | 'absents' | 'coupes' };
  page.on('pageerror', (e) => problemes.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problemes.push(m.text()); });
  contexte.on('request', (r) => { if (!/^(blob|data):|localhost/.test(r.url())) { demandes.push(r.url()); if (r.method() !== 'GET' || r.postData()) problemes.push(`envoi : ${r.url()}`); } });
  await contexte.route('https://cdn.mp3quran.net/**', (r) => {
    if (casse.audio) return r.fulfill({ status: 404 });
    const s = String(Number(/(\d{3})\.mp3$/.exec(r.request().url())![1]));
    // Comme la vraie source, il répond aux demandes partielles : sans elles, un navigateur ne peut pas se déplacer dans le fichier.
    const son = signal(INTRO + VERSETS[s]! * DUREE + 300), de = Number(/bytes=(\d+)/.exec(r.request().headers().range ?? '')?.[1] ?? 0);
    if (casse.deplacement) return r.fulfill({ contentType: 'audio/wav', body: son });
    return r.fulfill({ status: 206, contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${de}-${son.length - 1}/${son.length}` }, body: son.subarray(de) });
  });
  await contexte.route('https://www.mp3quran.net/**', (r) => {
    if (casse.minutages === 'coupes') return r.abort();
    const l = bornes(VERSETS[new URL(r.request().url()).searchParams.get('surah')!]!);
    return r.fulfill({ json: casse.minutages ? l.slice(0, -1) : l, headers: { 'access-control-allow-origin': '*' } });
  });
  // Garde une prise sur le lecteur, pour comparer ce qui est affiché à la place réelle dans l'enregistrement.
  await page.addInitScript(() => { const A = window.Audio; window.Audio = function () { return (window as unknown as { son: HTMLAudioElement }).son = new A(); } as unknown as typeof Audio; });
  await page.goto('./');
  await page.getByLabel('Votre prénom').fill('Camille');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.evaluate((s) => { location.hash = `#/religion/memorisation/${s}`; }, sourate);
  await expect(page.locator('.medaillon').first()).toBeVisible();
  await expect(lecteur(page).getByRole('button', { name: 'Verset suivant' })).toBeEnabled();
  return { contexte, page, demandes, problemes, casse };
}
const lecteur = (page: Page) => page.getByRole('region', { name: 'Lecteur audio' });
const lire = (page: Page) => lecteur(page).getByRole('button', { name: 'Lire', exact: true });
const pause = (page: Page) => lecteur(page).getByRole('button', { name: 'Pause', exact: true });
const recite = (page: Page) => page.locator('.verset-memo[aria-current]');
const choisir = async (page: Page, v: number) => { const m = page.getByRole('button', { name: new RegExp(`^Verset ${v} :`) }); if (await m.getAttribute('aria-pressed') !== 'true') await m.click(); };
/** Les réglages de la sélection sont repliés sous le lecteur. */
const deplier = async (page: Page) => { const b = lecteur(page).getByRole('button', { name: 'Choisir les versets à écouter' }); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); };
const etat = async (page: Page, v: number, nom: string) => { await choisir(page, v); await page.getByRole('group', { name: 'État du verset' }).getByRole('button', { name: nom, exact: true }).click(); };
const plage = async (page: Page, de: number, a: number) => { await deplier(page); await page.getByLabel('Du verset', { exact: true }).selectOption(String(de)); await page.getByLabel('Au verset', { exact: true }).selectOption(String(a)); };
const fois = (page: Page, nom: string) => lecteur(page).getByLabel('Répétitions').selectOption({ label: nom });
/** Note chaque verset mis en évidence, avec son passage, jusqu'à la fin de la lecture. */
async function suivre(page: Page, faire: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as { suite: string[]; places: [number, number][]; son: HTMLAudioElement; oeil?: MutationObserver };
    w.oeil?.disconnect(); w.suite = []; w.places = [];
    const voir = () => { const v = document.querySelector<HTMLElement>('.verset-memo[aria-current]')?.dataset.verset, p = /passage (\d+)/.exec(document.querySelector('.ou-memo')!.textContent!)?.[1] ?? '1'; if (v && w.suite.at(-1) !== `${v}.${p}`) { w.suite.push(`${v}.${p}`); w.places.push([Number(v), w.son.currentTime * 1000]); } };
    w.oeil = new MutationObserver(voir); w.oeil.observe(document.querySelector('.seance')!, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  await faire();
  await expect(pause(page)).toBeVisible();
  await expect(lire(page)).toBeVisible({ timeout: 30_000 });
  const { suite, places } = await page.evaluate(() => { const { suite, places } = window as unknown as { suite: string[]; places: [number, number][] }; return { suite, places }; });
  // Chaque verset annoncé vient de commencer dans l'enregistrement.
  for (const [v, t] of places) { const ecart = t - (INTRO + (v - 1) * DUREE); expect(ecart, `verset ${v} à ${t} ms`).toBeGreaterThan(-80); expect(ecart, `verset ${v} à ${t} ms`).toBeLessThan(300); }
  return suite.join(' ');
}

test('écoute : sourate, verset, plage, répétitions et suite', async ({ browser }) => {
  const { page, problemes } = await ouvrirMemo(browser, 112);
  expect(await suivre(page, () => lire(page).click())).toBe('1.1 2.1 3.1 4.1');
  await plage(page, 2, 3);
  expect(await suivre(page, () => lire(page).click())).toBe('2.1 3.1');
  await fois(page, '2 fois');
  expect(await suivre(page, () => lire(page).click())).toBe('2.1 3.1 2.2 3.2');
  await page.getByRole('button', { name: 'Chaque verset', exact: true }).click();
  expect(await suivre(page, () => lire(page).click())).toBe('2.1 2.2 3.1 3.2');
  await page.getByRole('button', { name: 'Toute la plage', exact: true }).click();
  await plage(page, 1, 2);
  await page.getByLabel("Continuer ensuite jusqu'à la fin").check();
  expect(await suivre(page, () => lire(page).click())).toBe('1.1 2.1 1.2 2.2 3.1 4.1');
  // Un verset seul, trois fois, depuis son menu. Le dernier verset aussi, qui touche la fin du fichier.
  await page.getByLabel("Continuer ensuite jusqu'à la fin").uncheck();
  await fois(page, '3 fois');
  await choisir(page, 4);
  expect(await suivre(page, () => page.getByRole('button', { name: 'Lire ce verset seul' }).click())).toBe('4.1 4.2 4.3');
  // Toute la sourate, deux fois.
  await page.getByRole('button', { name: 'Toute la sourate' }).click();
  await fois(page, '2 fois');
  expect(await suivre(page, () => lire(page).click())).toBe('1.1 2.1 3.1 4.1 1.2 2.2 3.2 4.2');
  expect(problemes).toEqual([]);
});

test('commandes : sans fin, pause, reprise, voisins, position, volume, récitateurs', async ({ browser }) => {
  const { page, problemes, demandes } = await ouvrirMemo(browser, 112);
  await plage(page, 2, 2);
  await fois(page, 'En boucle');
  await lire(page).click();
  await expect(lecteur(page)).toContainText('passage 5', { timeout: 15_000 });
  await expect(recite(page)).toHaveCount(1);
  await expect(recite(page)).toHaveAttribute('data-verset', '2');

  await pause(page).click();
  const position = lecteur(page).getByLabel('Position de lecture'), ou = await lecteur(page).locator('.ou-memo').textContent();
  await page.waitForTimeout(900);
  expect(await lecteur(page).locator('.ou-memo').textContent()).toBe(ou);
  await lire(page).click();
  await expect(lecteur(page)).toContainText('passage 7', { timeout: 10_000 });

  // Voisin d'un verset écouté seul : la répétition le suit.
  await lecteur(page).getByRole('button', { name: 'Verset suivant' }).click();
  await expect(lecteur(page)).toContainText('Verset 3 seul');
  await expect(recite(page)).toHaveAttribute('data-verset', '3');
  await lecteur(page).getByRole('button', { name: 'Verset précédent' }).click();
  await expect(lecteur(page)).toContainText('Verset 2 seul');
  await pause(page).click();

  // Dans une plage, les voisins et la barre restent dans la plage.
  await plage(page, 1, 4);
  await fois(page, '1 fois');
  await lecteur(page).getByRole('button', { name: 'Verset suivant' }).click();
  await expect(lecteur(page)).toContainText('verset 3');
  await lecteur(page).getByRole('button', { name: 'Verset suivant' }).click();
  await expect(lecteur(page).getByRole('button', { name: 'Verset suivant' })).toBeDisabled();
  await position.fill('0');
  await expect(lecteur(page)).toContainText('• verset 1');
  await position.fill('1');
  await expect(lecteur(page)).toContainText('• verset 2');
  // Relancer directement un verset.
  await choisir(page, 4);
  await page.getByRole('button', { name: 'Écouter le verset 4', exact: true }).click();
  await expect(recite(page)).toHaveAttribute('data-verset', '4');
  await expect(lire(page)).toBeVisible();

  await lecteur(page).getByRole('slider', { name: 'Volume' }).fill('40');
  await expect(lecteur(page).getByRole('slider', { name: 'Volume' })).toHaveAttribute('aria-valuetext', '40 %');

  // Changer de récitateur pendant l'écoute : elle continue avec ses propres fichier et minutages.
  await fois(page, 'En boucle');
  await lire(page).click();
  for (const [nom, dossier, lecture] of [['hudhaify', 'ali-hudhaifi/r1', 74], ['minshawi', 'muhammad-minshawi/r1', 112], ['husary', 'mahmoud-husary/r1', 118]] as const) {
    await lecteur(page).getByLabel('Récitateur').selectOption(nom);
    await expect.poll(() => demandes.filter((d) => d.includes(`${dossier}/112.mp3`)).length).toBeGreaterThan(0);
    expect(demandes).toContain(`https://www.mp3quran.net/api/v3/ayat_timing?surah=112&read=${lecture}`);
    await expect(recite(page)).toHaveCount(1);
    await expect(pause(page)).toBeVisible();
  }
  await photo(page, 'm3-ecoute');
  // Rien d'autre que ces deux sites.
  expect(demandes.filter((d) => !/^https:\/\/(cdn\.mp3quran\.net\/audio\/|www\.mp3quran\.net\/api\/v3\/ayat_timing\?)/.test(d))).toEqual([]);
  expect(problemes).toEqual([]);
});

test('progression confirmée à la main, préférences gardées', async ({ browser }) => {
  const { page, problemes } = await ouvrirMemo(browser, 112);
  const suivi = page.getByRole('complementary', { name: 'Progression' }), enregistrer = page.getByRole('button', { name: 'Enregistrer la progression' });
  await expect(page.locator('.verset-memo').first()).not.toBeEmpty();
  await expect(page.locator('.basmala-memo')).toBeVisible();
  // Écouter et sélectionner ne changent aucun état.
  await plage(page, 1, 2);
  await suivre(page, () => lire(page).click());
  await expect(suivi).toContainText('0 sur 4 versets (0 %)');
  await expect(enregistrer).toHaveCount(0);

  await etat(page, 1, 'Maîtrisé');
  await etat(page, 2, 'En apprentissage');
  await etat(page, 3, 'À revoir');
  // Rien ne compte avant la confirmation.
  await expect(suivi).toContainText('0 sur 4 versets (0 %)');
  await expect(page.getByText('3 versets à confirmer.')).toBeVisible();
  await enregistrer.click();
  await expect(suivi).toContainText('1 sur 4 versets (25 %)');
  await expect(suivi).toContainText('Maîtrisés1');
  await expect(suivi).toContainText('En apprentissage1');
  await suivi.getByText('À revoir').click();
  await suivi.getByRole('button', { name: 'Aller au verset 3' }).click();
  await expect(page.getByRole('region', { name: 'Verset 3' })).toBeVisible();
  await photo(page, 'm1-ordinateur');

  await lecteur(page).getByLabel('Récitateur').selectOption('minshawi');
  await fois(page, '5 fois');
  await page.getByRole('button', { name: 'Chaque verset', exact: true }).click();
  await page.waitForTimeout(300);
  await page.reload();
  await expect(lecteur(page).getByLabel('Récitateur')).toHaveValue('minshawi');
  await expect(lecteur(page).getByLabel('Répétitions')).toHaveValue('5');
  await deplier(page);
  await expect(page.getByRole('button', { name: 'Chaque verset', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Au verset', { exact: true })).toHaveValue('2');
  await expect(suivi).toContainText('1 sur 4 versets (25 %)');
  // Recocher et enregistrer de nouveau ne double rien.
  for (const v of [2, 3, 4]) await etat(page, v, 'Maîtrisé');
  await enregistrer.click();
  await expect(suivi).toContainText('4 sur 4 versets (100 %)');
  await page.getByRole('link', { name: 'Retour à la vue générale de Mémorisation' }).click();
  await expect(page.getByRole('region', { name: "Vue d'ensemble" })).toContainText(/1 \/ 114 sourates mémorisées.*4 versets maîtrisés/);
  await expect(page.getByRole('link', { name: /^Reprendre/ })).toContainText('Versets 1 à 2');
  expect(problemes).toEqual([]);
});

test('ancien suivi repris seulement sur confirmation', async ({ browser }) => {
  const { page } = await ouvrirMemo(browser, 112);
  await expect(page.getByRole('region', { name: 'Sourate' })).toContainText('Aucune révision enregistrée');
  await page.getByRole('button', { name: 'Options de la sourate' }).click();
  await page.getByRole('button', { name: 'Modifier le statut de la sourate' }).click();
  await page.getByRole('dialog').getByLabel('Où en êtes-vous ?').selectOption({ label: 'Mémorisée' });
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  const suivi = page.getByRole('complementary', { name: 'Progression' });
  await expect(suivi).toContainText('0 sur 4 versets');
  await page.getByRole('button', { name: 'Reprendre cet état pour ces 4 versets' }).click();
  await expect(suivi).toContainText('0 sur 4 versets');
  await page.getByRole('button', { name: 'Enregistrer la progression' }).click();
  await expect(suivi).toContainText('4 sur 4 versets');
  await expect(page.getByRole('region', { name: 'Ancien suivi' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Sourate' })).toContainText('Aucune révision enregistrée');
  await page.getByRole('button', { name: 'Options de la sourate' }).click();
  await page.getByRole('button', { name: "Révisée aujourd'hui" }).click();
  await expect(page.getByRole('region', { name: 'Sourate' })).toContainText('Dernière révision');
});

test('source absente ou minutages incomplets : c’est dit, rien n’est simulé', async ({ browser }) => {
  const { page, casse } = await ouvrirMemo(browser, 112);
  casse.minutages = 'absents';
  await lecteur(page).getByLabel('Récitateur').selectOption('hudhaify');
  await expect(lecteur(page)).toContainText('Aucun minutage fiable');
  await choisir(page, 1);
  await expect(page.getByRole('button', { name: 'Écouter le verset 1', exact: true })).toBeDisabled();
  await lire(page).click();
  await expect(pause(page)).toBeVisible();
  await expect(recite(page)).toHaveCount(0);
  await expect(lire(page)).toBeVisible({ timeout: 15_000 });
  casse.minutages = 'coupes';
  await lecteur(page).getByLabel('Récitateur').selectOption('minshawi');
  await expect(lecteur(page)).toContainText("n'ont pas pu être chargés");
  casse.minutages = '';
  await lecteur(page).getByRole('button', { name: 'Réessayer' }).click();
  await choisir(page, 1);
  await expect(page.getByRole('button', { name: 'Écouter le verset 1', exact: true })).toBeEnabled();
  casse.audio = true;
  await lecteur(page).getByLabel('Récitateur').selectOption('husary');
  await choisir(page, 1);
  await expect(page.getByRole('button', { name: 'Écouter le verset 1', exact: true })).toBeEnabled();
  await lire(page).click();
  await expect(lecteur(page)).toContainText("n'a pas pu être lu depuis la source");
  casse.audio = false;
  await lire(page).click();
  await expect(recite(page)).toHaveCount(1);
  // Source sans déplacement possible : aucun verset n'est annoncé à tort.
  casse.deplacement = true;
  await lecteur(page).getByLabel('Récitateur').selectOption('hudhaify');
  await choisir(page, 4);
  await page.getByRole('button', { name: 'Écouter le verset 4', exact: true }).click();
  await expect(lecteur(page)).toContainText('Aucun minutage fiable');
  await expect(recite(page)).toHaveCount(0);
});

test('mobile, tablette, ordinateur : aucun débordement', async ({ browser }) => {
  for (const sombre of [false, true]) {
    const { page, contexte } = await ouvrirMemo(browser, 1, { sombre });
    await etat(page, 1, 'Maîtrisé');
    await expect(page.locator('.verset-memo').first()).not.toBeEmpty();
    for (const width of [360, 390, 768, 820, 1024, 1180, 1440, 1536]) {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 1024 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(true);
      await photo(page, `m2-${width}${sombre ? '-sombre' : ''}`);
    }
    await contexte.close();
  }
});

test('espace sans menu, texte fidèle à la source, voisines', async ({ browser }) => {
  const { page, problemes } = await ouvrirMemo(browser, 113);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByText('Siloto', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  // Le texte affiché, sans ses médaillons, est exactement celui du fichier de Tanzil.
  for (const s of [113, 1, 9, 32]) {
    await page.evaluate((x) => { location.hash = `#/religion/memorisation/${x}`; }, s);
    await expect(page.getByRole('region', { name: 'Sourate' })).toContainText(`Sourate ${s} •`);
    await expect(page.locator('.medaillon').first()).toBeVisible();
    const [vu, source] = await page.evaluate(async (x) => {
      const f = performance.getEntriesByType('resource').find((r) => r.name.includes('tanzil-uthmani'))!.name;
      const xml = new DOMParser().parseFromString(await new Response((await fetch(f)).body!.pipeThrough(new DecompressionStream('gzip'))).text(), 'text/xml');
      const affiche = [...document.querySelectorAll('.verset-memo')].map((v) => { const c = v.cloneNode(true) as HTMLElement; c.querySelector('button')!.remove(); return c.textContent!.trimEnd(); });
      const ayas = [...xml.querySelector(`sura[index="${x}"]`)!.children];
      return [[document.querySelector('.basmala-memo')?.textContent ?? null, ...affiche], [ayas[0]!.getAttribute('bismillah'), ...ayas.map((a) => a.getAttribute('text'))]];
    }, s);
    expect(vu).toEqual(source);
  }
  await page.getByRole('link', { name: /^Sourate suivante/ }).click();
  await expect(page.getByRole('region', { name: 'Sourate' })).toContainText('Sourate 33 •');
  await page.getByRole('link', { name: /^Sourate précédente/ }).click();
  await expect(page.getByRole('region', { name: 'Sourate' })).toContainText('Sourate 32 •');
  // Sur téléphone, le verset touché reste au-dessus de sa réglette.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  await choisir(page, 2);
  await expect.poll(() => page.evaluate(() => document.querySelector('.choisi .medaillon')!.getBoundingClientRect().bottom < document.querySelector('.reglette')!.getBoundingClientRect().top)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  // Le menu général revient dès la vue générale.
  await page.getByRole('link', { name: 'Retour à la vue générale de Mémorisation' }).click();
  await expect(page.getByRole('navigation', { name: 'Menu général' })).toBeVisible();
  expect(problemes).toEqual([]);
});

test('vue générale : les 114 sourates, filtres, ordre, présentation, ajout et révision', async ({ browser }) => {
  const { page, problemes } = await ouvrirMemo(browser, 112);
  await etat(page, 1, 'Maîtrisé');
  await page.getByRole('button', { name: 'Enregistrer la progression' }).click();
  await page.getByRole('link', { name: 'Retour à la vue générale de Mémorisation' }).click();
  const bilan = page.getByRole('region', { name: "Vue d'ensemble" }), cases = page.locator('.case-memo'), afficher = page.getByLabel('Afficher'), chercher = page.getByLabel('Rechercher une sourate');
  await expect(cases).toHaveCount(114);
  await expect(page.getByRole('link', { name: '112. Al Ikhlâs, en cours, 25 %' })).toBeVisible();
  // Rien de noté : ni pourcentage, ni zéro inventé.
  await expect(page.getByRole('link', { name: '114. An Nâs, non commencée', exact: true })).toContainText('—');

  const ajouter = async (numero: string, nom: string) => { await page.getByRole('button', { name: 'Ajouter une sourate' }).click(); const b = page.getByRole('dialog'); await b.getByRole('combobox', { name: /^Sourate/ }).selectOption(numero); await b.getByRole('combobox', { name: /^Où en/ }).selectOption({ label: nom }); await b.getByRole('button', { name: 'Ajouter', exact: true }).click(); await expect(b).toHaveCount(0); };
  await ajouter('114', 'Mémorisée');
  await ajouter('2', 'À réviser');
  await expect(bilan).toContainText('1 / 114 sourates mémorisées');
  await expect(bilan.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
  // Sans révision notée, la sourate mémorisée est aussi à réviser.
  await expect(bilan.getByRole('button', { name: 'À réviser 2' })).toBeVisible();
  await expect(page.getByRole('link', { name: '114. An Nâs, mémorisée, 100 %, révision à prévoir' })).toBeVisible();

  for (const [f, nombre] of [['memorisee', 1], ['enCours', 1], ['aucune', 111], ['', 114]] as const) { await afficher.selectOption(f); await expect(cases).toHaveCount(nombre); }
  await page.getByRole('group', { name: 'Filtrer' }).getByRole('button', { name: 'À réviser' }).click();
  const revoir = page.getByRole('region', { name: 'À réviser' });
  await expect(revoir.getByRole('article')).toHaveCount(2);
  await revoir.getByRole('button', { name: "Revue aujourd'hui, An Nâs" }).click();
  await expect(revoir.getByRole('article')).toHaveCount(1);
  // Le filtre se retrouve au retour d'une sourate.
  await revoir.getByRole('link').click();
  await page.getByRole('link', { name: 'Retour à la vue générale de Mémorisation' }).click();
  await expect(revoir.getByRole('article')).toHaveCount(1);

  await afficher.selectOption('');
  await page.getByLabel('Ordre :').selectOption('avancement');
  await expect(cases.first()).toContainText('100 %');
  await chercher.fill('caverne');
  await expect(cases).toHaveCount(1);
  await expect(cases).toContainText('Al Kahf');
  await chercher.fill('');
  await page.getByRole('button', { name: 'En liste' }).click();
  await expect(page.getByRole('article')).toHaveCount(114);
  for (const presentation of ['En liste', 'En grille']) {
    await page.getByRole('button', { name: presentation }).click();
    for (const width of [320, 360, 390, 430, 620, 768, 820, 1024, 1180, 1366, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('.compteurs-memo span, .puces-memo button, .case-memo, .rangee-memo, .outils-memo, .tete-sourates .bouton, .page-memo .onglets a')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className} ${e.textContent}`)]), `${presentation} ${width}`).toEqual([true, []]);
      // Un mot coupé en deux allongerait un seul compteur.
      expect(await page.locator('.compteurs-memo span').evaluateAll((l) => new Set(l.map((e) => (e as HTMLElement).offsetHeight)).size), `compteurs ${width}`).toBe(1);
      await photo(page, `m4-${presentation === 'En liste' ? 'liste' : 'grille'}-${width}`);
    }
  }
  expect(problemes).toEqual([]);
});
