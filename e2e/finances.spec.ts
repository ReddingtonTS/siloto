import { expect, test, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { commencer, ouvrir, photo } from './sans-compte.ts';
import { aller } from './navigation.ts';
import { deposer, exemple, id, lire } from './finances-donnees.ts';

/** Une heure de départ fixe, au milieu du mois : le résultat ne dépend pas du jour où l'essai est lancé. */
const MAINTENANT = new Date('2026-12-16T10:00:00+01:00');
async function finances(browser: Browser, largeur = 390, sombre = false) {
  const a = largeur === 390 && !sombre ? await commencer(browser) : await ouvrir(browser, largeur, 844, sombre);
  if (largeur !== 390 || sombre) { await a.page.getByLabel('Votre prénom').fill('Camille'); await a.page.getByRole('button', { name: 'Commencer' }).click(); }
  await a.page.getByRole('main').waitFor();
  await a.page.clock.install({ time: MAINTENANT });
  await a.page.reload();
  return a;
}
const outils = (page: Page) => {
  const boite = page.getByRole('dialog'), region = (name: string) => page.getByRole('region', { name, exact: true });
  const valider = async (name: string | RegExp = 'Enregistrer') => { await boite.getByRole('button', { name, exact: true }).click(); await expect(boite).toBeHidden(); };
  const partie = (name: string) => page.getByRole('navigation', { name: 'Navigation de Finances' }).getByRole('link', { name }).click();
  const fermer = async () => { await boite.getByRole('button', { name: 'Fermer' }).click(); await expect(boite).toBeHidden(); };
  return { boite, region, valider, partie, fermer, dispo: region('Solde disponible') };
};

test('finances : du solde au disponible', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { boite, region, valider, partie, dispo } = outils(page);
  await aller(page, 'Finances');
  await expect(dispo).toContainText('Non renseigné');
  // Sans saisie, tout part de zéro, et rien n'est inventé.
  for (const x of ['Revenus du mois', 'Dépenses du mois', 'Épargne', 'Prêts']) await expect(page.getByRole('main').getByRole('link', { name: x, exact: true })).toContainText(/(^|\D)0,00\s€/);
  await expect(region('Solde du mois')).toContainText('0,00 €');
  await expect(region('Répartition des dépenses')).toContainText('Aucune dépense notée');
  for (const x of ['Budgets du mois', 'Prochaines échéances', 'Dernières opérations']) await expect(region(x)).toContainText(/Aucune?/);
  expect((await page.getByRole('main').innerText()).match(/[1-9][\d\s]*,\d\d\s€/g)).toBeNull();

  await page.getByRole('button', { name: 'Indiquer mon solde' }).click();
  await boite.getByLabel('Solde affiché').fill('1 000,50');
  await valider();
  await expect(dispo).toContainText('1 000,50 €');

  await partie('Budgets');
  await page.getByRole('button', { name: 'Ajouter un budget' }).click();
  await boite.getByRole('button', { name: 'Courses', exact: true }).click();
  await boite.getByLabel('Montant du budget').fill('200');
  await valider();
  await partie('Échéances');
  for (const [nom, type, montant] of [['Loyer', 'charge', '500'], ['Électricité', 'facture', '']] as const) {
    await page.getByRole('button', { name: 'Ajouter une échéance' }).click();
    await boite.getByLabel('Nom').fill(nom);
    await boite.getByLabel('Type').selectOption(type);
    if (montant) await boite.getByLabel('Montant en euros').fill(montant);
    await valider();
  }
  await partie('Finances');
  await expect(dispo).toContainText('300,50 €');
  await expect(dispo).toContainText('une échéance au montant inconnu');
  await expect(dispo).toContainText('estimation');
  await dispo.getByText('Comprendre ce montant').click();
  for (const x of ['1 000,50 €', '500,00 €', '200,00 €']) await expect(dispo.locator('dl')).toContainText(x);

  // Confirmer ne change pas le disponible : la somme passe de prévue à dépensée, une seule fois même après deux appuis.
  await region('Prochaines échéances').getByRole('listitem', { name: 'Loyer' }).first().getByRole('button').click();
  await boite.getByRole('button', { name: 'Confirmer le paiement' }).evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(boite).toBeHidden();
  await expect(dispo).toContainText('300,50 €');
  expect(await lire(page, 'mouvement')).toHaveLength(1);
  await partie('Échéances');
  await expect(region('Confirmées').getByRole('listitem', { name: 'Loyer' })).toContainText('Payée');
  await region('Prévues').getByRole('listitem', { name: 'Électricité' }).getByRole('button').click();
  await boite.getByLabel('Montant payé').fill('45,20');
  await valider('Confirmer le paiement');

  // Supprimer un règlement remet l'échéance en attente. Annuler, puis recommencer, fonctionne.
  await region('Confirmées').getByRole('listitem', { name: 'Loyer' }).getByRole('button').click();
  await boite.getByRole('button', { name: 'Voir l’opération' }).click();
  await boite.getByRole('button', { name: 'Supprimer' }).click();
  await expect(region('Prévues').getByRole('listitem', { name: 'Loyer' })).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(region('Confirmées').getByRole('listitem', { name: 'Loyer' })).toBeVisible();
  await region('Confirmées').getByRole('listitem', { name: 'Loyer' }).getByRole('button').click();
  await boite.getByRole('button', { name: 'Voir l’opération' }).click();
  await boite.getByRole('button', { name: 'Supprimer' }).click();
  await region('Prévues').getByRole('listitem', { name: 'Loyer' }).getByRole('button').click();
  await valider('Confirmer le paiement');
  await partie('Finances');
  await expect(dispo).toContainText('255,30 €');

  await page.goto('./#/finances/depense');
  await boite.getByLabel('Montant en euros').fill('12,345');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(boite.getByRole('alert')).toContainText('trop de décimales');
  await boite.getByLabel('Montant en euros').fill('0');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(boite.getByRole('alert')).toContainText('supérieur à zéro');
  await boite.getByLabel('Montant en euros').fill('30');
  await boite.getByLabel('Budget ou catégorie').selectOption({ label: 'Courses' });
  await valider();
  await expect(page.getByRole('button', { name: 'Budget Courses' })).toContainText('Reste : 170,00 €');
  await expect(dispo).toContainText('255,30 €');
  await expect(page.getByRole('link', { name: 'Dépenses du mois' })).toContainText('575,20 €');
  await photo(page, 'finances');

  // L'anneau mène aux opérations de la catégorie.
  await region('Répartition des dépenses').getByRole('link', { name: /Courses/ }).click();
  await expect(region('Historique').getByRole('status')).toContainText('Une opération, sorties 30,00 €');
  expect(problemes).toEqual([]);
});

test('budgets : ajuster, dépasser, garder les mois passés', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { boite, region, fermer } = outils(page);
  const creeLe = '2026-10-01T08:00:00.000Z', mv = (n: number, c: number, jour: string): [string, string, object] => [id(n), 'mouvement', { sens: 'depense', montantCentimes: c, jour, enveloppeId: id(1), creeLe }];
  await deposer(page, [[id(1), 'enveloppe', { nom: 'Trajets', budgetCentimes: 10_000, creeLe }], mv(10, 6_000, '2026-11-20'), mv(11, 6_000, '2026-12-10')]);
  const avant = await lire(page, 'mouvement'), carte = page.getByRole('button', { name: 'Budget Trajets' }), enregistrer = async () => { await boite.getByRole('button', { name: 'Enregistrer les modifications' }).click(); await expect(boite.getByText('Modifications enregistrées.')).toBeVisible(); };
  await page.goto('./#/finances/budgets');
  await expect(carte).toContainText('60 %');
  await carte.click();

  // Augmenter, avec un motif. L'aperçu suit immédiatement.
  await boite.getByRole('button', { name: /Augmenter le budget/ }).click();
  await boite.getByRole('button', { name: '+ 50 €' }).click();
  await expect(boite.getByRole('region', { name: 'Suivi du budget' })).toContainText('90,00 €');
  await boite.getByLabel('Motif').fill('Travaux sur la route');
  await enregistrer();
  // Diminuer sous ce qui est déjà dépensé : possible, et dit clairement.
  await boite.getByLabel('Montant du budget', { exact: true }).last().fill('50');
  await expect(boite.getByRole('region', { name: 'Suivi du budget' })).toContainText('Dépassement');
  await enregistrer();
  await boite.getByText('Historique des ajustements (2)').click();
  await expect(boite.getByRole('listitem').filter({ hasText: 'Travaux sur la route' })).toContainText(/100,00\s€\s*150,00\s€/);
  await fermer();
  await expect(carte).toContainText('Dépassé de 10,00 €');
  await expect(carte).toContainText('120 %');

  // Ajustement exceptionnel : ce mois seulement.
  await carte.click();
  await boite.getByRole('button', { name: /Ajustement exceptionnel/ }).click();
  await boite.getByLabel('Montant du budget', { exact: true }).last().fill('80');
  await enregistrer();
  await fermer();
  await expect(carte).toContainText('Reste 20,00 €');
  await page.getByLabel('Mois affiché', { exact: true }).selectOption('2027-01');
  await expect(carte).toContainText('/ 50,00 €');
  // Le mois passé garde son ancien budget.
  await page.getByLabel('Mois affiché', { exact: true }).selectOption('2026-11');
  await expect(carte).toContainText('/ 100,00 €');
  await expect(carte).toContainText('Reste 40,00 €');
  await page.getByLabel('Mois affiché', { exact: true }).selectOption('2026-12');

  // À la semaine, puis sur des dates choisies.
  await carte.click();
  await boite.getByRole('button', { name: 'Hebdomadaire' }).click();
  await enregistrer();
  await expect(boite.getByRole('region', { name: 'Suivi du budget' })).toContainText('Du 14 déc. au 20 déc.');
  await fermer();
  await expect(carte).toContainText('Cette semaine');
  await carte.click();
  await boite.getByRole('button', { name: 'Personnalisé' }).click();
  await boite.getByLabel('Du', { exact: true }).fill('2026-12-01');
  await boite.getByLabel('Au', { exact: true }).fill('2027-01-31');
  await enregistrer();
  await fermer();
  await expect(carte).toContainText("Jusqu'au 31 janv.");
  // Les opérations n'ont pas été touchées, et supprimer le budget ne les supprime pas.
  expect(await lire(page, 'mouvement')).toEqual(avant);
  await carte.click();
  await boite.getByRole('button', { name: 'Supprimer ce budget' }).click();
  await expect(carte).toHaveCount(0);
  expect((await lire(page, 'mouvement')).filter((m) => !m.supprimeLe)).toHaveLength(2);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(carte).toBeVisible();
  await expect(region('Budgets')).toBeVisible();
  expect(problemes).toEqual([]);
});

test('échéances : suspendre, réactiver, arrêter, et confirmer un salaire', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { boite, region, valider, partie } = outils(page);
  await page.goto('./#/finances/echeances');
  await page.getByRole('button', { name: 'Ajouter une échéance' }).click();
  await boite.getByLabel('Nom').fill('Abonnement de sport');
  await boite.getByLabel('Montant en euros').fill('25');
  await boite.getByLabel('Première échéance').fill('2026-12-18');
  await boite.getByLabel('Rappel').selectOption('3');
  await valider();
  await page.getByRole('button', { name: 'Ajouter un revenu régulier' }).click();
  await boite.getByLabel('Nom').fill('Salaire');
  await boite.getByLabel('Montant en euros').fill('2000');
  await boite.getByLabel('Première échéance').fill('2026-12-15');
  await valider();
  const attente = region('Prévues'), recurrentes = region('Opérations récurrentes');
  await expect(attente.getByRole('listitem', { name: 'Salaire' })).toContainText('À confirmer');

  // Le salaire prévu n'est pas un revenu tant qu'il n'est pas confirmé.
  await partie('Finances');
  await expect(page.getByRole('link', { name: 'Revenus du mois' })).toContainText(/(^|\D)0,00\s€/);
  await expect(page.getByRole('link', { name: 'Revenus du mois' })).toContainText('Encore attendu : 2 000,00 €');
  await page.getByRole('button', { name: /^Notifications/ }).click();
  await expect(boite).toContainText('Abonnement de sport');
  await boite.getByRole('button', { name: 'Fermer' }).click();
  await partie('Échéances');
  await attente.getByRole('listitem', { name: 'Salaire' }).getByRole('button').click();
  await boite.getByLabel('Montant reçu').fill('2010,55');
  await valider('Confirmer la réception');
  await partie('Finances');
  await expect(page.getByRole('link', { name: 'Revenus du mois' })).toContainText('2 010,55 €');

  await partie('Échéances');
  await recurrentes.getByRole('button', { name: /Abonnement de sport/ }).click();
  await boite.getByRole('button', { name: 'Suspendre' }).click();
  await expect(boite.getByRole('button', { name: 'Réactiver' })).toBeVisible();
  await boite.getByRole('button', { name: 'Fermer' }).click();
  await expect(recurrentes).toContainText('Suspendue');
  await expect(attente).toHaveCount(0);
  await recurrentes.getByRole('button', { name: /Abonnement de sport/ }).click();
  await boite.getByRole('button', { name: 'Réactiver' }).click();
  await boite.getByRole('button', { name: 'Fermer' }).click();
  await expect(attente.getByRole('listitem', { name: 'Abonnement de sport' })).toBeVisible();
  await recurrentes.getByRole('button', { name: /Salaire/ }).click();
  await boite.getByRole('button', { name: 'Arrêter définitivement' }).click();
  await expect(boite).toBeHidden();
  await expect(recurrentes).toContainText('Arrêtée');
  // Ce qui a été reçu reste noté.
  await expect(region('Confirmées').getByRole('listitem', { name: 'Salaire' })).toContainText('2 010,55 €');
  await page.getByLabel('Mois affiché', { exact: true }).selectOption('2027-01');
  await expect(attente.getByRole('listitem')).toHaveCount(1);
  expect(problemes).toEqual([]);
});

test('épargne et prêts : versements, retraits, remboursements partiels', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { boite, region, valider, partie, fermer, dispo } = outils(page);
  await page.goto('./#/finances');
  await page.getByRole('button', { name: 'Indiquer mon solde' }).click();
  await boite.getByLabel('Solde affiché').fill('1000');
  await valider();
  await partie('Épargne');
  await page.getByRole('button', { name: 'Ajouter un objectif d’épargne' }).click();
  await boite.getByLabel('Nom').fill('Voyage');
  await boite.getByLabel('Déjà épargné').fill('100');
  await boite.getByLabel('Objectif en euros').fill('1000');
  await valider();
  const voyage = page.getByRole('article', { name: 'Voyage' });
  await voyage.getByRole('button', { name: 'Verser' }).click();
  await boite.getByLabel('Montant en euros').fill('200,50');
  await valider();
  await voyage.getByRole('button', { name: 'Retirer' }).click();
  await boite.getByLabel('Montant en euros').fill('50');
  await valider();
  await expect(voyage).toContainText('250,50 €');
  await expect(voyage).toContainText('25 %');

  await partie('Prêts');
  await page.getByRole('button', { name: 'Ajouter un prêt accordé' }).click();
  await boite.getByLabel('Personne concernée').fill('Sami');
  await boite.getByLabel('Montant prêté').fill('100');
  await boite.getByLabel('Date du prêt').fill('2026-12-02');
  await boite.getByLabel('Commentaire').fill('Pour la voiture');
  await valider();
  const sami = page.getByRole('article', { name: 'Prêt à Sami' });
  await expect(sami).toContainText('En cours');
  for (const [montant, jour] of [['30', '2026-12-10'], ['20,25', '2026-12-12']] as const) {
    await sami.getByRole('button', { name: 'Noter un remboursement' }).click();
    await boite.getByLabel('Montant en euros').fill(montant);
    await boite.getByLabel('Date').fill(jour);
    await valider();
  }
  await expect(sami).toContainText('Partiellement remboursé');
  await expect(sami).toContainText('49,75 €');
  await sami.getByRole('button', { name: /Sami/ }).click();
  await expect(boite).toContainText('Pour la voiture');
  await expect(boite.getByRole('region', { name: 'Historique' }).getByRole('listitem')).toHaveCount(3);
  await fermer();

  // Ni l'épargne ni le prêt ne sont des dépenses. Le solde suit pourtant chaque mouvement.
  await partie('Finances');
  await expect(page.getByRole('link', { name: 'Dépenses du mois' })).toContainText(/(^|\D)0,00\s€/);
  await expect(page.getByRole('link', { name: 'Revenus du mois' })).toContainText(/(^|\D)0,00\s€/);
  await expect(page.getByRole('link', { name: 'Prêts', exact: true }).first()).toContainText('49,75 €');
  await expect(dispo).toContainText('849,50 €');

  await partie('Prêts');
  await sami.getByRole('button', { name: 'Noter un remboursement' }).click();
  await boite.getByLabel('Montant en euros').fill('49,75');
  await valider();
  await expect(region('Remboursés')).toContainText('Sami');
  await sami.getByRole('button', { name: /Sami/ }).click();
  await boite.getByRole('button', { name: 'Modifier' }).click();
  await boite.getByRole('button', { name: 'Supprimer' }).click();
  await expect(sami).toHaveCount(0);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(sami).toContainText('Remboursé');
  expect((await lire(page, 'mouvement')).filter((m) => !m.supprimeLe)).toHaveLength(6);
  expect(problemes).toEqual([]);
});

test('crédits : une mensualité confirmée réduit le reste à rembourser, jusqu’au dernier paiement', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { boite, region, valider, partie } = outils(page), carte = page.getByRole('main').getByRole('link', { name: 'Prêts', exact: true });
  await page.goto('./#/finances');
  await page.getByRole('button', { name: 'Ajouter un crédit' }).click();
  await boite.getByLabel('Nom').fill('Crédit voiture');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(boite).toBeVisible();
  await boite.getByLabel('Reste à rembourser aujourd’hui').fill('800');
  await boite.getByLabel('Échéance mensuelle').fill('350');
  await boite.getByLabel('Première échéance').fill('2026-12-15');
  await valider();
  await expect(carte).toContainText('800,00 €');
  await expect(carte).toContainText('Échéance mensuelle : 350,00 €');

  await partie('Échéances');
  await region('Prévues').getByRole('listitem', { name: 'Crédit voiture' }).getByRole('button').click();
  await boite.getByRole('button', { name: 'Confirmer le paiement' }).evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(boite).toBeHidden();
  const payes = (await lire(page, 'mouvement')).map((m) => m.champs);
  expect(payes).toHaveLength(1);
  expect(payes[0]).toMatchObject({ sens: 'remboursement', montantCentimes: 35_000, echeance: '2026-12-15' });
  await partie('Finances');
  await expect(carte).toContainText('450,00 €');
  await expect(page.getByRole('link', { name: 'Dépenses du mois' })).toContainText('350,00 €');

  // Corriger le reste d'aujourd'hui ne touche pas aux paiements, et la mensualité se retire puis revient.
  await partie('Prêts');
  const credit = page.getByRole('article', { name: 'Crédit voiture' }), modifier = async (faire: () => Promise<void>) => { await credit.getByRole('button', { name: /^Crédit voiture/ }).click(); await boite.getByRole('button', { name: 'Modifier' }).click(); await faire(); await boite.getByRole('button', { name: 'Enregistrer' }).click(); await boite.getByRole('button', { name: 'Modifier' }).waitFor(); await boite.getByRole('button', { name: 'Fermer' }).click(); };
  await modifier(async () => { await expect(boite.getByLabel('Reste à rembourser aujourd’hui')).toHaveValue('450'); await boite.getByLabel('Reste à rembourser aujourd’hui').fill('200'); await boite.getByLabel('Échéance mensuelle').fill(''); });
  await expect(credit).toContainText('200,00 €');
  await expect(credit).toContainText('non renseignée');
  await modifier(async () => { await boite.getByLabel('Échéance mensuelle').fill('350'); await boite.getByLabel('Première échéance').fill('2026-12-15'); });
  await expect(credit).toContainText('350,00 € par mois');

  // Le dernier paiement solde le crédit : plus aucune échéance ensuite.
  await credit.getByRole('button', { name: 'Autre paiement' }).click();
  await boite.getByLabel('Montant en euros').fill('200');
  await valider();
  await expect(region('Crédits remboursés')).toContainText('Crédit voiture');
  await partie('Échéances');
  await expect(region('Confirmées').getByRole('listitem', { name: 'Crédit voiture' })).toBeVisible();
  await page.getByLabel('Mois affiché', { exact: true }).selectOption('2027-01');
  await expect(page.getByRole('listitem', { name: 'Crédit voiture' })).toHaveCount(0);

  // Supprimer le crédit garde les paiements ; annuler rend tout.
  await partie('Prêts');
  await credit.getByRole('button', { name: /^Crédit voiture/ }).click();
  await boite.getByRole('button', { name: 'Modifier' }).click();
  await boite.getByRole('button', { name: 'Supprimer' }).click();
  await expect(credit).toHaveCount(0);
  expect((await lire(page, 'mouvement')).filter((m) => !m.supprimeLe)).toHaveLength(2);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(credit).toContainText('Remboursé');
  expect(problemes).toEqual([]);
});

test('import : vérifier, relier, puis un relevé qui se chevauche', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { boite, region, partie, fermer } = outils(page), creeLe = '2026-12-01T08:00:00.000Z';
  await deposer(page, [
    [id(1), 'enveloppe', { nom: 'Courses', budgetCentimes: 20_000, creeLe }], [id(2), 'recurrent', { nom: 'Loyer', genre: 'charge', montantCentimes: 95_000, debut: '2026-12-05', frequence: 'mensuel', creeLe }],
    [id(3), 'mouvement', { sens: 'depense', montantCentimes: 1_200, jour: '2026-12-08', libelle: 'Cadeau', categorie: 'Cadeaux', creeLe }],
  ]);
  const LIGNES = ['02/12/2026;CARTE 01/12 CARREFOUR CITY;-82,40', '04/12/2026;PRLV LOYER DECEMBRE;-950,00', '05/12/2026;VIR SEPA RECU SOPHIE;60,00', '09/12/2026;CB BOUTIQUE;-12,00', '10/12/2026;CB METRO;-2,10', '10/12/2026;CB METRO;-2,10', '11/12/2026;SANS MONTANT;'];
  const importer = async (l: string[]) => {
    await page.goto('./#/finances/import');
    await page.getByLabel('Relevé au format CSV').setInputFiles({ name: 'releve.csv', mimeType: 'text/csv', buffer: Buffer.from(['Date;Libellé;Montant', ...l].join('\n')) });
    await page.getByRole('button', { name: 'Vérifier les opérations' }).click();
  };
  await importer(LIGNES);
  // Rien n'est écrit avant la validation.
  expect(await lire(page, 'mouvement')).toHaveLength(1);
  const verifier = region('À vérifier'), nouvelles = region('Nouvelles opérations');
  await expect(nouvelles.getByRole('listitem', { name: /CARREFOUR/ }).getByLabel(/Catégorie/)).toHaveValue('Courses');
  await expect(nouvelles.getByRole('listitem', { name: /LOYER/ }).getByRole('button', { name: 'Confirme l’échéance' })).toHaveAttribute('aria-pressed', 'true');
  await verifier.getByRole('listitem', { name: /SOPHIE/ }).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await verifier.getByRole('listitem', { name: /SOPHIE/ }).getByLabel('Nature').selectOption('virementEntrant');
  await verifier.getByRole('listitem', { name: /BOUTIQUE/ }).getByRole('button', { name: 'C’est la même' }).click();
  await expect(page.getByText('Montant absent')).toBeVisible();
  await photo(page, 'finances-import');
  await page.getByRole('button', { name: /^Enregistrer \d+ opérations/ }).click();
  await expect(page.getByText('Relevé enregistré')).toBeVisible();
  expect(await lire(page, 'mouvement')).toHaveLength(5); // la seconde ligne « METRO », sans choix, n'est pas ajoutée
  const cadeau = (await lire(page, 'mouvement')).find((m) => m.id === id(3))!;
  expect(cadeau.champs).toMatchObject({ libelle: 'Cadeau', categorie: 'Cadeaux', montantCentimes: 1_200, banque: { libelle: 'CB BOUTIQUE' } });
  await partie('Finances');
  await expect(page.getByRole('link', { name: 'Dépenses du mois' })).toContainText('1 046,50 €');
  await expect(page.getByRole('link', { name: 'Revenus du mois' })).toContainText(/(^|\D)0,00\s€/);
  await expect(page.getByRole('button', { name: 'Budget Courses' })).toContainText('Reste : 117,60 €');

  // Corriger une opération importée garde la trace, et elle reste reconnue.
  await page.goto('./#/finances/operations/import');
  await region('Historique').getByRole('button', { name: /Carrefour/ }).click();
  await boite.getByLabel('Montant en euros').fill('80');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(boite).toBeHidden();
  await region('Historique').getByRole('button', { name: /Carrefour/ }).click();
  await boite.getByText('Corrections (1)').click();
  await expect(boite).toContainText('Montant : 82,40 €, devenu 80,00 €');
  await fermer();

  // Le relevé suivant reprend les mêmes lignes : seule la nouvelle est proposée.
  await importer([...LIGNES.slice(0, 5), '14/12/2026;CB LIBRAIRIE;-15,00']);
  await expect(page.getByText('Déjà présentes (5), rien ne sera ajouté')).toBeVisible();
  await expect(nouvelles.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Enregistrer une opération' }).click();
  await expect(page.getByText('Relevé enregistré')).toBeVisible();
  expect(await lire(page, 'mouvement')).toHaveLength(6);

  // Un fichier inutilisable est refusé sans rien changer.
  await page.goto('./#/finances/import');
  await page.reload();
  await page.getByLabel('Relevé au format CSV').setInputFiles({ name: 'releve.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') });
  await expect(page.getByRole('alert')).toContainText('PDF');
  expect(await lire(page, 'mouvement')).toHaveLength(6);
  expect(problemes).toEqual([]);
});

test('dons et zakat : carnet facultatif, rappel demandé, calculs gardés', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { boite, region, valider, partie } = outils(page);
  await page.goto('./#/finances');
  await partie('Plus');
  await page.getByRole('main').getByRole('link', { name: /Dons et zakat/ }).click();
  const dons = region('Dons'), liste = dons.getByRole('list', { name: 'Historique des dons' }), rappel = region('Rappel');
  await expect(rappel.getByLabel('Me le rappeler')).toHaveValue('0');
  await dons.getByRole('button', { name: 'Ajouter un don' }).click();
  await boite.getByLabel('Date').fill('');
  await valider();
  await expect(liste).toContainText('Montant non renseigné');
  await dons.getByRole('button', { name: 'Ajouter un don' }).click();
  await boite.getByLabel('Montant en euros').fill('12,50');
  await boite.getByLabel('Bénéficiaire').fill('Une association');
  await boite.getByLabel('Date').fill('2026-09-01');
  await valider();
  await dons.getByRole('button', { name: 'Ajouter un don' }).click();
  await boite.getByLabel('Montant en euros').fill('20');
  await boite.getByLabel('Date').fill('2026-08-01');
  await boite.getByLabel('Compter aussi dans mes dépenses').check();
  await valider();
  await expect(liste.getByRole('listitem')).toHaveCount(3);
  expect(await lire(page, 'mouvement')).toHaveLength(1);
  await rappel.getByLabel('Me le rappeler').selectOption('3');
  await expect(rappel.getByRole('status')).toContainText('si vous le souhaitez');
  await rappel.getByRole('button', { name: 'Masquer ce rappel' }).click();
  await expect(rappel.getByRole('status')).toHaveCount(0);

  const zakat = region('Calcul de la zakat');
  await zakat.getByLabel('Prix actuel du gramme').fill('100');
  await zakat.getByLabel('Total des biens concernés').fill('10 000');
  await zakat.getByRole('button', { name: 'Calculer' }).click();
  await expect(zakat.getByRole('status')).toContainText('250,00 €');
  await zakat.getByRole('button', { name: 'Calculer' }).click();
  await expect(zakat).toContainText('pas une décision religieuse');
  await page.reload();
  await expect(region('Derniers calculs')).toContainText('16 décembre 2026 : 250,00 €');
  expect(await lire(page, 'calculZakat')).toHaveLength(1);
  expect(problemes).toEqual([]);
});

test('remboursements : partiels, intégral, dépassement, budget et graphiques', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { boite, region, valider, partie } = outils(page), creeLe = '2026-12-01T08:00:00.000Z';
  const achat = { sens: 'depense', montantCentimes: 10_000, jour: '2026-12-05', libelle: 'Chaussures', enveloppeId: id(1), creeLe };
  await deposer(page, [
    [id(1), 'enveloppe', { nom: 'Vêtements', budgetCentimes: 20_000, creeLe }], [id(2), 'mouvement', achat], [id(3), 'mouvement', { sens: 'depense', montantCentimes: 3_000, jour: '2026-12-06', libelle: 'Livre', categorie: 'Loisirs', creeLe }],
    [id(4), 'solde', { montantCentimes: 100_000, jour: '2026-12-01', creeLe }],
  ]);
  const h = region('Historique'), depenses = page.getByRole('link', { name: 'Dépenses du mois' }), budget = page.getByRole('button', { name: 'Budget Vêtements' }), anneau = region('Répartition des dépenses');
  const rembourser = async (montant: string) => { await page.goto('./#/finances/operations'); await h.getByRole('button', { name: /^Chaussures/ }).click(); await boite.getByRole('button', { name: 'Noter un remboursement reçu' }).click(); await expect(boite).toContainText('Reste remboursable'); await boite.getByLabel('Montant en euros').fill(montant); };
  await rembourser('20'); await valider();
  await rembourser('10'); await valider();
  // Les deux remboursements et l'achat restent visibles, l'achat garde son montant.
  await expect(h.getByRole('button', { name: /Remboursement, Chaussures/ })).toHaveCount(2);
  await expect(h.getByRole('button', { name: /^Chaussures/ })).toContainText('− 100,00 €');
  await expect(h.getByRole('button', { name: /^Chaussures/ })).toContainText('Coût net 70,00 €');
  await h.getByRole('button', { name: /^Chaussures/ }).click();
  await expect(boite.getByLabel('Coût de cet achat')).toContainText(/100,00\s€.*30,00\s€.*70,00\s€/);
  await expect(boite.getByRole('region', { name: 'Remboursements de cet achat' }).getByRole('listitem')).toHaveCount(2);
  await photo(page, 'finances-remboursement');
  // L'achat ne peut pas devenir plus petit que ce qui a été rendu.
  await boite.getByLabel('Montant en euros').fill('25');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(boite.getByRole('alert')).toContainText('déjà été remboursés');
  await boite.getByRole('button', { name: 'Fermer' }).click();
  expect((await lire(page, 'mouvement')).find((m) => m.id === id(2))!.champs).toEqual(achat);

  await partie('Finances');
  await expect(depenses).toContainText('100,00 €'); // 70 + 30
  await expect(depenses).toContainText('30,00 € remboursés, déjà déduits');
  await expect(page.getByRole('link', { name: 'Revenus du mois' })).toContainText(/(^|\D)0,00\s€/);
  await expect(budget).toContainText('70,00 € / 200,00 €');
  await expect(budget).toContainText('Reste : 130,00 €');
  await expect(anneau.getByRole('link', { name: /Vêtements/ })).toContainText(/70\s%\s*70,00\s€/);
  await photo(page, 'finances-cout-net');
  await anneau.getByRole('link', { name: /Vêtements/ }).click();
  await expect(h.getByRole('status')).toContainText('3 opérations, sorties 100,00 €, remboursé 30,00 €, coût net 70,00 €');

  // Trop : refusé, sauf cas particulier confirmé.
  await rembourser('80');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(boite.getByRole('alert')).toContainText('Il ne reste que 70,00 €');
  expect(await lire(page, 'mouvement')).toHaveLength(4);
  await boite.getByLabel(/Cas particulier/).check();
  await valider();
  await h.getByRole('button', { name: /^Chaussures/ }).click();
  await expect(boite.getByLabel('Coût de cet achat')).toContainText(/Coût net0,00\s€Reçu en plus10,00\s€/);
  // Corrigé à 70 : remboursement intégral, l'achat ne coûte plus rien.
  await boite.getByRole('region', { name: 'Remboursements de cet achat' }).getByRole('button', { name: /80,00/ }).click();
  await boite.getByLabel('Montant en euros').fill('70');
  await valider();
  await partie('Finances');
  await expect(depenses).toContainText('30,00 €');
  await expect(budget).toContainText('Reste : 200,00 €');
  await expect(anneau.getByRole('link', { name: /Vêtements/ })).toHaveCount(0);

  // Supprimer un remboursement rétablit le coût, annuler le rend.
  await page.goto('./#/finances/operations');
  await h.getByRole('button', { name: /Remboursement, Chaussures.*70,00/ }).click();
  await boite.getByRole('button', { name: 'Supprimer' }).click();
  await expect(h.getByRole('button', { name: /^Chaussures/ })).toContainText('Coût net 70,00 €');
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(h.getByRole('button', { name: /^Chaussures/ })).toContainText('Coût net 0,00 €');

  // Un remboursement noté sans achat se relie ensuite.
  await page.goto('./#/finances/depense');
  await boite.getByLabel('Montant en euros').fill('5');
  await boite.getByText('Plus de détails').click();
  await boite.getByLabel('Nature').selectOption('avoir');
  await expect(boite).toContainText('ne réduit aucune dépense');
  await valider();
  await expect(depenses).toContainText('30,00 €');
  await page.goto('./#/finances/operations/autres');
  await h.getByRole('button', { name: /^Remboursement reçu/ }).click();
  await expect(boite.getByLabel('Achat remboursé').locator('option')).toHaveCount(2); // « Chaussures » est déjà entièrement remboursé
  await boite.getByLabel('Achat remboursé').selectOption(id(3));
  await valider();
  await partie('Finances');
  await expect(depenses).toContainText('25,00 €');
  await page.goto('./#/bilans');
  await page.getByRole('button', { name: 'Mois', exact: true }).click();
  await expect(region('Argent')).toContainText('25,00 €');
  await expect(region('Argent')).toContainText('105,00 € de remboursements reçus déduits');
  expect(problemes).toEqual([]);
});

test('dons : bilans, export, et jamais deux fois', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { boite, region, valider } = outils(page), creeLe = '2026-12-01T08:00:00.000Z';
  await deposer(page, [
    [id(1), 'mouvement', { sens: 'depense', montantCentimes: 2_000, jour: '2026-12-02', libelle: 'Ancien don', don: 'sadaqa', creeLe }], [id(2), 'mouvement', { sens: 'depense', montantCentimes: 1_250, jour: '2026-12-04', libelle: 'VIR ASSO', creeLe }],
    [id(3), 'don', { jour: '2026-12-03', montantCentimes: 1_250, beneficiaire: 'Une association', commentaire: 'Collecte', creeLe }], [id(4), 'don', { jour: '2026-12-05', beneficiaire: 'Sans montant', creeLe }], [id(5), 'don', { jour: '2026-12-06', montantCentimes: 500, beneficiaire: 'Une école', creeLe }],
  ]);
  const bilan = async () => { await page.goto('./#/bilans'); await page.getByRole('button', { name: 'Mois', exact: true }).click(); };
  const dons = region('Spiritualité'), argent = region('Argent'), liste = page.getByRole('list', { name: 'Historique des dons' });
  await bilan();
  await expect(dons).toContainText('37,50 €4 dons, 1 sans montant, dont 20,00 € déjà dans les dépenses');
  await expect(argent).toContainText('32,50 €');

  // Relié à la dépense du relevé : le total des dons ne bouge pas, les dépenses non plus.
  await page.goto('./#/finances/dons');
  await liste.getByRole('button', { name: /Une association/ }).click();
  await expect(boite).toContainText('il ne sera pas compté deux fois');
  await boite.getByLabel('Dans mes dépenses').selectOption({ label: 'Déjà notée : VIR ASSO, 4 décembre 2026' });
  await valider();
  await expect(liste.getByRole('button', { name: /Une association/ })).toContainText('compté dans les dépenses');
  // Ajouté aux dépenses : une seule opération, un seul don.
  await liste.getByRole('button', { name: /Une école/ }).click();
  await boite.getByLabel('Dans mes dépenses').selectOption('creer');
  await valider();
  await expect(liste.getByRole('listitem')).toHaveCount(4);
  await liste.getByRole('button', { name: /Sans montant/ }).click();
  await boite.getByLabel('Dans mes dépenses').selectOption('creer');
  await boite.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(boite.getByRole('alert')).toContainText('indiquez son montant');
  await boite.getByRole('button', { name: 'Fermer' }).click();
  await bilan();
  await expect(dons).toContainText('37,50 €4 dons, 1 sans montant, déjà dans les dépenses');
  await expect(argent).toContainText('37,50 €');
  await page.goto('./#/finances/operations/dons');
  await expect(region('Historique').getByRole('status')).toContainText('3 opérations, sorties 37,50 €');

  await page.goto('./#/reglages');
  const telecharger = async (nom: string) => { const attente = page.waitForEvent('download'); await page.getByRole('button', { name: nom, exact: true }).click(); return readFileSync(await (await attente).path(), 'utf8'); };
  const d = await telecharger('Dons'), f = await telecharger('Finances');
  expect(d.split('\r\n')).toHaveLength(5);
  expect(d).toContain('"2026-12-04";"12,50";"";"Une association";"Collecte";"oui"');
  expect(d).toContain('"2026-12-05";"";"";"Sans montant";"";"non"');
  expect(f.split('\r\n')).toHaveLength(5); // trois dépenses et le don sans montant
  expect(f.match(/Une association/g)).toHaveLength(1);
  expect(problemes).toEqual([]);
});

test('historique : filtres, recherche, et anciennes données intactes', async ({ browser }) => {
  const { page, problemes } = await finances(browser), { region } = outils(page), creeLe = '2026-08-10T10:00:00.000Z';
  const anciennes: [string, string, object][] = [
    [id(1), 'enveloppe', { nom: 'Courses', budgetCentimes: 30_000, creeLe }], [id(2), 'coffre', { nom: 'Ancien crédit', genre: 'dette', departCentimes: 50_000, creeLe }],
    [id(3), 'mouvement', { sens: 'remboursement', montantCentimes: 10_000, jour: '2026-08-12', coffreId: id(2), creeLe }], [id(4), 'mouvement', { sens: 'depense', montantCentimes: 2_000, jour: '2026-08-10', libelle: 'Ancien don', don: 'sadaqa', creeLe }],
    [id(5), 'mouvement', { sens: 'depense', montantCentimes: 4_550, jour: '2026-12-03', enveloppeId: id(1), creeLe }], [id(6), 'mouvement', { sens: 'depense', montantCentimes: 700, jour: '2026-12-04', libelle: 'Café', creeLe }],
    [id(7), 'solde', { montantCentimes: 100_000, jour: '2026-12-01', creeLe }], [id(8), 'recurrent', { nom: 'Loyer', genre: 'charge', montantCentimes: 50_000, debut: '2026-08-05', frequence: 'mensuel', creeLe }],
  ];
  await deposer(page, anciennes);
  await page.goto('./#/finances');
  await expect(region('Solde disponible')).toContainText('193,00 €'); // 1 000 − 52,50 − 500 de loyer − 254,50 réservés
  await page.goto('./#/finances/prets');
  await expect(region('À rembourser')).toContainText('400,00 €');
  await expect(page.getByRole('main').locator('dl').first()).toContainText(/Reste à rembourser400,00\s€Échéance mensuelle0,00\s€Reste à récupérer0,00\s€/);
  await page.goto('./#/finances/operations');
  const h = region('Historique'), total = h.getByRole('status');
  await expect(total).toContainText('2 opérations, sorties 52,50 €');
  await h.getByRole('button', { name: 'À classer', exact: true }).click();
  await expect(total).toContainText('Une opération, sorties 7,00 €');
  await h.getByRole('button', { name: 'Tout', exact: true }).click();
  await h.getByLabel('Période').selectOption('toutes');
  await expect(total).toContainText('4 opérations');
  await h.getByRole('button', { name: 'Dons', exact: true }).click();
  await expect(total).toContainText('Une opération, sorties 20,00 €');
  await h.getByRole('button', { name: 'Tout', exact: true }).click();
  await h.getByLabel('Catégorie').selectOption('Courses');
  await expect(total).toContainText('sorties 45,50 €');
  await h.getByLabel('Catégorie').selectOption('');
  await h.getByLabel('Rechercher').fill('cafe');
  await expect(total).toContainText('Une opération, sorties 7,00 €');
  // Parcourir l'écran n'a rien réécrit.
  for (const [i, type, champs] of anciennes) expect((await lire(page, type)).find((f) => f.id === i)?.champs).toEqual(champs);
  expect(problemes).toEqual([]);
});

for (const [largeur, sombre] of [[360, false], [390, true], [820, false], [1440, false]] as const) test(`mise en page de Finances, ${largeur} pixels${sombre ? ', sombre' : ''}`, async ({ browser }) => {
  const { page, problemes } = await finances(browser, largeur, sombre);
  await deposer(page, exemple(MAINTENANT.getTime()));
  for (const p of ['', '/budgets', '/epargne', '/prets', '/echeances', '/operations', '/plus', '/dons', '/import']) {
    await page.goto(`./#/finances${p}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const [deborde, petits] = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll<HTMLElement>('main button, main .bouton, .barre-f a, .legende-f a')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 40).map((b) => b.textContent)] as const);
    expect(deborde, p).toBeLessThanOrEqual(0);
    expect(petits, p).toEqual([]);
    // La barre du bas laisse voir la fin de la page.
    if (largeur < 1100) expect(await page.evaluate(() => { scrollTo(0, document.body.scrollHeight); const l = [...document.querySelectorAll('main > :not(header, dialog)')].at(-1)!.getBoundingClientRect(), b = document.querySelector('.barre-f')!.getBoundingClientRect(); return b.top - l.bottom; }), p).toBeGreaterThan(0);
    await photo(page, `finances-${largeur}${sombre ? '-sombre' : ''}${p.replace('/', '-')}`);
  }
  await page.goto('./#/finances');
  await page.getByRole('button', { name: 'Budget Courses' }).click();
  expect(await page.getByRole('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  expect(problemes).toEqual([]);
});
