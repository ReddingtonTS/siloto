import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { commencer, photo } from './sans-compte.ts';

// Le Chromium allégé des essais refuse toujours les notifications : il faut le navigateur entier.
test.use(process.env.CHROMIUM ? {} : { channel: 'chromium' });

/**
 * Note chaque notification que le navigateur dit avoir affichée depuis l'ouverture de la page.
 * Interroger `getNotifications` pendant l'envoi la fait perdre dans Chromium (79 fois sur 80) : l'essai ne l'appelle qu'ensuite.
 */
const surveiller = (contexte: BrowserContext) => contexte.addInitScript(() => {
  const envoyees: string[] = []; Object.assign(window, { envoyees });
  const p = ServiceWorkerRegistration.prototype, montrer = p.showNotification;
  p.showNotification = async function (titre, options) { await montrer.call(this, titre, options); envoyees.push(options?.body ?? ''); };
});
const envoyees = (page: Page) => page.evaluate(() => (window as unknown as { envoyees: string[] }).envoyees);
const affichees = (page: Page) => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.body));
const ouvrirJeunes = async (page: Page) => { await page.goto('./#/religion/jeunes'); await page.reload(); await expect(page.getByRole('heading', { name: 'Jeûnes', level: 1 })).toBeVisible(); };

test('rappels : choix, horaires, suspension et notification', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  await contexte.grantPermissions(['notifications']);
  await surveiller(contexte);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.clock.install({ time: new Date('2026-12-20T21:40:00+01:00') });
  await ouvrirJeunes(page);
  const dimanche = page.getByRole('switch', { name: /Dimanche/ }), mercredi = page.getByRole('switch', { name: /Mercredi/ });
  await expect(dimanche).not.toBeChecked();
  await dimanche.click();
  await expect(dimanche).toBeChecked();
  await expect(mercredi).not.toBeChecked();

  await page.getByRole('button', { name: 'Configurer les rappels' }).click();
  const boite = page.getByRole('dialog');
  await expect(boite).toContainText('Fermé, il ne peut rien envoyer');
  await boite.getByLabel('Dimanche, pour le lundi').fill('21:45');
  await photo(page, 'j5-reglages');
  const fichier = page.waitForEvent('download');
  await boite.getByRole('button', { name: "Ajouter à l'agenda" }).click();
  expect((await fichier).suggestedFilename()).toBe('rappels-jeune.ics');
  await boite.getByLabel('Suspendre les rappels habituels').check();
  await boite.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByText('Dimanche à 21 h 45')).toBeVisible();

  // Suspendu : rien à l'heure dite. Réactivé : une seule suggestion, même après une réouverture.
  await page.clock.runFor(6 * 60_000);
  expect(await envoyees(page)).toEqual([]);
  await page.getByRole('button', { name: 'Réactiver' }).click();
  await expect(dimanche).toBeChecked();
  await expect.poll(() => envoyees(page)).toEqual(['🌙 Demain, lundi : si tu le souhaites, tu peux prévoir un jeûne volontaire.']);
  expect(await affichees(page)).toEqual(['🌙 Demain, lundi : si tu le souhaites, tu peux prévoir un jeûne volontaire.']);
  await expect(page.getByText('Demain, lundi')).toBeVisible();
  await page.evaluate(async () => { for (const n of await (await navigator.serviceWorker.ready).getNotifications()) n.close(); });
  await page.reload();
  await expect(page.getByText('Demain, lundi')).toBeVisible();
  await page.clock.runFor(60_000);
  expect(await envoyees(page)).toEqual([]);
  expect(problemes).toEqual([]);
  await contexte.close();
});

test('rappels ponctuels : plusieurs dates, une heure chacune, modification et suppression', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  await contexte.grantPermissions(['notifications']);
  await surveiller(contexte);
  await page.setViewportSize({ width: 820, height: 1180 });
  // Mercredi. Un rappel habituel est actif : il ne doit pas changer.
  await page.clock.install({ time: new Date('2026-12-23T10:00:00+01:00') });
  await ouvrirJeunes(page);
  const mercredi = page.getByRole('switch', { name: /Mercredi/ }), dimanche = page.getByRole('switch', { name: /Dimanche/ });
  await mercredi.click();
  const dates = page.getByRole('region', { name: 'Rappels ponctuels' }), boite = page.getByRole('dialog');

  await dates.getByRole('button', { name: 'Programmer un rappel' }).click();
  await expect(boite.getByRole('button', { name: /\s23 décembre/ })).toBeDisabled();
  await boite.getByRole('button', { name: /\s29 décembre/ }).click();
  await boite.getByRole('button', { name: /\s30 décembre/ }).click();
  await boite.getByRole('button', { name: 'Mois suivant' }).click();
  await boite.getByRole('button', { name: /\s1 janvier/ }).click();
  await boite.getByLabel('Heure du rappel, Mercredi 30 décembre').fill('20:30');
  await photo(page, 'j6-dates');
  await boite.getByRole('button', { name: 'Programmer 3 rappels' }).click();
  await expect(boite).toBeHidden();
  await expect(dates.getByRole('listitem')).toHaveText([/Mardi 29 décembre.*22 h/, /Mercredi 30 décembre.*20 h 30/, /Vendredi 1er janvier.*22 h/]);
  await photo(page, 'j7-dates-tablette');

  // Un jour déjà programmé ne se programme pas deux fois.
  await dates.getByRole('button', { name: 'Programmer un rappel' }).click();
  await expect(boite.getByRole('button', { name: /29 décembre.*déjà programmé/ })).toBeDisabled();
  await boite.getByRole('button', { name: 'Fermer' }).click();

  // Changer de jour et d'heure.
  await dates.getByRole('button', { name: /Modifier.*Vendredi 1er/ }).click();
  await boite.getByLabel('Jour du jeûne').fill('2026-12-30');
  await expect(boite).toContainText('déjà un rappel');
  await expect(boite.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await boite.getByLabel('Jour du jeûne').fill('2027-01-02');
  await boite.getByLabel('Heure, la veille').fill('21:15');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dates.getByRole('listitem')).toHaveText([/Mardi 29/, /Mercredi 30/, /Samedi 2 janvier.*21 h 15/]);

  // Supprimer, annuler, puis supprimer et reprogrammer le même jour.
  const supprimer = async () => { await dates.getByRole('button', { name: /Modifier.*Mercredi 30/ }).click(); await boite.getByRole('button', { name: 'Supprimer' }).click(); await expect(dates.getByRole('listitem')).toHaveCount(2); };
  await supprimer();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(dates.getByRole('listitem')).toHaveCount(3);
  await supprimer();
  await dates.getByRole('button', { name: 'Programmer un rappel' }).click();
  await boite.getByRole('button', { name: /\s30 décembre/ }).click();
  await boite.getByRole('button', { name: 'Programmer', exact: true }).click();
  await expect(dates.getByRole('listitem')).toHaveCount(3);
  const fichier = page.waitForEvent('download');
  await dates.getByRole('button', { name: /agenda/ }).click();
  expect((await fichier).suggestedFilename()).toBe('dates-jeune.ics');

  // Les réglages habituels n'ont pas bougé.
  await expect(mercredi).toBeChecked();
  await expect(dimanche).not.toBeChecked();
  await expect(page.getByText('Mercredi à 22 h')).toBeVisible();

  // La veille au soir : une notification, une seule.
  await page.clock.setSystemTime(new Date('2026-12-28T21:58:00+01:00'));
  await page.reload();
  await expect(dates.getByRole('listitem')).toHaveCount(3);
  await page.clock.runFor(60_000);
  expect(await envoyees(page)).toEqual([]);
  await page.clock.runFor(90_000);
  await expect.poll(() => envoyees(page)).toEqual(['🌙 Demain, mardi : si tu le souhaites, tu peux prévoir un jeûne volontaire.']);
  expect(await affichees(page)).toEqual(['🌙 Demain, mardi : si tu le souhaites, tu peux prévoir un jeûne volontaire.']);

  // Le jour venu, il peut être noté. Le lendemain, il a quitté la liste, sans reproche.
  await page.clock.setSystemTime(new Date('2026-12-29T19:00:00+01:00'));
  await page.reload();
  await dates.getByRole('button', { name: 'Noter' }).click();
  await expect(dates).toContainText('Déjà noté');
  await expect(page.locator('.stats-jeunes')).toContainText('1 jour');
  await page.clock.setSystemTime(new Date('2026-12-31T09:00:00+01:00'));
  await page.reload();
  await expect(dates.getByRole('listitem')).toHaveText([/Samedi 2 janvier/]);
  await expect(page.locator('.stats-jeunes')).toContainText('1 jour');
  await expect(page.getByRole('main')).not.toContainText(/manqué|raté|oublié/i);
  for (const [nom, width, height] of [['telephone', 390, 844], ['tablette', 1280, 800], ['ordinateur', 1536, 864], ['petit', 360, 740]] as const) {
    await page.setViewportSize({ width, height });
    if (width < 760) await page.getByRole('button', { name: /^Rappels de jeûne/ }).click();
    await dates.getByRole('button', { name: 'Programmer un rappel' }).click();
    await boite.last().getByRole('button', { name: 'Mois suivant' }).click();
    for (const j of [5, 6, 8]) await boite.last().getByRole('button', { name: new RegExp(`\\s${j} (janvier|février)`) }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('dialog')].every((d) => d.scrollWidth <= d.clientWidth)), nom).toBe(true);
    await photo(page, `j8-${nom}`);
    await boite.last().getByRole('button', { name: 'Fermer' }).click();
    await dates.scrollIntoViewIfNeeded();
    await photo(page, `j9-${nom}`);
    if (width < 760) await boite.getByRole('button', { name: 'Fermer' }).click();
  }
  expect(problemes).toEqual([]);
  await contexte.close();
});
