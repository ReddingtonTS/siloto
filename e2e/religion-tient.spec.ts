import { expect, test, type Page } from '@playwright/test';
import { deposer, id } from './finances-donnees.ts';
import { ouvrir, photo } from './sans-compte.ts';
import { idSourate, ID_REGLAGE_MEMO } from '../src/partage/memorisation.ts';

const MAINTENANT = new Date('2026-08-31T10:00:00Z'), creeLe = '2026-08-01T08:00:00.000Z', L = (n: number) => Array.from({ length: n }, (_, i) => i);
type Fiche = [string, string, object];
const jeune = (jour: string, genre = 'volontaire'): Fiche => [`${jour.replaceAll('-', '')}-0000-8000-8000-000000000003`, 'jeune', { jour, genre }];
const PEU: Fiche[] = [jeune('2026-08-24'), [idSourate(1), 'sourate', { numero: 1, etat: 'memorisee' }], [ID_REGLAGE_MEMO, 'reglageMemo', { sourate: 88, de: 4, a: 4 }]];
/** Un mois de six semaines avec un jeûne le jour regardé et une ancienne note, et des listes qui ne tiennent pas d'un coup. */
const BEAUCOUP: Fiche[] = [
  jeune('2026-08-31'), jeune('2026-08-03', 'rattrapage'), ...PEU,
  ...L(20).map((i): Fiche => [idSourate(95 + i), 'sourate', { numero: 95 + i, etat: i % 3 ? 'memorisee' : 'aRevoir', revueLe: null }]),
  ...L(12).map((i): Fiche => [id(100 + i), 'cours', { titre: `Cours inventé numéro ${i + 1}`, texte: null, source: 'Livre inventé, page 3', lien: null }]),
  ...L(14).map((i): Fiche => [id(200 + i), 'carte', { coursId: id(100), matiere: 'sciences', question: `Question inventée numéro ${i + 1}, assez longue pour deux lignes ?`, reponse: 'Réponse', source: 'Livre inventé', boite: i % 4, prochaine: i ? '2026-09-04' : '2026-08-30', creeLe }]),
  ...L(9).map((i): Fiche => [id(300 + i), 'livre', { titre: `Livre inventé au titre un peu long ${i + 1}`, auteur: 'Auteur inventé', categorie: i % 2 ? 'hadith' : 'prophetes', pages: 82, octets: 1000, nomFichier: 'x.pdf', empreinte: 'a'.repeat(64), creeLe }]),
  ...L(12).map((i): Fiche => [id(400 + i), 'signetCoran', { page: 20 + i * 31, creeLe }]),
];
/** La page ne défile pas, et rien ne dépasse, n'est coupé ni ne passe sous la barre du bas. */
const tient = () => {
  const main = document.querySelector('main')!, barre = document.querySelector('nav.barre')!.getBoundingClientRect().top, vus = [...main.querySelectorAll<HTMLElement>('*')].filter((e) => e.getClientRects().length && !e.closest('svg, dialog, .lu-biblio'));
  const nom = (e: HTMLElement) => `${e.className || e.tagName} ${e.textContent!.slice(0, 40)}`, r = (e: Element) => e.getBoundingClientRect();
  return {
    defile: document.documentElement.scrollHeight - innerHeight, deborde: document.documentElement.scrollWidth > innerWidth,
    caches: vus.filter((e) => r(e).bottom > barre || r(e).right > innerWidth || r(e).left < 0).map(nom),
    sortis: vus.filter((e) => e.matches('.carte, .plaque-memo, .case-memo, .rangee-memo') && [...e.querySelectorAll('*')].some((x) => x.getClientRects().length && r(x).bottom > r(e).bottom + 1)).map(nom),
    coupes: vus.filter((e) => e.matches('h1, h2, strong, small, p, span, dt, dd, button, a') && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map(nom),
    petits: vus.filter((e) => e.matches('button, a, input, select') && !e.closest('.jours-jeunes, p')).filter((e) => r(e).height < 43.5 || r(e).width < 43.5).map(nom), jours: vus.filter((e) => e.matches('.jours-jeunes button') && r(e).height < 30.5).length,
  };
};
const RIEN = { defile: 0, deborde: false, caches: [], sortis: [], coupes: [], petits: [], jours: 0 };
const PARTIES = [['coran', 'Lecture'], ['memorisation', 'Mémorisation'], ['jeunes', 'Jeûnes'], ['cours', 'Mes cours'], ['revisions', 'Révisions'], ['bibliotheque', 'Ma bibliothèque']] as const;
const entrer = async (page: Page, fiches: Fiche[]) => {
  await page.getByLabel('Votre prénom').fill('Camille');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.getByRole('main').getByRole('heading', { name: /Camille/ }).waitFor();
  await page.clock.setFixedTime(MAINTENANT);
  await deposer(page, fiches);
};
/** Avance jusqu'au bout et rend tout ce qui a été montré, sans saut ni doublon. */
async function parcourir(page: Page, suivant: string, elements: string) {
  const lus: string[] = [], bouton = page.getByRole('button', { name: suivant });
  for (let i = 0; i < 60; i++) {
    lus.push(...(await page.locator(elements).filter({ visible: true }).allTextContents()));
    if (!(await bouton.isVisible()) || (await bouton.isDisabled())) break;
    await bouton.click();
  }
  expect(new Set(lus).size, 'doublon').toBe(lus.length);
  return lus.length;
}

for (const [nom, width, height] of [['360', 360, 740], ['375', 375, 744], ['407', 407, 807], ['430', 430, 932]] as const) {
  for (const [quantite, fiches] of [['peu', PEU], ['beaucoup', BEAUCOUP]] as const) test(`les six rubriques de Religion tiennent à l'écran, ${quantite} de données, téléphone simulé ${nom}`, async ({ browser }) => {
    const { contexte, page, problemes } = await ouvrir(browser, width, height, true);
    await entrer(page, fiches);
    for (const [partie, titre] of PARTIES) {
      await page.goto(`./#/religion/${partie}`);
      await expect(page.getByRole('heading', { name: titre, level: 1 })).toBeVisible();
      await page.waitForTimeout(250);
      await photo(page, `rt-${partie}-${quantite}-${nom}`);
      expect.soft(await page.evaluate(tient), `${partie} ${quantite} ${nom}`).toEqual(RIEN);
    }
    if (quantite === 'beaucoup') {
      for (const [partie, suivant, elements, total] of [['coran', 'Signets suivants', '.liste-r li', 12], ['memorisation', 'Sourates suivantes', '.case-memo', 114], ['cours', 'Fiches suivantes', '.liste-r article', 12], ['revisions', 'Cartes suivantes', '.liste-r article', 14], ['bibliotheque', 'Livres suivants', '.livre-biblio', 9]] as const) {
        await page.goto(`./#/religion/${partie}`);
        await page.locator(elements).first().waitFor();
        await page.waitForTimeout(150);
        expect(await parcourir(page, suivant, elements), partie).toBe(total);
        expect.soft(await page.evaluate(tient), `${partie}, fin ${nom}`).toEqual(RIEN);
      }
    }
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}

test('sur téléphone, le nom de la rubrique ouvre les six, et tout reste à portée', async ({ browser }) => {
  const { contexte, page, problemes } = await ouvrir(browser, 375, 744, true), boite = page.getByRole('dialog');
  await entrer(page, BEAUCOUP);
  await page.goto('./#/religion');
  for (const [, titre] of [...PARTIES.slice(1), PARTIES[0]]) {
    await page.getByRole('heading', { level: 1 }).getByRole('button').click();
    await photo(page, 'rt-choix');
    await boite.getByRole('link', { name: titre, exact: true }).click();
    await expect(boite).toHaveCount(0);
    await expect(page.getByRole('heading', { name: titre, level: 1 })).toBeVisible();
  }

  // Jeûnes : rappels et historique dans leur fenêtre ; une suppression s'y annule.
  await page.goto('./#/religion/jeunes');
  await page.getByRole('button', { name: 'Rappels de jeûne' }).click();
  await boite.getByRole('switch', { name: /Dimanche/ }).click();
  await boite.getByRole('button', { name: 'Programmer un rappel' }).click();
  await boite.last().getByRole('button', { name: /\s9 septembre/ }).click();
  await boite.last().getByRole('button', { name: 'Programmer', exact: true }).click();
  await expect(boite).toHaveCount(1);
  await boite.getByRole('button', { name: /^Modifier le rappel/ }).click();
  await boite.last().getByRole('button', { name: 'Supprimer' }).click();
  await expect(boite).toHaveCount(1);
  await photo(page, 'rt-rappels');
  await boite.getByRole('button', { name: 'Annuler' }).click();
  await expect(boite.getByRole('button', { name: /^Modifier le rappel/ })).toBeVisible();
  await boite.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('button', { name: 'Rappels de jeûne, actifs' })).toBeVisible();
  await page.getByRole('button', { name: 'Mois précédent' }).click();
  await page.getByRole('button', { name: 'Mon historique' }).click();
  await boite.getByRole('button', { name: /^Août 2026/ }).click();
  await expect(boite).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Août 2026' })).toBeVisible();

  // Mémorisation : la place se retrouve au retour d'une sourate, un autre choix repart du début.
  await page.goto('./#/religion/memorisation');
  const cases = page.locator('.case-memo').filter({ visible: true }), compte = page.locator('.feuillets [role=status]');
  await page.getByRole('button', { name: 'Sourates suivantes' }).click();
  const ici = await compte.textContent();
  await cases.first().click();
  await page.getByRole('link', { name: 'Retour à la vue générale de Mémorisation' }).click();
  await expect(compte).toHaveText(ici!);
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await boite.getByLabel('Rechercher une sourate').fill('caverne');
  await photo(page, 'rt-options');
  await boite.getByRole('button', { name: 'Voir 1 sourate' }).click();
  await expect(cases).toHaveCount(1);
  await expect(cases).toContainText('Al Kahf');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await boite.getByLabel('Rechercher une sourate').fill('');
  await boite.getByLabel('Rechercher une sourate').press('Enter');
  await page.getByRole('button', { name: /^À réviser/ }).click();
  await photo(page, 'rt-reviser');
  expect(await page.evaluate(tient)).toEqual(RIEN);
  const total = Number((await compte.textContent())!.split(' sur ')[1]);
  await page.getByRole('button', { name: /^Revue aujourd'hui/ }).first().click();
  await expect(compte).toContainText(`sur ${total - 1}`);

  // Dès la largeur d'une tablette, rien ne change.
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.getByRole('group', { name: 'Parties de Religion' }).getByRole('link')).toHaveCount(6);
  // Ouvrir une sourate lit les minutages de la récitation, comme avant.
  expect(problemes.filter((x) => !x.startsWith('GET https://www.mp3quran.net/'))).toEqual([]);
  await contexte.close();
});
