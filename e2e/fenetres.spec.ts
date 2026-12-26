import { expect, test, type Page } from '@playwright/test';
import { commencer, photo } from './sans-compte.ts';

/** Une fenêtre de chaque rubrique, ouverte sans aucune donnée. Celles de Sport sont dans sport.spec.ts. */
const FENETRES: [string, string, string | RegExp, string | RegExp][] = [
  ['salat', 'salat', 'Régler les horaires', 'Enregistrer'], ['jeune', 'religion/jeunes', 'Enregistrer un jeûne', 'Enregistrer'], ['rappel', 'religion/jeunes', 'Programmer un rappel', 'Programmer'],
  ['cours', 'religion/cours', /^Ajouter un cours/, 'Enregistrer'], ['finances', 'finances', 'Ajouter une opération', 'Enregistrer'], ['budget', 'finances/budgets', 'Ajouter un budget', /^(Enregistrer|Ajouter|Créer)/],
  ['famille', 'famille', 'Prévoir un moment', 'Enregistrer'], ['projets', 'projets', 'Nouveau projet', 'Enregistrer'],
];
async function ouvrirFenetre(page: Page, adresse: string, bouton: string | RegExp) {
  await page.goto(`./#/${adresse}`);
  // Sur téléphone, les rappels de jeûne ont leur fenêtre.
  const rappels = page.locator('.haut-jeunes').getByRole('button', { name: /^Rappels de jeûne/ });
  await page.locator('.stats-jeunes').or(page.locator('main:not(.page-jeunes)')).first().waitFor();
  if (bouton === 'Programmer un rappel' && await rappels.isVisible()) await rappels.click();
  await page.getByRole('main').getByRole('button', { name: bouton, exact: true }).first().click();
}
// La dernière ouverte : sur téléphone, celle d'un rappel vient par-dessus celle des rappels de jeûne.
const boite = (page: Page) => page.getByRole('dialog').last();

async function toutFermer(page: Page) {
  const ouvertes = page.getByRole('dialog');
  for (let n = await ouvertes.count(); n > 0; n--) {
    await boite(page).getByRole('button', { name: 'Fermer' }).click();
    await expect(ouvertes).toHaveCount(n - 1);
  }
}

/** Le titre, « Fermer » et la commande principale se touchent du début à la fin, et aucun champ ne finit derrière. */
async function verifier(page: Page, quoi: string, commande: string | RegExp) {
  await expect(boite(page).getByRole('button', { name: commande }).last()).toBeVisible();
  const principal = await boite(page).getByRole('button', { name: commande }).last().elementHandle();
  for (const part of [0, 0.5, 1]) {
    const r = await boite(page).evaluate((d, [p, b]) => {
      d.scrollTop = (d.scrollHeight - d.clientHeight) * (p as number);
      const bas = innerHeight - parseFloat(getComputedStyle(d).getPropertyValue('--clavier'));
      const touche = (e: Element) => { const x = e.getBoundingClientRect(); return x.top >= 0 && x.bottom <= bas + 1 && x.left >= 0 && x.right <= innerWidth && x.height >= 44 && e.contains(document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2)); };
      return { fermer: touche(d.querySelector('[aria-label=Fermer]')!), commande: touche(b as Element), dansEcran: d.getBoundingClientRect().top >= 0, deborde: d.scrollWidth > d.clientWidth };
    }, [part, principal] as const);
    expect(r, `${quoi}, ${part}`).toEqual({ fermer: true, commande: true, dansEcran: true, deborde: false });
  }
  expect(await boite(page).evaluate((d, b) => [...d.querySelectorAll<HTMLElement>('input, select, textarea')].filter((e) => { if (!e.checkVisibility()) return false; e.scrollIntoView({ block: 'nearest' }); return e.getBoundingClientRect().bottom > (b as Element).closest('.actions')!.getBoundingClientRect().top + 1; }).map((e) => e.getAttribute('name')), principal), `${quoi}, champs`).toEqual([]);
}

for (const [nom, width, height] of [['telephone-etroit', 320, 640], ['telephone', 393, 852], ['tablette', 820, 1180], ['paysage', 844, 390], ['ordinateur', 1366, 768]] as const) {
  test(`fenêtres de chaque rubrique, écran simulé ${nom}`, async ({ browser }) => {
    const { contexte, page, problemes } = await commencer(browser, width, height);
    for (const [quoi, adresse, bouton, commande] of FENETRES) {
      await ouvrirFenetre(page, adresse, bouton);
      await verifier(page, `${quoi} ${nom}`, commande);
      await photo(page, `fenetre-${quoi}-${nom}`);
      await toutFermer(page);
    }
    expect(problemes).toEqual([]);
    await contexte.close();
  });
}

test('le clavier du téléphone : la fenêtre se range au-dessus, le champ et les commandes restent visibles', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser, 393, 852);
  // Un navigateur d'essai n'a pas de clavier : la place visible est réduite comme le fait un téléphone.
  const clavier = (h: number) => page.evaluate((x) => { Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - x }); visualViewport!.dispatchEvent(new Event('resize')); }, h);
  for (const [quoi, adresse, bouton, commande] of FENETRES) {
    await clavier(0);
    await ouvrirFenetre(page, adresse, bouton);
    const champ = boite(page).locator('textarea, input[type=text], input:not([type])').filter({ visible: true }).last();
    if (await champ.count()) await champ.focus();
    await clavier(320);
    expect(await boite(page).evaluate((d) => d.getBoundingClientRect().bottom <= innerHeight - 320 + 1), quoi).toBe(true);
    if (await champ.count()) expect(await champ.evaluate((e) => { const r = e.getBoundingClientRect(), d = e.closest('dialog')!; return e !== document.activeElement || (r.bottom <= innerHeight - 320 && r.top >= d.getBoundingClientRect().top); }), `${quoi}, champ`).toBe(true);
    await verifier(page, `${quoi} avec clavier`, commande);
    await toutFermer(page);
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
