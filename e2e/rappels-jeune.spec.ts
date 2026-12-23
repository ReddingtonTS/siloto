import { expect, test, type Page } from '@playwright/test';
import { commencer, photo } from './sans-compte.ts';

// Le Chromium allégé des essais refuse toujours les notifications : il faut le navigateur entier.
test.use(process.env.CHROMIUM ? {} : { channel: 'chromium' });

const notifications = (page: Page) => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.body));
const ouvrirJeunes = async (page: Page) => { await page.goto('./#/religion/jeunes'); await page.reload(); await expect(page.getByRole('heading', { name: 'Jeûnes', level: 1 })).toBeVisible(); };

test('rappels : choix, horaires, suspension et notification', async ({ browser }) => {
  const { contexte, page, problemes } = await commencer(browser);
  await contexte.grantPermissions(['notifications']);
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
  await boite.getByLabel('Suspendre tous les rappels').check();
  await boite.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByText('Dimanche à 21 h 45')).toBeVisible();

  // Suspendu : rien à l'heure dite. Réactivé : une seule suggestion, même après une réouverture.
  await page.clock.runFor(6 * 60_000);
  expect(await notifications(page)).toEqual([]);
  await page.getByRole('button', { name: 'Réactiver' }).click();
  await expect(dimanche).toBeChecked();
  await expect.poll(() => notifications(page)).toEqual(['🌙 Demain, lundi : si tu le souhaites, tu peux prévoir un jeûne volontaire.']);
  await expect(page.getByText('Demain, lundi')).toBeVisible();
  await page.evaluate(async () => { for (const n of await (await navigator.serviceWorker.ready).getNotifications()) n.close(); });
  await page.reload();
  await expect(page.getByText('Demain, lundi')).toBeVisible();
  await page.clock.runFor(60_000);
  expect(await notifications(page)).toEqual([]);
  expect(problemes).toEqual([]);
  await contexte.close();
});
