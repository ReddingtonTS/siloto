import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ajouterLivre, CCITT, etagere, imprimer, JPEG2000, sha } from './bibliotheque-inventee.ts';
import { commencer, ouvrir } from './sans-compte.ts';
import { deplier, feuilleter, rubrique } from './navigation.ts';

const LIVRE = { Titre: 'Livre inventé', Auteur: 'Auteur inventé' };

test('ma bibliothèque : import, refus, catégories, lecteur, reprise, corbeille et hors ligne', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  const texte = await imprimer(browser, true), images = await imprimer(browser, false);
  const boite = page.getByRole('dialog'), livre = (nom: string) => page.getByRole('article', { name: nom }), categories = page.getByLabel('Catégories'), filtre = (n: string) => categories.selectOption(n);

  // Depuis Religion, au même niveau que les autres rubriques, et nulle part ailleurs.
  await page.goto('./#/religion/coran');
  await rubrique(page, 'Ma bibliothèque');
  await expect(page.getByRole('heading', { name: 'Ma bibliothèque', level: 1 })).toBeVisible();
  await expect(page.getByText('Votre bibliothèque est vide.')).toBeVisible();
  await expect(page.locator('nav.volet a[href*="bibliotheque"], nav.barre a[href*="bibliotheque"]')).toHaveCount(0);

  // Ce qui n'est pas un livre lisible est refusé, avec sa raison, sans rien enregistrer.
  await page.getByRole('button', { name: 'Ajouter un livre' }).click();
  for (const [name, buffer, raison] of [['vide.pdf', Buffer.alloc(0), 'Ce fichier est vide'], ['texte.pdf', Buffer.from('Bonjour, ceci est un texte.'), "n'est pas un PDF"], ['coupe.pdf', texte.subarray(0, 300), 'abîmé ou incomplet']] as const) {
    await boite.getByLabel('Fichier PDF').setInputFiles({ name, mimeType: 'application/pdf', buffer });
    await expect(boite.getByRole('alert')).toContainText(raison);
  }
  await expect(boite.getByRole('button', { name: 'Ajouter à ma bibliothèque' })).toHaveCount(0);
  await boite.getByRole('button', { name: 'Fermer' }).click();
  // Choisir un PDF sans confirmer n'enregistre rien non plus.
  await page.getByRole('button', { name: 'Ajouter un livre' }).click();
  await boite.getByLabel('Fichier PDF').setInputFiles({ name: 'essai.pdf', mimeType: 'application/pdf', buffer: texte });
  await expect(boite.getByText(/5 pages, /)).toBeVisible();
  await boite.getByRole('button', { name: 'Annuler' }).click();
  expect(await etagere(page)).toMatchObject({ pdf: [], livres: [] });

  await ajouterLivre(page, { name: 'essai.pdf', buffer: texte }, { ...LIVRE, Traduction: 'Traducteur inventé' }, 'Sîra');
  await expect(page.getByRole('status')).toContainText('« Livre inventé » est dans votre bibliothèque.');
  await ajouterLivre(page, { name: 'numerise.pdf', buffer: images }, { Titre: 'Livre numérisé', Auteur: 'Autre auteur' }, 'Histoires des prophètes');
  expect((await etagere(page)).pdf.sort()).toEqual([sha(texte), sha(images)].sort());
  // Le même fichier ne s'ajoute pas deux fois.
  await page.getByRole('button', { name: 'Ajouter un livre' }).click();
  await boite.getByLabel('Fichier PDF').setInputFiles({ name: 'autre-nom.pdf', mimeType: 'application/pdf', buffer: texte });
  await expect(boite.getByRole('alert')).toContainText('déjà dans votre bibliothèque : « Livre inventé »');
  await boite.getByRole('button', { name: 'Fermer' }).click();

  // Catégories et nombres, zéro compris.
  await expect(categories.locator('option')).toHaveText(['Tous les livres (2)', 'Hadith (0)', 'Sîra (1)', 'Histoires des prophètes (1)', 'Autres ouvrages (0)']);
  await filtre('sira');
  await expect(page.getByRole('article')).toHaveCount(1);
  await filtre('hadith');
  await expect(page.getByText('Aucun livre dans cette catégorie.')).toBeVisible();
  await filtre('tous');
  await feuilleter(page, livre('Livre inventé'));
  await expect(livre('Livre inventé')).toContainText('PDF – 5 pages');
  await expect(livre('Livre inventé')).toContainText("Aucune page consultée pour l'instant.");
  await expect(livre('Livre inventé').getByRole('img')).toBeVisible();

  // Détails : ce qui manque est dit, jamais inventé. Puis une correction.
  await livre('Livre inventé').getByRole('button', { name: 'Voir les détails' }).click();
  await expect(boite.locator('dl > div', { hasText: 'Traduction' })).toContainText('Traducteur inventé');
  await expect(boite.locator('dl > div', { hasText: 'Éditeur' })).toContainText('Non renseigné');
  await expect(boite.locator('dl > div', { hasText: 'Recherche de mots' })).toContainText('Possible');
  await boite.getByRole('button', { name: 'Modifier' }).click();
  await boite.getByLabel('Note personnelle').fill('Ma note');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(boite).toBeHidden();

  // L'original, à l'octet près.
  await feuilleter(page, livre('Livre inventé'));
  await livre('Livre inventé').getByRole('button', { name: /Options/ }).click();
  const remis = page.waitForEvent('download');
  await boite.getByRole('button', { name: "Télécharger le PDF d'origine" }).click();
  expect((await remis).suggestedFilename()).toBe('essai.pdf');
  expect(sha(readFileSync(await (await remis).path()))).toBe(sha(texte));

  // Lecteur : pages, accès direct, zoom, recherche.
  await livre('Livre inventé').getByRole('link', { name: 'Commencer la lecture' }).click();
  const numero = page.getByLabel('Aller à la page');
  await expect(page.locator('[data-page="1"] .texte-livre')).toContainText('Page 1');
  await page.getByRole('button', { name: 'Page suivante' }).click();
  await expect(numero).toHaveValue('2');
  await page.getByRole('button', { name: 'Page précédente' }).click();
  await expect(numero).toHaveValue('1');
  await expect(page.getByRole('button', { name: 'Page précédente' })).toBeDisabled();
  await numero.fill('5');
  await numero.press('Enter');
  await expect(numero).toHaveValue('5');
  await expect(page.getByRole('button', { name: 'Page suivante' })).toBeDisabled();
  await numero.fill('99');
  await numero.press('Enter');
  await expect(numero).toHaveValue('5');
  const large = () => page.locator('[data-page="5"]').evaluate((e) => e.getBoundingClientRect().width), avant = await large();
  await page.getByRole('button', { name: 'Agrandir' }).click();
  expect(await large()).toBeGreaterThan(avant * 1.2);
  await expect(numero).toHaveValue('5');
  await page.getByRole('button', { name: 'Réduire' }).click();
  await page.getByRole('button', { name: 'Réduire' }).click();
  expect(await large()).toBeLessThan(avant);
  await expect(numero).toHaveValue('5');
  await page.getByRole('button', { name: 'Agrandir' }).click();
  await page.getByRole('button', { name: 'Rechercher' }).click();
  await boite.getByLabel('Mot ou expression').fill('Grenadier');
  await expect(boite.getByRole('status')).toHaveText('1 passage');
  await boite.getByRole('button', { name: /Page 4/ }).click();
  await expect(numero).toHaveValue('4');
  await page.getByRole('button', { name: 'Plein écran' }).click();
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(numero).toHaveCount(0);
  await page.getByRole('button', { name: 'Quitter le plein écran' }).click();
  await expect(numero).toHaveValue('4');

  // La position exacte, au milieu d'une page, revient après fermeture et sans réseau.
  await page.getByRole('region', { name: 'Pages du livre' }).evaluate((z) => { const p = z.querySelector<HTMLElement>('[data-page="3"]')!; z.scrollTop = p.offsetTop + p.offsetHeight * 0.4; });
  await expect(numero).toHaveValue('3');
  await expect.poll(async () => (await etagere(page)).positions.map((p) => p.page)).toEqual([3]);
  const [position] = (await etagere(page)).positions;
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.close();
  await contexte.setOffline(true);
  const p2 = await contexte.newPage();
  p2.on('pageerror', (e) => problemes.push(e.message));
  await p2.goto('./#/religion/bibliotheque');
  const carte = p2.getByRole('article', { name: 'Livre inventé' });
  await feuilleter(p2, carte);
  await expect(carte).toContainText('Page 3 sur 5');
  await expect(carte).toContainText('60 %');
  await carte.getByRole('link', { name: 'Reprendre la lecture' }).click();
  await expect(p2.getByLabel('Aller à la page')).toHaveValue('3');
  await expect(p2.locator('[data-page="3"] .texte-livre')).toContainText('Page 3');
  await p2.waitForTimeout(900);
  expect(Math.abs((await etagere(p2)).positions[0]!.haut - position!.haut)).toBeLessThan(0.01);

  // Livre d'images : il se lit, et l'absence de recherche est dite.
  await p2.goto('./#/religion/bibliotheque');
  await (await feuilleter(p2, p2.getByRole('article', { name: 'Livre numérisé' }))).getByRole('link', { name: 'Commencer la lecture' }).click();
  await p2.getByRole('button', { name: 'Rechercher' }).click();
  await expect(p2.getByRole('dialog')).toContainText("La recherche de mots n'y est donc pas possible.");
  await p2.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  await p2.getByRole('link', { name: 'Retour à Ma bibliothèque' }).click();
  await contexte.setOffline(false);

  // Retirer demande une confirmation, puis passe par la corbeille. Restaurer rend le livre, son PDF et sa page.
  await (await feuilleter(p2, carte)).getByRole('button', { name: /Options/ }).click();
  await p2.getByRole('button', { name: 'Retirer de ma bibliothèque' }).click();
  await p2.getByRole('button', { name: 'Retirer le livre' }).click();
  await expect(carte).toHaveCount(0);
  await p2.getByRole('button', { name: 'Annuler' }).click();
  await feuilleter(p2, carte);
  await expect(carte).toContainText('Page 3 sur 5');
  await (await feuilleter(p2, carte)).getByRole('button', { name: /Options/ }).click();
  await p2.getByRole('button', { name: 'Retirer de ma bibliothèque' }).click();
  await p2.getByRole('button', { name: 'Retirer le livre' }).click();
  await expect(carte).toHaveCount(0);
  expect((await etagere(p2)).pdf).toHaveLength(2);
  // Ajouter de nouveau le même PDF retrouve tout.
  await p2.getByRole('button', { name: 'Ajouter un livre' }).click();
  await p2.getByRole('dialog').getByLabel('Fichier PDF').setInputFiles({ name: 'essai.pdf', mimeType: 'application/pdf', buffer: texte });
  await expect(p2.getByRole('dialog')).toContainText('Ce livre est dans la corbeille.');
  await expect(p2.getByRole('dialog').getByLabel('Note personnelle')).toHaveValue('Ma note');
  await p2.getByRole('button', { name: 'Ajouter à ma bibliothèque' }).click();
  await expect(carte).toContainText('Page 3 sur 5');

  // Rien n'a débordé vers les autres rubriques.
  const fin = await etagere(p2);
  expect([fin.livres.length, fin.ouvrages, fin.autres]).toEqual([2, 0, 0]);
  for (const r of ['cours', 'revisions']) { await p2.goto(`./#/religion/${r}`); await p2.getByRole('main').waitFor(); await expect(p2.getByRole('main')).not.toContainText('Livre inventé'); }
  expect(problemes).toEqual([]);
  await contexte.close();
});

test('ma bibliothèque : pages numérisées en télécopie et en JPEG 2000', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  await page.goto('./#/religion/bibliotheque');
  for (const [nom, b64] of [['Télécopie', CCITT], ['JPEG 2000', JPEG2000]] as const) {
    await ajouterLivre(page, { name: 'x.pdf', buffer: Buffer.from(b64, 'base64') }, { Titre: nom, Auteur: 'Essai' }, 'Hadith');
    await (await feuilleter(page, page.getByRole('article', { name: nom }))).getByRole('link', { name: 'Commencer la lecture' }).click();
    // Noir dans le rectangle, blanc en dessous : l'image est vraiment décodée.
    await expect.poll(() => page.locator('[data-page="1"] canvas').evaluate((c: HTMLCanvasElement) => [0.3, 0.8].map((y) => c.getContext('2d')!.getImageData(c.width / 2, c.height * y, 1, 1).data[0]! > 128))).toEqual([false, true]);
    await page.getByRole('link', { name: 'Retour à Ma bibliothèque' }).click();
    await expect(page.getByRole('article', { name: nom }).getByRole('img')).toBeVisible();
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});

test('ma bibliothèque : copie chiffrée reprise sur un autre appareil, et mise en page', async ({ browser }) => {
  const a = await commencer(browser), pdf = await imprimer(browser, true), phrase = 'quatre mots sans lien';
  await a.page.goto('./#/religion/bibliotheque');
  await ajouterLivre(a.page, { name: 'essai.pdf', buffer: pdf }, { ...LIVRE, 'Note personnelle': 'Ma note' }, 'Hadith');
  await a.page.getByRole('link', { name: 'Commencer la lecture' }).click();
  await a.page.getByLabel('Aller à la page').fill('4');
  await a.page.getByLabel('Aller à la page').press('Enter');
  await expect.poll(async () => (await etagere(a.page)).positions.map((p) => p.page)).toEqual([4]);
  await a.page.goto('./#/reglages');
  await deplier(a.page, 'Faire une copie');
  await a.page.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
  await a.page.getByLabel('La même phrase').fill(phrase);
  const attente = a.page.waitForEvent('download');
  await a.page.getByRole('button', { name: 'Créer la copie' }).click();
  const copie = readFileSync(await (await attente).path());
  expect(copie.toString()).not.toContain('Livre inventé');

  const b = await ouvrir(browser, 820, 1180);
  await b.page.getByLabel('Votre prénom').fill('Autre');
  await b.page.getByRole('button', { name: 'Commencer' }).click();
  await b.page.goto('./#/reglages');
  await deplier(b.page, 'Reprendre une copie');
  await b.page.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: copie });
  await b.page.getByLabel('Phrase secrète de la copie').fill(phrase);
  await b.page.getByRole('button', { name: 'Reprendre cette copie' }).click();
  await expect(b.page.getByText(/Copie reprise/)).toBeVisible();
  expect(await etagere(b.page)).toEqual(await etagere(a.page));
  await b.page.goto('./#/religion/bibliotheque');
  const carte = b.page.getByRole('article', { name: 'Livre inventé' });
  await expect(carte).toContainText('Page 4 sur 5');
  await expect(carte.getByRole('img')).toBeVisible();
  await carte.getByRole('link', { name: 'Reprendre la lecture' }).click();
  await expect(b.page.locator('[data-page="4"] .texte-livre')).toContainText('grenadier');
  await expect(b.page.getByLabel('Aller à la page')).toHaveValue('4');

  // Aucun débordement, de 320 à 1920 pixels, page et lecteur.
  for (const [width, height] of [[320, 640], [360, 800], [430, 932], [820, 1180], [1180, 820], [1440, 900], [1920, 1080], [844, 390]] as const) {
    await b.page.setViewportSize({ width, height });
    for (const p of ['', `/${(await etagere(b.page)).livres[0]!.id}`]) {
      await b.page.goto(`./#/religion/bibliotheque${p}`);
      await b.page.getByRole('main').waitFor();
      await b.page.waitForTimeout(120);
      expect(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} ${p}`).toBe(true);
    }
  }
  expect([...a.problemes, ...b.problemes]).toEqual([]);
  await a.contexte.close();
  await b.contexte.close();
});

test('ma bibliothèque : la barre du bas ne cache rien, du petit téléphone à la tablette', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser), cdp = await contexte.newCDPSession(page);
  await page.goto('./#/religion/bibliotheque');
  await ajouterLivre(page, { name: 'a.pdf', buffer: await imprimer(browser, true) }, { Titre: 'Livre inventé au titre assez long', Auteur: 'Auteur inventé' }, 'Histoires des prophètes');
  await ajouterLivre(page, { name: 'b.pdf', buffer: await imprimer(browser, false) }, { Titre: 'Deuxième', Auteur: 'Auteur' }, 'Hadith');
  for (const nom of ['Livre inventé au titre assez long', 'Deuxième']) {
    await (await feuilleter(page, page.getByRole('article', { name: nom }))).getByRole('link', { name: 'Commencer la lecture' }).click();
    await page.getByRole('button', { name: 'Page suivante' }).click();
    await page.getByRole('link', { name: 'Retour à Ma bibliothèque' }).click();
  }
  for (const [nom, width, height, marge] of [['petit', 320, 568, 0], ['compact', 360, 640, 0], ['avec bouton', 375, 667, 0], ['courant', 390, 844, 34], ['grand', 430, 932, 34], ['petit couché', 568, 320, 0], ['compact couché', 667, 375, 0], ['courant couché', 844, 390, 21], ['grand couché', 932, 430, 21], ['tablette', 820, 1180, 20], ['tablette couchée', 1024, 768, 20], ['grande tablette', 1180, 820, 20], ['ordinateur', 1440, 900, 0]] as const) {
    await page.setViewportSize({ width, height });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: marge } });
    await page.goto('./#/religion/bibliotheque');
    await page.reload();
    // Sur téléphone, les livres se feuillettent, sans le décor du bas : chaque page est contrôlée.
    const etroit = width < 620, suivants = page.getByRole('button', { name: 'Livres suivants' });
    if (!etroit) await expect(page.getByRole('article').getByRole('img')).toHaveCount(2);
    for (let vus = 0; vus < 2;) {
      await expect(page.getByRole('article').getByRole('img').first()).toBeVisible();
      vus += await page.getByRole('article').count();
      const r = await page.evaluate(() => {
        const barre = [...document.querySelectorAll('nav.barre')].find((n) => getComputedStyle(n).display !== 'none'), limite = barre ? barre.getBoundingClientRect().top : innerHeight, tete = document.querySelector('.tete')?.getBoundingClientRect().bottom ?? 0;
        scrollTo(0, document.documentElement.scrollHeight);
        const cartes = [...document.querySelectorAll('.livre-biblio')].filter((c) => c.checkVisibility()), place = limite - Math.max(...cartes.map((c) => c.getBoundingClientRect().bottom)), decor = limite - (document.querySelector('.horizon-biblio')?.getBoundingClientRect().bottom ?? 0);
        // Chaque élément des cartes peut venir entièrement entre l'en-tête et la barre, et y reçoit le toucher.
        const caches = cartes.flatMap((c) => [...c.querySelectorAll<HTMLElement>('h2, .infos-biblio p, .ligne-biblio, .suivi-biblio > .discret, .actions > *, .suite-biblio')]).filter((e) => {
          e.scrollIntoView({ block: 'end' });
          const b = e.getBoundingClientRect(), dessus = document.elementFromPoint(b.left + b.width / 2, b.bottom - 3);
          return b.bottom > limite - (barre ? 8 : -1) || b.top < tete || !(e === dessus || e.contains(dessus) || dessus?.contains(e));
        }).map((e) => e.textContent);
        return { place, decor, caches, large: document.documentElement.scrollWidth <= innerWidth };
      });
      if (process.env.MESURE) { console.log(nom, JSON.stringify(r)); break; }
      expect(r, nom).toMatchObject({ caches: [], large: true });
      expect(r.place, nom).toBeGreaterThanOrEqual(16);
      expect(Math.round(r.decor), nom).toBeGreaterThanOrEqual(width < 1100 ? 8 : 0);
      if (vus < 2) await suivants.click();
    }
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
