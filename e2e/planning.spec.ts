import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { aller, deplier } from './navigation.ts';
import { ouvrir, photo } from './sans-compte.ts';

const MAINTENANT = new Date('2026-12-24T09:24:00Z'), creeLe = '2026-12-01T08:00:00.000Z';
const id = (n: number) => `7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f${String(n).padStart(4, '0')}`;
const ev = (n: number, titre: string, jour: string, heure: string | null, genre: string, repetition: string, plus = {}) => [id(n), 'evenement', { titre, jour, heure, genre, repetition, creeLe, ...plus }] as const;
const rec = (n: number, nom: string, debut: string, montantCentimes: number | null, genre = 'charge') => [id(n), 'recurrent', { nom, genre, debut, frequence: 'mensuel', montantCentimes, creeLe }] as const;
/** Données fictives. */
const FICHES = [
  ev(1, 'Salle de sport', '2026-12-24', '15:00', 'sport', 'jamais', { heureFin: '16:30' }), ev(2, 'Jumu’ah', '2026-12-18', '12:00', 'priere', 'semaine', { lieu: 'Mosquée du centre' }), ev(8, 'Séance du mardi', '2027-01-05', '15:00', 'sport', 'semaine'),
  ev(9, 'Repas du dimanche avec toute la famille réunie', '2026-12-27', '12:30', 'famille', 'jamais', { heureFin: '15:00' }), ev(10, 'Dentiste', '2027-01-20', '09:15', 'rendezVous', 'jamais'), ev(11, 'Quelques versets', '2026-12-24', null, 'coran', 'jour'),
  rec(3, 'Internet', '2026-11-24', 2_999), rec(4, 'Salaire', '2026-11-30', null, 'revenu'), rec(5, 'Loyer', '2026-11-04', 62_000), rec(6, 'Électricité', '2026-11-04', 7_450), rec(7, 'Assurance', '2026-11-04', null),
  [id(12), 'tache', { titre: 'Changer l’ampoule', jour: '2027-01-08', creeLe }],
  [id(20), 'habitude', { nom: 'Lecture du soir', rythme: 'jour', creeLe }], [id(21), 'habitude', { nom: 'Bilan de la semaine', rythme: 'semaine', creeLe }],
  [id(22), 'habitude', { nom: 'Marcher trente minutes', rythme: 'jour', foisParSemaine: 3, creeLe: '2026-12-02T08:00:00.000Z' }], [id(32), 'pointage', { habitudeId: id(22), jour: '2026-12-22', fait: true }],
  [id(30), 'pointage', { habitudeId: id(20), jour: '2026-12-21', fait: true }], [id(31), 'pointage', { habitudeId: id(20), jour: '2026-12-20', fait: true }],
] as const;

const boite = (page: Page) => page.getByRole('dialog');
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const fiches = (page: Page) => page.evaluate(() => new Promise<{ id: string; type: string; champs: Record<string, unknown>; supprimeLe: string | null }[]>((fini) => { const o = indexedDB.open('siloto'); o.onsuccess = () => { const r = o.result.transaction('fiches').objectStore('fiches').getAll(); r.onsuccess = () => { o.result.close(); fini(r.result); }; }; }));
const enregistrer = async (page: Page) => { await boite(page).getByRole('button', { name: 'Enregistrer', exact: true }).click(); await expect(boite(page)).toHaveCount(0); };

async function preparer(...a: Parameters<typeof ouvrir>) {
  const r = await ouvrir(...a), { page } = r;
  await page.getByLabel('Votre prénom').fill('Camille');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.getByRole('main').getByRole('heading', { name: /Camille/ }).waitFor();
  await page.clock.setFixedTime(MAINTENANT);
  await page.evaluate((l) => new Promise<void>((fini) => {
    const o = indexedDB.open('siloto');
    o.onsuccess = () => { const t = o.result.transaction('fiches', 'readwrite'); for (const [i, type, champs] of l) t.objectStore('fiches').put({ id: i, type, champs, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: '2026-12-24T08:00:00.000Z' }); t.oncomplete = () => { o.result.close(); fini(); }; };
  }), FICHES);
  await page.reload();
  return r;
}

test('planning : jour, à venir, filtres, groupes et liens avec les modules', async ({ browser }, info) => {
  const { contexte, page, problemes } = await preparer(browser, 390, 844);
  await aller(page, 'Planning');
  const jour = region(page, 'Jour choisi'), venir = region(page, 'À venir'), lignes = venir.getByRole('listitem'), mois = region(page, 'Mois');
  const avant = await fiches(page);

  await test.step('le jour, puis les cinq prochains', async () => {
    await expect(jour.getByRole('listitem')).toHaveCount(3);
    await expect(jour).toContainText('Jeu. 24 déc. 2026');
    await expect(jour).toContainText('Finances · À payer · 29,99 €');
    await expect(lignes).toHaveCount(5);
    await expect(lignes).toHaveText([/^25.*Jumu’ah/, /^27.*Repas/, /^30.*Salaire.*Montant non renseigné/, /^1.*Jumu’ah/, /^4.*Échéances mensuelles \(3 opérations\).*694,50\s€, plus 1 montant non renseigné/]);
    await expect(venir).not.toContainText('Quelques versets');
  });

  await test.step('mois et dates', async () => {
    await mois.getByRole('button', { name: /25 décembre 2026, 2 éléments/ }).click();
    await expect(jour).toContainText('Mosquée du centre');
    await mois.getByRole('button', { name: 'Mois suivant' }).click();
    await expect(mois.getByRole('heading')).toHaveText('Janvier 2027');
    await mois.getByRole('button', { name: /lun\. 4 janvier/ }).click();
    await expect(jour).toContainText('Échéances mensuelles (3 opérations)');
    await mois.getByRole('button', { name: 'Mois précédent' }).click();
    await mois.getByRole('button', { name: 'Mois précédent' }).click();
    await expect(mois.getByRole('heading')).toHaveText('Novembre 2026');
    await mois.getByRole('button', { name: 'Aujourd’hui' }).click();
    await expect(mois.getByRole('button', { name: /24 décembre 2026/ })).toHaveAttribute('aria-pressed', 'true');
  });

  await test.step('catégories', async () => {
    const choisir = (nom: string) => venir.getByRole('button', { name: nom, exact: true }).click();
    for (const [nom, contient, sans] of [['Sport', 'Séance du mardi', 'Jumu’ah'], ['Religion', 'Jumu’ah', 'Salaire'], ['Famille', 'Changer l’ampoule', 'Dentiste'], ['Personnel', 'Dentiste', 'Repas'], ['Finances', 'Salaire', 'Dentiste']] as const) {
      await choisir(nom);
      await expect(venir).toContainText(contient);
      await expect(venir).not.toContainText(sans);
    }
    await choisir('Tous');
    await expect(lignes).toHaveCount(5);
  });

  await test.step('le détail d’un groupe, sans rien changer', async () => {
    await venir.getByRole('button', { name: /Échéances mensuelles/ }).click();
    await expect(boite(page).getByRole('listitem')).toHaveText([/Assurance.*Non renseigné/, /Électricité.*74,50\s€/, /Loyer.*620,00\s€/]);
    await expect(boite(page)).toContainText('Lun. 4 janv. 2027');
    await photo(page, 'pl-groupe');
    expect(await fiches(page)).toEqual(avant);
  });

  await test.step('une correction dans Finances se voit dans le planning', async () => {
    await boite(page).getByRole('link', { name: 'Ouvrir dans Finances' }).click();
    await expect(page).toHaveURL(/#\/finances\/echeances$/);
    await page.getByRole('region', { name: 'Opérations récurrentes' }).getByRole('button', { name: /Loyer/ }).click();
    await boite(page).getByLabel(/^Montant/).fill('650');
    await enregistrer(page);
    await page.goto('./#/calendrier');
    await expect(venir).toContainText('724,50 €');
    expect((await fiches(page)).length).toBe(avant.length);
  });

  await test.step('tout voir', async () => {
    await venir.getByRole('link', { name: /Voir tout/ }).click();
    await expect(region(page, 'Janvier 2027')).toContainText('Dentiste');
    await expect(region(page, 'Février 2027').getByRole('button', { name: /Échéances mensuelles/ })).toHaveCount(1);
    await expect(region(page, 'Mars 2027')).toHaveCount(0);
    await page.getByRole('button', { name: 'Voir les mois suivants' }).click();
    await expect(region(page, 'Mai 2027')).toBeVisible();
    await page.getByRole('link', { name: 'Revenir au Planning' }).click();
  });

  await test.step('ajouter, modifier, supprimer, annuler', async () => {
    await jour.getByRole('button', { name: 'Ajouter' }).click();
    await boite(page).getByLabel('Titre').fill('Marché');
    await boite(page).getByLabel('Date').fill('2026-12-26');
    await enregistrer(page);
    await expect(lignes.nth(1)).toContainText('Marché');
    await lignes.nth(1).getByRole('button').click();
    await boite(page).getByRole('textbox', { name: 'Heure', exact: true }).fill('10:00');
    await enregistrer(page);
    await expect(lignes.nth(1)).toContainText('10 h 00');
    await lignes.nth(1).getByRole('button').click();
    await boite(page).getByRole('button', { name: 'Supprimer' }).click();
    await expect(venir).not.toContainText('Marché');
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(lignes.nth(1)).toContainText('Marché');
    // Une répétition n'a qu'une fiche : la corriger change toutes ses dates, sans copie.
    await lignes.nth(0).getByRole('button', { name: /Jumu’ah/ }).click();
    await expect(boite(page)).toContainText('vaut pour toutes ses dates');
    await boite(page).getByRole('textbox', { name: 'Heure', exact: true }).fill('13:00');
    await enregistrer(page);
    await expect(lignes.filter({ hasText: 'Jumu’ah' })).toHaveText([/13 h 00/, /13 h 00/]);
    expect((await fiches(page)).filter((f) => f.champs.titre === 'Jumu’ah')).toHaveLength(1);
    expect((await fiches(page)).filter((f) => ['suivi', 'activite', 'mouvement'].includes(f.type))).toEqual([]);
  });

  await test.step('habitudes : les mêmes que sur l’accueil, comptées une fois', async () => {
    const h = region(page, 'Mes habitudes'), soir = h.getByRole('listitem').filter({ hasText: 'Lecture du soir' });
    await expect(soir).toContainText('1 / 7');
    await soir.getByRole('checkbox').click();
    await expect(soir).toContainText('2 / 7');
    await aller(page, 'Accueil');
    const accueil = region(page, 'Programme du jour');
    await expect(accueil.getByRole('button', { name: 'Lecture du soir, réalisé' })).toBeVisible();
    await accueil.getByRole('button', { name: 'Lecture du soir, réalisé' }).click();
    await aller(page, 'Planning');
    await expect(soir).toContainText('1 / 7');
    await h.getByRole('listitem').filter({ hasText: 'Bilan' }).getByRole('checkbox').click();
    await expect(h).toContainText('1 / 1');
    await h.getByRole('link', { name: 'Voir toutes les habitudes' }).click();
    await expect(page.getByRole('article', { name: 'Lecture du soir' })).toContainText('2 fois sur 30 jours');
    await expect(page.getByRole('article', { name: 'Bilan de la semaine' })).toContainText('1 fois sur 12 semaines');
  });

  await test.step('objectif souple : compté sur la semaine, à partir des mêmes jours cochés', async () => {
    const marche = page.getByRole('article', { name: 'Marcher trente minutes' }), soir = page.getByRole('article', { name: 'Lecture du soir' }), habitude = async (n: number) => (await fiches(page)).find((f) => f.id === id(n))!.champs;
    await expect(marche).toContainText('1 sur 3 cette semaine · 1 fois sur 30 jours');
    await marche.getByRole('button', { name: /24 décembre/ }).click();
    await expect(marche).toContainText('2 sur 3 cette semaine');
    await marche.getByRole('button', { name: /24 décembre/ }).click();
    const avantMarche = await habitude(22);
    await marche.getByRole('button', { name: /^Marcher/ }).click();
    await expect(boite(page).getByLabel('Rythme')).toHaveValue('3');
    await enregistrer(page);
    expect(await habitude(22)).toEqual({ ...avantMarche, pause: false });
    // Une habitude de chaque jour change d'objectif, puis revient : les jours cochés restent.
    for (const [choix, fois, texte] of [['4 fois par semaine', 4, '1 sur 4 cette semaine · 2 fois sur 30 jours'], ['Chaque jour', null, '2 fois sur 30 jours']] as const) {
      await soir.getByRole('button', { name: /^Lecture/ }).click();
      await boite(page).getByLabel('Rythme').selectOption({ label: choix });
      await enregistrer(page);
      await expect(soir).toContainText(texte);
      expect(await habitude(20)).toMatchObject({ rythme: 'jour', foisParSemaine: fois });
    }
    await page.getByRole('link', { name: 'Revenir au Planning' }).click();
    await expect(region(page, 'Mes habitudes').getByRole('listitem').filter({ hasText: 'Marcher' })).toContainText('1 / 3');
  });

  await test.step('heure de fin, durée et moments libres', async () => {
    const libres = jour.getByRole('group', { name: 'Moments libres' });
    await expect(jour.getByRole('listitem').filter({ hasText: 'Salle de sport' })).toContainText(/1\sh\s30.*15 h 00 à 16 h 30/);
    await expect(libres.getByRole('button')).toHaveText([/10 h 24 à 15 h 00.*4 h 36/, /16 h 30 à 22 h 00.*5 h 30/]);
    await libres.getByRole('button').nth(1).click();
    await expect(boite(page).getByRole('textbox', { name: 'Heure', exact: true })).toHaveValue('16:30');
    await boite(page).getByLabel('Titre').fill('Courses');
    await boite(page).getByRole('textbox', { name: 'Heure de fin' }).fill('16:30');
    await boite(page).getByRole('button', { name: 'Enregistrer' }).click();
    await expect(boite(page)).toContainText('identique à l’heure de début');
    await boite(page).getByRole('textbox', { name: 'Heure de fin' }).fill('17:15');
    await expect(boite(page)).toContainText('Durée : 45 min.');
    await photo(page, 'pl-saisie-fin');
    await enregistrer(page);
    await expect(libres.getByRole('button')).toHaveText([/15 h 00/, /17 h 15 à 22 h 00/]);
    // Sans fin, la suite n'est pas annoncée libre.
    await jour.getByRole('button', { name: /Courses/ }).click();
    await boite(page).getByRole('textbox', { name: 'Heure de fin' }).fill('');
    await enregistrer(page);
    await expect(libres.getByRole('button')).toHaveCount(1);
    await expect(libres).toContainText('Sans heure de fin (Courses)');
    // Un moment en famille garde la même règle dans sa propre boîte.
    await venir.getByRole('button', { name: /Repas du dimanche/ }).click();
    await expect(boite(page)).toContainText('12 h 30 à 15 h 00 · 2 h 30');
    await boite(page).getByRole('button', { name: 'Modifier' }).click();
    await expect(boite(page).getByRole('textbox', { name: 'Heure de fin' })).toHaveValue('15:00');
    await photo(page, 'pl-moment-fin');
    await enregistrer(page);
    await aller(page, 'Accueil');
    await expect(region(page, 'Programme du jour')).toContainText('15 h 00 à 16 h 30');
    await expect(region(page, 'Programme du jour')).toContainText('Habitude, 1 sur 3 cette semaine');
    await aller(page, 'Planning');
  });

  await test.step('hors ligne, puis sauvegarde et restauration ailleurs', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await contexte.setOffline(true);
    await page.goto('./#/calendrier');
    await page.reload();
    await expect(venir).toContainText('Marché');
    await jour.getByRole('button', { name: 'Ajouter' }).click();
    await boite(page).getByLabel('Titre').fill('Noté hors ligne');
    await enregistrer(page);
    await expect(jour).toContainText('Noté hors ligne');
    await contexte.setOffline(false);
    const chemin = info.outputPath('copie.json'), phrase = 'quatre mots sans lien';
    await aller(page, 'Réglages');
    await deplier(page, 'Faire une copie');
    await page.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
    await page.getByLabel('La même phrase, encore une fois').fill(phrase);
    const attente = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Créer la copie' }).click();
    await (await attente).saveAs(chemin);
    const autre = await ouvrir(browser, 820, 1180), p = autre.page, simple = async (x: Page) => (await fiches(x)).map(({ id: i, type, champs, supprimeLe }) => ({ i, type, champs, supprimeLe })).sort((a, b) => a.i.localeCompare(b.i));
    await p.clock.setFixedTime(MAINTENANT);
    await p.getByRole('button', { name: "J'ai déjà une copie" }).click();
    await p.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: readFileSync(chemin) });
    await p.getByLabel('Phrase secrète de la copie').fill(phrase);
    await p.getByRole('button', { name: 'Reprendre cette copie' }).click();
    await p.getByRole('heading', { name: /Camille/ }).waitFor();
    expect(await simple(p)).toEqual(await simple(page));
    await aller(p, 'Planning');
    await expect(region(p, 'À venir')).toContainText('Marché');
    await p.getByRole('link', { name: 'Voir tout, à venir' }).click();
    await expect(region(p, 'Janvier 2027')).toContainText('Échéances mensuelles (3 opérations)');
    await p.getByRole('link', { name: 'Revenir au Planning' }).click();
    await expect(region(p, 'Jour choisi')).toContainText('Noté hors ligne');
    expect(autre.problemes).toEqual([]);
    await autre.contexte.close();
  });
  expect(problemes.filter((p) => !/ERR_INTERNET_DISCONNECTED/.test(p))).toEqual([]);
  await contexte.close();
});

for (const [nom, width, height] of [['telephone-320', 320, 640], ['telephone-390', 390, 844], ['telephone-430', 430, 932], ['telephone-paysage', 844, 390], ['tablette-portrait', 820, 1180], ['tablette-paysage', 1180, 820], ['portable', 1366, 768], ['grand-ecran', 1920, 1080]] as const) {
  test(`Planning, écran simulé ${nom}`, async ({ browser }) => {
    const { contexte, page, problemes } = await preparer(browser, width, height, nom !== 'portable');
    if (nom.startsWith('telephone')) await (await contexte.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } });
    for (const a of ['calendrier', 'calendrier/avenir', 'calendrier/habitudes']) {
      await page.goto(`./#/${a}`);
      await expect(page.locator('main.page-planning :is(.panneau, article)').first()).toBeVisible();
      await page.waitForTimeout(120);
      expect(await page.evaluate(() => {
        const main = document.querySelector('main.page-planning')!, vus = [...main.querySelectorAll<HTMLElement>('button, a, select, label')].filter((e) => e.getClientRects().length), nomDe = (e: Element) => `${e.textContent || e.getAttribute('aria-label')} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`;
        const barre = document.querySelector('nav.barre')!.getBoundingClientRect(), limite = barre.height ? barre.top : innerHeight, caches: string[] = [];
        for (const e of vus) { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), la = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4); if (r.bottom > limite + 1 || !e.contains(la)) caches.push(nomDe(e)); }
        scrollTo(0, document.documentElement.scrollHeight);
        const bas = Math.max(...[...main.querySelectorAll('*')].filter((e) => e.getClientRects().length && !e.closest('.paysage')).map((e) => e.getBoundingClientRect().bottom));
        scrollTo(0, 0);
        return {
          deborde: document.documentElement.scrollWidth > innerWidth, finVisible: bas <= limite, caches, petits: vus.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 40 || r.width < 35; }).map(nomDe),
          coupes: [...main.querySelectorAll<HTMLElement>('h1, h2, strong, small, p, span, button, a')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map(nomDe),
        };
      }), `${a} ${nom}`).toEqual({ deborde: false, finVisible: true, caches: [], petits: [], coupes: [] });
      await photo(page, `pl-${a.replace('/', '-')}-${nom}`);
    }
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}

for (const [width, height] of [[320, 480], [320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [844, 390]] as const) {
  test(`barre du bas du Planning, téléphone simulé ${width} × ${height}`, async ({ browser }) => {
    const { contexte, page, problemes } = await preparer(browser, width, height, true);
    await (await contexte.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } });
    await page.goto('./#/calendrier');
    const venir = region(page, 'À venir'), barre = async () => (await page.locator('nav.barre').boundingBox())!.y;
    /** Le bas de l'élément est à l'écran, au-dessus de la limite, et c'est bien lui qui reçoit le toucher. */
    const libre = async (l: Locator, limite: number) => { const { bas, touche } = await l.evaluate((e) => { const r = e.getBoundingClientRect(), la = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3); return { bas: r.bottom, touche: e.contains(la) }; }); expect(touche).toBe(true); expect(bas).toBeLessThanOrEqual(limite); };
    for (const l of [venir.getByRole('heading'), venir.getByRole('button', { name: 'Finances', exact: true }), venir.getByRole('listitem').last().getByRole('button'), venir.getByRole('link'), region(page, 'Jour choisi').getByRole('listitem').last().getByRole('button'), region(page, 'Mes habitudes').getByRole('link')]) {
      await l.evaluate((e) => e.scrollIntoView({ block: 'end' }));
      await libre(l, await barre());
    }
    // Les fenêtres s'ouvrent sur place, sans ramener la page en haut, et leur dernier bouton s'atteint.
    for (const [ligne, dernier] of [[/Échéances mensuelles/, 'Ouvrir dans Finances'], [/Repas du dimanche/, 'Supprimer']] as const) {
      const b = venir.getByRole('button', { name: ligne });
      await b.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      const avant = await page.evaluate(() => scrollY);
      expect(avant).toBeGreaterThan(0);
      await b.click();
      await expect(boite(page)).toBeVisible();
      expect(await page.evaluate(() => scrollY)).toBe(avant);
      await boite(page).evaluate((d) => { d.scrollTop = d.scrollHeight; });
      const cadre = (await boite(page).boundingBox())!;
      expect(cadre.y).toBeGreaterThanOrEqual(0);
      expect(cadre.y + cadre.height).toBeLessThanOrEqual(height + 1);
      const action = boite(page).getByText(dernier, { exact: true });
      await libre(action, height - 34);
      if (dernier === 'Supprimer') await action.click(); else await boite(page).getByRole('button', { name: 'Fermer' }).click();
    }
    await libre(page.getByRole('button', { name: 'Annuler' }), await barre());
    await photo(page, `pl-annuler-${width}-${height}`);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(venir).toContainText('Repas du dimanche');
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}
