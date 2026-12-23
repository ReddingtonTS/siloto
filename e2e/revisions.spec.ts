import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { imprimerLivre, lire, poserLivre } from './livre-invente.ts';
import { commencer, ouvrir } from './sans-compte.ts';

const POINT = "Un point inventé pour l'essai.", SENS = 'Explication inventée de ce terme.';
/** Carnet inventé, écrit pour le livre inventé. */
const carnet = (empreinte: string) => ({
  format: 'siloto-questions', version: 1, edition: 1, empreinte, questions: [
    { id: 'choix', genre: 'qcm', niveau: 1, notions: ['Salat'], enonce: 'Quels choix sont justes ?', attendu: 'Le premier et le deuxième.', explication: "Explication d'essai.", sources: [{ seance: 1, page: 1, extrait: POINT }], choix: [{ texte: 'Premier choix', juste: true, pourquoi: 'Motif un.' }, { texte: 'Deuxième choix', juste: true, pourquoi: 'Motif deux.' }, { texte: 'Troisième choix', juste: false, pourquoi: 'Motif trois.' }] },
    { id: 'court', genre: 'courte', niveau: 2, notions: ['Wudu'], enonce: 'Quel mot est attendu ?', attendu: 'Exemple.', explication: "Explication d'essai.", sources: [{ seance: 2, page: 2, extrait: POINT }], accepte: ['exemple'] },
    { id: 'relie', genre: 'synthese', niveau: 3, notions: ['Sawm'], enonce: 'Que relient ces deux séances ?', attendu: 'Le même point.', explication: "Explication d'essai.", points: ['Point un', 'Point deux'], divergence: 'Les deux séances diffèrent ici.', lecture: 'Rapprochement non écrit.', sources: [{ seance: 1, page: 1, extrait: SENS }, { seance: 2, page: 2, extrait: SENS }] },
    { id: 'absente', genre: 'qcm', niveau: 3, notions: ['Sawm'], enonce: 'Que dit le livre de ce sujet ?', attendu: 'Cette information ne figure pas dans tes cours.', explication: "Explication d'essai.", absente: true, sources: [{ seance: 2, page: 2, extrait: SENS }], choix: [{ texte: 'Cette information ne figure pas dans tes cours.', juste: true, pourquoi: 'Motif un.' }, { texte: 'Autre réponse', juste: false, pourquoi: 'Motif deux.' }] },
  ],
});
type Reponse = { type: string; supprimeLe: string | null; champs: { question: string; resultat: string | null; reponse: string | null } };

test('révisions : carnet contrôlé, session, correction, résultat, reprise, historique, hors ligne et copie', async ({ browser }) => {
  test.setTimeout(120_000);
  const { contexte, page, problemes } = await commencer(browser), pdf = await imprimerLivre(browser), sha = createHash('sha256').update(pdf).digest('hex');
  const json = (x: unknown) => ({ name: 'carnet.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(x)) });

  // Sans livre, aucune question n'est proposée.
  await page.goto('./#/religion/revisions');
  await expect(page.getByRole('link', { name: 'Ouvrir Mes cours' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Réviser mes cours' }).getByRole('button')).toHaveCount(0);

  // Avec le livre seul : ses définitions, mot pour mot.
  await poserLivre(page, pdf);
  await page.reload();
  const preparer = page.getByRole('region', { name: 'Réviser mes cours' }), fichier = page.getByLabel('Fichier du carnet'), progression = page.getByRole('region', { name: 'Votre progression' });
  await expect(preparer).toContainText('3 questions, toutes rattachées');
  await expect(progression).toContainText('Aucune question évaluée');

  // Un carnet écrit pour un autre livre, ou dont un extrait n'existe pas, est refusé en entier.
  await fichier.setInputFiles(json(carnet('0'.repeat(64))));
  await expect(page.getByRole('alert')).toContainText('écrit pour un autre livre');
  const faux = carnet(sha);
  faux.questions[1]!.sources[0]!.extrait = "Ce passage n'existe pas.";
  await fichier.setInputFiles(json(faux));
  await expect(page.getByRole('alert')).toContainText('1 question cite un passage introuvable');
  await expect(preparer).toContainText('3 questions, toutes rattachées');
  await fichier.setInputFiles(json(carnet(sha)));
  await expect(preparer).toContainText('7 questions, toutes rattachées');

  // Chaque réglage restreint les questions, et le dit quand il n'en reste aucune.
  const etat = preparer.getByRole('status');
  await preparer.getByRole('button', { name: 'À retravailler' }).click();
  await expect(etat).toHaveText('Aucune question à retravailler pour le moment.');
  await preparer.getByRole('button', { name: 'Une séance' }).click();
  await expect(preparer.getByRole('button', { name: 'Commencer' })).toBeDisabled();
  await preparer.getByRole('combobox', { name: 'Séance' }).selectOption('3');
  await expect(etat).toContainText('1 question sur 1 disponible');
  await preparer.getByRole('button', { name: 'Les définitions' }).click();
  await expect(etat).toContainText('3 questions sur 3 disponibles');
  await preparer.getByRole('button', { name: 'Toutes les séances' }).click();
  await preparer.getByRole('button', { name: 'Intermédiaire' }).click();
  await expect(etat).toContainText('1 question sur 1 disponible');
  await preparer.getByRole('button', { name: 'Tous', exact: true }).first().click();

  // Toutes les questions, chacune avec sa réponse. La correction n'apparaît qu'après.
  await preparer.getByRole('button', { name: 'Commencer' }).click();
  const correction = page.getByRole('region', { name: 'Correction' }), valider = page.getByRole('button', { name: 'Valider ma réponse' });
  for (let i = 1; i <= 7; i++) {
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`Question ${i} sur 7`);
    await expect(correction).toHaveCount(0);
    const enonce = (await page.getByRole('region', { name: 'Question' }).getByRole('heading', { level: 2 }).textContent())!.replaceAll('\u00a0', ' ');
    if (enonce.startsWith('Quels choix')) {
      await page.getByRole('checkbox', { name: 'Premier choix' }).check();
      await page.getByRole('checkbox', { name: 'Troisième choix' }).check();
      await valider.click();
      await expect(correction).toContainText('Réponse en partie juste');
      await expect(page.getByText("Juste, vous ne l'aviez pas choisie.")).toHaveCount(1);
      await expect(page.getByText("Inexacte, vous l'aviez choisie.")).toHaveCount(1);
      await expect(correction.getByRole('blockquote')).toHaveText(POINT);
    } else if (enonce.startsWith('Quel mot')) {
      await page.getByLabel('Votre réponse').fill('Un exemple');
      await valider.click();
      await expect(correction).toContainText('contient les mots attendus');
      await page.getByRole('button', { name: 'Mettre de côté' }).click();
    } else if (enonce.startsWith('Que relient')) {
      await page.getByLabel('Votre réponse').fill('Ma réponse rédigée');
      await valider.click();
      await expect(correction).toContainText('Les deux séances diffèrent ici.');
      await expect(correction).toContainText('Mise en relation, non écrite telle quelle dans le cours');
      await expect(correction).toContainText('Dans vos cours : séances 1, 2');
      // Rien n'est noté à la place de la personne.
      expect((await lire(page, 'fiches') as Reponse[]).find((f) => f.type === 'reponseRevision' && f.champs.question === 'relie')!.champs.resultat).toBeNull();
      await correction.getByRole('checkbox', { name: 'Point un' }).check();
      await expect(correction).toContainText('« En partie » semble convenir');
      await correction.getByRole('button', { name: 'Réussie' }).click();
      // Le passage dans le livre, puis le retour à la même question.
      await correction.getByRole('link', { name: 'Séance 2, page 2' }).click();
      await expect(page.locator('[data-page="2"] .texte-livre')).toContainText('Wudu');
      await page.getByRole('link', { name: 'Retour à la révision' }).click();
      await expect(correction).toContainText('Les deux séances diffèrent ici.');
    } else if (enonce.startsWith('Que dit le livre')) {
      await page.getByRole('checkbox', { name: 'Cette information ne figure pas dans tes cours.' }).check();
      await valider.click();
      await expect(correction).toContainText('Bonne réponse');
      await expect(correction).toContainText('Où le sujet est évoqué');
    } else if (enonce.includes('Salat')) {
      await page.getByRole('button', { name: 'Je ne sais pas' }).click();
      await expect(correction).toContainText(SENS);
    } else if (enonce.includes('Wudu')) { /* Passée sans réponse. */ } else {
      await page.getByLabel('Votre réponse').fill('Une réponse');
      await valider.click();
      await correction.getByRole('button', { name: 'Réussie' }).click();
    }
    if (i < 7) await page.getByRole('button', { name: enonce.includes('« Wudu') ? 'Passer' : 'Suivante' }).click();
  }
  await page.getByRole('button', { name: 'Voir le résultat' }).click();
  const resultat = page.getByRole('region', { name: 'Résultat de la session' });
  await expect(resultat).toContainText('4 sur 6');
  await expect(resultat).toContainText('Une question sans réponse ne compte ni comme réussie, ni comme ratée.');

  // Reprise des deux erreurs, arrêtée avant la fin.
  await resultat.getByRole('button', { name: 'Reprendre les 2 questions à revoir' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Question 1 sur 2');
  await page.getByRole('button', { name: 'Terminer' }).click();
  await expect(resultat).toContainText('Aucune réponse évaluée');

  // L'historique survit au rechargement et reste lisible hors ligne.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await contexte.setOffline(true);
  await page.getByRole('link', { name: 'Retour aux révisions' }).click();
  await page.reload();
  const chiffre = (nom: string, p = page) => p.locator('.legende-revision div').filter({ hasText: nom }).locator('dd');
  for (const [nom, n] of [['Réussies', 4], ['En partie', 1], ['À retravailler', 1], ['Pas encore posées', 1]] as const) await expect(chiffre(nom)).toHaveText(String(n));
  await expect(page.getByRole('region', { name: 'Sessions réalisées' }).getByRole('listitem')).toHaveCount(2);
  await preparer.getByRole('button', { name: 'Mises de côté' }).click();
  await expect(etat).toContainText('1 question sur 1 disponible');
  await contexte.setOffline(false);

  // Interroger : des passages du livre, ou l'aveu qu'il n'en parle pas.
  const interroger = page.getByRole('region', { name: 'Interroger mes cours' });
  await interroger.getByLabel('Votre question').fill('Que sont les horaires ?');
  await interroger.getByRole('button', { name: 'Chercher' }).click();
  await expect(interroger.getByRole('link', { name: 'Séance 1, page 1' })).toBeVisible();
  await interroger.getByLabel('Votre question').fill('Combien de planètes ?');
  await interroger.getByRole('button', { name: 'Chercher' }).click();
  await expect(interroger.getByRole('status')).toContainText('Cette information ne figure pas dans tes cours.');

  // Une copie reprise ailleurs rend le carnet, les réponses et la progression.
  const phrase = 'quatre mots sans lien', autre = await ouvrir(browser, 820, 1180);
  await page.goto('./#/reglages');
  await page.getByLabel('Phrase secrète', { exact: true }).fill(phrase);
  await page.getByLabel('La même phrase, encore une fois').fill(phrase);
  const attente = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Créer la copie' }).click();
  const copie = readFileSync(await (await attente).path());
  expect(copie.includes('Quels choix')).toBe(false);
  await autre.page.getByRole('button', { name: "J'ai déjà une copie" }).click();
  await autre.page.getByLabel('Fichier de copie').setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: copie });
  await autre.page.getByLabel('Phrase secrète de la copie').fill(phrase);
  await autre.page.getByRole('button', { name: 'Reprendre cette copie' }).click();
  await expect.poll(async () => (await lire(autre.page, 'ouvrages')).length, { timeout: 20_000 }).toBe(1);
  await autre.page.goto('./#/religion/revisions');
  await autre.page.reload();
  await expect(autre.page.getByRole('region', { name: 'Réviser mes cours' })).toContainText('7 questions, toutes rattachées');
  await expect(chiffre('Réussies', autre.page)).toHaveText('4');
  expect([...problemes, ...autre.problemes]).toEqual([]);
  await contexte.close();
  await autre.contexte.close();
});
