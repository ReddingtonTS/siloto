import { expect, test, type Page } from '@playwright/test';
import { ouvrir, photo } from './sans-compte.ts';

const MAINTENANT = new Date('2026-12-24T09:24:00Z'), creeLe = '2026-12-01T08:00:00.000Z';
const id = (n: number) => `7d0f7a34-6a0c-4c50-9d3c-0d6f1d1f${String(n).padStart(4, '0')}`;
type Semee = readonly [string, string, object];
const mois = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
/** Données fictives. */
const FICHES: Semee[] = [
  ...Array.from({ length: 24 }, (_, i): Semee => [id(100 + i), 'priere', { jour: mois(i + 1), fajr: 'faite', dhuhr: 'faite', asr: i % 4 ? 'faite' : 'rattrapee', maghrib: 'faite' }]),
  ...[3, 12, 23].map((n): Semee => [id(200 + n), 'activite', { jour: mois(n), sport: 'velo', distanceM: 10_000 * n, dureeS: 3_600, creeLe }]), ...[2, 23].map((n): Semee => [id(300 + n), 'mouvement', { sens: 'depense', montantCentimes: 100 * n, jour: mois(n), libelle: 'Courses', creeLe }]),
  [id(1), 'proche', { nom: 'Louise', creeLe }], [id(2), 'echange', { procheId: id(1), jour: mois(22), genre: 'appel', creeLe }],
  [id(3), 'evenement', { titre: 'Repas', jour: mois(23), genre: 'famille', repetition: 'jamais', creeLe }], [id(4), 'suivi', { evenementId: id(3), jour: mois(23), fait: true }],
  [id(5), 'habitude', { nom: 'Marcher trente minutes en fin de journée', rythme: 'jour', creeLe }], [id(6), 'pointage', { habitudeId: id(5), jour: mois(21), fait: true }],
];

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const fiches = (page: Page) => page.evaluate(() => new Promise<{ id: string; type: string; champs: Record<string, unknown>; supprimeLe: string | null }[]>((fini) => { const o = indexedDB.open('siloto'); o.onsuccess = () => { const r = o.result.transaction('fiches').objectStore('fiches').getAll(); r.onsuccess = () => { o.result.close(); fini(r.result); }; }; }));

async function preparer(semees: Semee[], ...a: Parameters<typeof ouvrir>) {
  const r = await ouvrir(...a), { page } = r;
  await page.getByLabel('Votre prénom').fill('Camille');
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.getByRole('main').getByRole('heading', { name: /Camille/ }).waitFor();
  await page.clock.setFixedTime(MAINTENANT);
  if (semees.length) await page.evaluate((l) => new Promise<void>((fini) => {
    const o = indexedDB.open('siloto');
    o.onsuccess = () => { const t = o.result.transaction('fiches', 'readwrite'); for (const [i, type, champs] of l) t.objectStore('fiches').put({ id: i, type, champs, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: '2026-12-24T08:00:00.000Z' }); t.oncomplete = () => { o.result.close(); fini(); }; };
  }), semees);
  await page.goto('./#/bilans');
  await page.reload();
  await page.getByRole('heading', { name: 'Bilans', level: 1 }).waitFor();
  return r;
}

test('bilans : chaque période, ses mots, et rien d’inventé', async ({ browser }) => {
  const { contexte, page, problemes } = await preparer(FICHES, browser, 820, 1180), avant = await fiches(page), periode = (name: string) => page.getByRole('group', { name: 'Période' }).getByRole('button', { name, exact: true });
  await expect(periode('Semaine')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Du 21 décembre au 27 décembre' })).toBeVisible();
  await expect(region(page, 'Sport et poids')).toContainText('230 km');
  await expect(region(page, 'Liens')).toContainText(/Proches1 échange.*Moments1 moment réalisé/);
  await expect(region(page, 'Argent')).toContainText(/Dépenses23,00\s€.*RevenusRien de noté/);
  await expect(page.getByRole('button', { name: 'Période suivante' })).toBeDisabled();
  await page.getByRole('button', { name: 'Période précédente' }).click();
  await expect(region(page, 'Sport et poids')).toContainText('SportRien de noté');
  await expect(region(page, 'Liens')).toContainText('MomentsRien de noté');
  await expect(region(page, 'Habitudes')).toHaveCount(0);
  await page.getByRole('button', { name: 'Période suivante' }).click();
  await periode('Mois').click();
  await expect(region(page, 'Spiritualité')).toContainText('90 faites, 6 rattrapées');
  await expect(region(page, 'Spiritualité')).toContainText('24 prières non renseignées');
  await expect(region(page, 'Sport et poids')).toContainText('380 km');
  await expect(page.getByRole('img', { name: 'Distance parcourue' })).toBeVisible();
  // Regarder un bilan n'enregistre rien.
  expect(await fiches(page)).toEqual(avant);
  await page.getByLabel('Vos mots sur cette période').fill('Un mois calme');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Enregistré.')).toBeVisible();
  await periode('Année').click();
  await expect(page.getByLabel('Vos mots sur cette période')).toHaveValue('');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await contexte.setOffline(true);
  await page.reload();
  await periode('Mois').click();
  await expect(page.getByLabel('Vos mots sur cette période')).toHaveValue('Un mois calme');
  expect(problemes.filter((p) => !/ERR_INTERNET_DISCONNECTED/.test(p))).toEqual([]);
  await contexte.close();
});

for (const [nom, width, height] of [['telephone-320', 320, 568], ['telephone-360', 360, 640], ['telephone-390', 390, 844], ['telephone-430', 430, 932], ['telephone-paysage', 844, 390], ['tablette-portrait', 820, 1180], ['tablette-paysage', 1180, 820], ['portable', 1366, 768], ['grand-ecran', 1920, 1080]] as const) {
  test(`Bilans, écran simulé ${nom}`, async ({ browser }) => {
    const { contexte, page, problemes } = await preparer(FICHES, browser, width, height, nom !== 'portable'), mobile = nom.startsWith('telephone');
    if (mobile) await (await contexte.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } });
    // La barre se mesure à l'ouverture : sur un vrai téléphone, la zone de sécurité est déjà là.
    await page.reload();
    for (const a of ['bilans']) {
      await page.goto(`./#/${a}`);
      await expect(page.locator('main.page-bilans .panneau').first()).toBeVisible();
      await page.getByRole('button', { name: 'Mois', exact: true }).click();
      await photo(page, `bi-${nom}`);
      await page.waitForTimeout(120);
      expect(await page.evaluate(() => {
        const main = document.querySelector('main.page-bilans')!, vus = [...main.querySelectorAll<HTMLElement>('button, a, summary')].filter((e) => e.getClientRects().length && e.checkVisibility()), nomDe = (e: Element) => `${e.textContent || e.getAttribute('aria-label')} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`;
        const barre = document.querySelector('nav.barre')!.getBoundingClientRect(), limite = barre.height ? barre.top : innerHeight, caches: string[] = [], rects = (e: Element) => { const r = [...e.getClientRects()]; return r.length ? r : [...e.children].flatMap((x) => [...x.getClientRects()]); };
        for (const e of vus) { e.scrollIntoView({ block: 'nearest' }); const r = rects(e)[0]!, la = document.elementFromPoint(r.left + r.width / 2, r.bottom - 4); if (r.bottom > limite + 1 || !e.contains(la)) caches.push(nomDe(e)); }
        scrollTo(0, document.documentElement.scrollHeight);
        const bas = Math.max(...[...main.querySelectorAll('*')].filter((e) => e.getClientRects().length && e.checkVisibility() && !e.closest('.paysage-fa')).map((e) => e.getBoundingClientRect().bottom));
        scrollTo(0, 0);
        return {
          deborde: document.documentElement.scrollWidth > innerWidth, finVisible: bas <= limite, caches, petits: vus.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 35; }).map(nomDe),
          coupes: [...main.querySelectorAll<HTMLElement>('h1, h2, strong, p, span, button, a')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map(nomDe),
        };
      }), `${a} ${nom}`).toEqual({ deborde: false, finVisible: true, caches: [], petits: [], coupes: [] });
    }
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}
