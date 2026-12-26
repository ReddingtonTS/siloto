import { expect, test, type Page } from '@playwright/test';
import { aller } from './navigation.ts';
import { commencer } from './sans-compte.ts';

const jour = new Date().toLocaleDateString('sv', { timeZone: 'Europe/Paris' }), LE = `${jour}T08:00:00.000Z`;
const evenement = (n: number, titre: string) => [`00000000-0000-4000-8000-0000000000${10 + n}`, 'evenement', { titre, jour, genre: 'personnel', repetition: 'jamais', creeLe: LE }];
const FICHES = [
  ['00000000-0000-8000-8000-000000000002', 'reglagePriere', { lieu: 'Paris', latitude: 48.86, longitude: 2.35, methode: 'france12', asr: 'standard', ete: 'proportion', ajustements: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 } }],
  evenement(1, 'Première activité'), evenement(2, 'Deuxième activité'),
];
const semer = (page: Page) => page.evaluate(({ l, le }) => new Promise<void>((fini, rate) => {
  const o = indexedDB.open('siloto');
  o.onerror = () => rate(o.error);
  o.onsuccess = () => {
    const t = o.result.transaction('fiches', 'readwrite');
    for (const [id, type, champs] of l) t.objectStore('fiches').put({ id, type, champs, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: le });
    t.oncomplete = () => { o.result.close(); fini(); };
  };
}), { l: FICHES, le: LE });

test('sur téléphone, le programme du jour et les six espaces se voient sans défiler', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser, 400, 793);
  await expect(page.getByRole('main')).toBeVisible();
  await semer(page);
  await page.reload();
  const barre = page.getByRole('navigation', { name: 'Navigation principale' });
  const haut = async () => (await barre.boundingBox())!.y;

  for (const [width, height] of [[360, 740], [390, 664], [400, 793], [430, 932]] as const) {
    await page.setViewportSize({ width, height });
    await aller(page, 'Accueil');
    const lignes = page.getByRole('region', { name: 'Programme du jour' }).getByRole('listitem');
    await expect(lignes).toHaveCount(2);
    await expect(page.locator('.stations > span')).toHaveCount(5);
    const l = (await lignes.nth(1).boundingBox())!;
    expect(l.y + l.height, `programme ${width}`).toBeLessThanOrEqual(await haut());

    await page.getByRole('link', { name: 'Menu', exact: true }).click();
    const cartes = page.getByRole('main').getByRole('link');
    await expect(cartes).toHaveCount(6);
    const b = await Promise.all((await cartes.all()).map(async (c) => (await c.boundingBox())!)), un = b[0]!, dernier = b[5]!;
    expect(dernier.y + dernier.height, `espaces ${width}`).toBeLessThanOrEqual(await haut());
    // Salat et Projets ont la taille des autres, sur la même rangée.
    expect(b[1]!.y).toBe(un.y);
    for (const c of b) expect(Math.abs(c.width - dernier.width)).toBeLessThan(1);
    if (height > 780) for (const c of b) expect(Math.abs(c.width - c.height), `carré ${width}`).toBeLessThan(12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});

test('sur téléphone, le haut des pages laisse vite la place au contenu', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser, 400, 793);
  await expect(page.getByRole('main')).toBeVisible();
  // Ce que l'on vient lire commence dans les deux premiers cinquièmes de l'écran.
  for (const [adresse, contenu, limite] of [['finances', '.budgets-mois', 360], ['religion', '.entete + *', 160], ['sport', '.cartes-s', 240], ['famille', '.panneau', 160]] as const) {
    await page.goto(`./#/${adresse}`);
    expect((await page.locator(contenu).first().boundingBox())!.y, adresse).toBeLessThan(limite);
  }
  // Rien n'a disparu : chaque commande garde son nom et sa place pour le doigt.
  for (const [adresse, role, noms] of [
    ['finances', 'link', ['Revenus du mois', 'Dépenses du mois', 'Voir les bilans']], ['finances', 'button', ['Ajouter une opération']], ['famille', 'button', ['Prévoir un moment']],
    ['sport', 'link', ['Mes activités', 'Mes vélos', 'Mon poids', 'Mes statistiques']], ['religion', 'link', ['Lecture', 'Mémorisation', 'Jeûnes', 'Mes cours', 'Révisions', 'Ma bibliothèque']],
  ] as const) for (const width of [320, 400]) {
    await page.setViewportSize({ width, height: 793 });
    await page.goto(`./#/${adresse}`);
    // Dans Religion, le titre ouvre la liste des rubriques.
    if (adresse === 'religion' && !(await page.getByRole('dialog').count())) await page.getByRole('button', { name: 'Lecture', exact: true }).click();
    for (const name of noms) {
      const c = page.getByRole('main').getByRole(role, { name, exact: true }).first();
      await expect(c).toBeVisible();
      const b = (await c.boundingBox())!;
      expect(Math.min(b.width, b.height), `${name} ${width}`).toBeGreaterThanOrEqual(44);
      expect(await c.evaluate((e) => [e, ...e.querySelectorAll('span:not(.possessif-s, .mot-fa)')].every((x) => x.scrollWidth <= x.clientWidth + 1 || getComputedStyle(x).display === 'inline')), `${name} coupé ${width}`).toBe(true);
    }
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});

test('sur téléphone, Finances, Sport et Famille se parcourent en glissant, un bloc par écran', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser, 400, 793), place = page.locator('.place-p'), main = page.getByRole('main');
  await expect(main).toBeVisible();
  const cdp = await contexte.newCDPSession(page);
  const glisser = async (sens: 1 | -1) => {
    const doigt = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: 560 }] });
    await doigt('touchStart', 200 + 130 * sens);
    for (let i = 1; i <= 10; i++) await doigt('touchMove', 200 + 130 * sens - 26 * sens * i);
    await doigt('touchEnd');
  };
  for (const [adresse, total, dernier] of [['finances', 4, 'Dons et zakat'], ['sport', 5, 'Statistiques du mois'], ['famille', 3, 'Foyer']] as const) {
    await page.goto(`./#/${adresse}`);
    await expect(place).toHaveText(`1 sur ${total}`);
    // La page elle-même ne défile pas : tout tient au-dessus de la barre, et le bord du bloc suivant dépasse.
    expect(await page.evaluate(() => ({ defile: document.documentElement.scrollHeight > innerHeight, deborde: document.documentElement.scrollWidth > innerWidth, cache: document.querySelector('.place-p')!.getBoundingClientRect().bottom > document.querySelector('nav.barre')!.getBoundingClientRect().top })), adresse).toEqual({ defile: false, deborde: false, cache: false });
    for (let i = 2; i <= total; i++) { await glisser(1); await expect(place).toHaveText(`${i} sur ${total}`); }
    await expect(main.getByText(dernier, { exact: true }).last()).toBeInViewport({ ratio: 1 });
    await glisser(-1);
    await expect(place).toHaveText(`${total - 1} sur ${total}`);
  }
  // Au retour d'une autre page, on retrouve le bloc que l'on regardait.
  await aller(page, 'Accueil');
  await page.goto('./#/famille');
  await expect(place).toHaveText('2 sur 3');
  // Dès la largeur d'une tablette, rien ne glisse.
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(place).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Foyer' })).toBeInViewport();
  expect(problemes).toEqual([]);
  await contexte.close();
});
