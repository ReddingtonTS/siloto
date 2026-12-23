import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { idPage } from '../src/partage/lecture-coran.ts';
import { BaseLocale, lireFiches } from '../src/web/base-locale.ts';
import { ecrire, purger } from '../src/web/sans-compte/fiches.ts';
import { creerCopie, reprendreCopie, tableau, tableauDons, tableauFinances } from '../src/web/sans-compte/sauvegarde.ts';

let tel: BaseLocale, pc: BaseLocale, n = 0;
const phrase = 'quatre mots sans lien';
const creeLe = '2026-12-22T08:00:00.000Z';
const a = (h: number) => new Date(Date.UTC(2026, 11, 22, h));
const creer = async (b: BaseLocale, texte: string, h = 8) => {
  const id = crypto.randomUUID();
  await ecrire(b, 'idee', id, 'modifier', { texte, creeLe }, a(h));
  return id;
};

beforeEach(() => {
  tel = new BaseLocale(`local-tel${++n}`);
  pc = new BaseLocale(`local-pc${n}`);
});

it('reprend une copie chiffrée à l’identique, corbeille et prénom compris', async () => {
  await tel.meta.put({ cle: 'nom', valeur: 'Camille' });
  await creer(tel, 'Idée é € 🌾');
  await ecrire(tel, 'idee', await creer(tel, 'Jetée'), 'supprimer', {}, a(9));
  const copie = await creerCopie(tel, phrase);
  expect(copie).not.toContain('Idée');
  expect(copie).not.toContain('Camille');
  expect(await reprendreCopie(pc, copie, phrase)).toEqual({ ajoutees: 2, remplacees: 0 });
  expect(await pc.fiches.toArray()).toEqual(await tel.fiches.toArray());
  expect((await pc.meta.get('nom'))?.valeur).toBe('Camille');
  expect(await reprendreCopie(pc, copie, phrase)).toEqual({ ajoutees: 0, remplacees: 0 });
});

it('garde la version la plus récente et ne supprime rien', async () => {
  const id = await creer(tel, 'Ancienne'), autre = await creer(tel, 'Départ');
  const copie = await creerCopie(tel, phrase);
  await reprendreCopie(pc, copie, phrase);
  await creer(pc, 'Seulement ici');
  await ecrire(pc, 'idee', id, 'modifier', { texte: 'Plus récente' }, a(10));
  await ecrire(tel, 'idee', autre, 'modifier', { texte: 'Arrivée' }, a(11));
  expect(await reprendreCopie(pc, await creerCopie(tel, phrase), phrase)).toEqual({ ajoutees: 0, remplacees: 1 });
  expect((await lireFiches(pc, 'idee')).map((f) => f.champs.texte).sort()).toEqual(['Arrivée', 'Plus récente', 'Seulement ici']);
});

it('ne modifie rien avec une mauvaise phrase, un fichier abîmé ou étranger', async () => {
  await creer(tel, 'Secrète');
  const copie = await creerCopie(tel, phrase);
  const abimee = JSON.parse(copie) as { donnees: string };
  abimee.donnees = (abimee.donnees[0] === 'A' ? 'B' : 'A') + abimee.donnees.slice(1);
  await expect(reprendreCopie(pc, copie, 'autre phrase secrète')).rejects.toThrow('Phrase secrète incorrecte');
  await expect(reprendreCopie(pc, JSON.stringify(abimee), phrase)).rejects.toThrow('fichier abîmé');
  await expect(reprendreCopie(pc, '{"a":1}', phrase)).rejects.toThrow("n'est pas une copie");
  expect(await pc.fiches.count()).toBe(0);
});

it('refuse une copie dont une seule fiche est invalide', async () => {
  await creer(tel, 'Bonne');
  await tel.fiches.put({ id: crypto.randomUUID(), type: 'idee', champs: { texte: 'x', lien: 'javascript:alert(1)', creeLe }, versions: {}, rev: 0, purgee: false, supprimeLe: null, modifieLe: creeLe });
  await expect(reprendreCopie(pc, await creerCopie(tel, phrase), phrase)).rejects.toThrow('ne reconnaît pas');
  expect(await pc.fiches.count()).toBe(0);
});

it('vide la corbeille après 30 jours, pas avant', async () => {
  const id = await creer(tel, 'Jetée');
  await ecrire(tel, 'idee', id, 'supprimer', {}, a(9));
  await purger(tel, new Date(a(9).getTime() + 29 * 86_400_000));
  expect(await tel.fiches.count()).toBe(1);
  await purger(tel, new Date(a(9).getTime() + 31 * 86_400_000));
  expect(await tel.fiches.count()).toBe(0);
});

it('protège le tableau contre les formules', async () => {
  await creer(tel, '=1+1');
  expect(await tableau(tel, 'idee')).toContain(`"'=1+1"`);
});

it('une page confirmée ne redevient pas « seulement ouverte » après une reprise', async () => {
  const jour = '2026-12-22', page = 12, id = idPage(jour, page), noter = (b: BaseLocale, champs: object, h: number) => ecrire(b, 'pageCoran', id, 'modifier', { jour, page, creeLe, ...champs }, a(h));
  const lire = async (b: BaseLocale) => (await lireFiches(b, 'pageCoran'))[0]!.champs;
  await noter(tel, { parcourue: true, lue: true }, 9);
  await noter(pc, {}, 11);
  const duTel = await creerCopie(tel, phrase), duPc = await creerCopie(pc, phrase);
  // Dans les deux sens, la confirmation reste, et une seconde reprise ne change plus rien.
  expect(await reprendreCopie(pc, duTel, phrase)).toEqual({ ajoutees: 0, remplacees: 1 });
  expect(await lire(pc)).toEqual({ jour, page, creeLe, parcourue: true, lue: true });
  expect(await reprendreCopie(pc, duTel, phrase)).toEqual({ ajoutees: 0, remplacees: 0 });
  await reprendreCopie(tel, duPc, phrase);
  expect(await lire(tel)).toEqual({ jour, page, creeLe, parcourue: true, lue: true });
  // Une confirmation retirée ensuite reste retirée.
  await noter(pc, { lue: false }, 12);
  await reprendreCopie(pc, duTel, phrase);
  expect((await lire(pc)).lue).toBe(false);
  await reprendreCopie(tel, await creerCopie(pc, phrase), phrase);
  expect((await lire(tel)).lue).toBe(false);
}, 20_000);

it('garde toutes les fiches de Finances, anciennes et nouvelles, dans une copie', async () => {
  const id = () => crypto.randomUUID(), b = id(), r = id(), p = id(), imp = id(), op = id();
  const fiches: [string, Parameters<typeof ecrire>[1], object][] = [
    // Première version.
    [id(), 'mouvement', { sens: 'remboursement', montantCentimes: 100, jour: '2026-01-02', creeLe }], [id(), 'coffre', { nom: 'Ancien crédit', genre: 'dette', departCentimes: 5_000, creeLe }], [id(), 'enveloppe', { nom: 'Courses', budgetCentimes: 30_000, creeLe }],
    // Depuis la refonte.
    [b, 'enveloppe', { nom: 'Trajets', budgetCentimes: 15_000, periode: 'hebdomadaire', icone: 'voiture', creeLe }], [id(), 'ajustement', { enveloppeId: b, jour: '2026-12-10', avant: { budgetCentimes: 10_000 }, apres: { budgetCentimes: 15_000 }, motif: 'Travaux', creeLe }],
    [r, 'recurrent', { nom: 'Loyer', genre: 'charge', montantCentimes: null, debut: '2026-01-05', frequence: 'bimestriel', pauses: [{ debut: '2026-03-01', fin: null }], rappelJours: 3, creeLe }],
    [p, 'coffre', { nom: 'Sami', genre: 'pret', creeLe }], [op, 'mouvement', { sens: 'pret', montantCentimes: 4_000, jour: '2026-12-01', coffreId: p, banque: { importId: imp, compte: 'Compte principal', jour: '2026-12-01', libelle: 'VIR SAMI', montantCentimes: -4_000 }, creeLe }],
    [id(), 'correction', { mouvementId: op, changements: [{ champ: 'montantCentimes', avant: 3_000, apres: 4_000 }], creeLe }], [imp, 'importBancaire', { nomFichier: 'r.csv', compte: 'Compte principal', lues: 2, ajoutees: 1, reliees: 0, dejaLa: 0, nonRetenues: [{ texte: 'x', raison: 'Date illisible' }], creeLe }],
    [id(), 'mouvement', { sens: 'avoir', montantCentimes: 500, jour: '2026-12-02', rembourseId: op, auDela: true, creeLe }], [id(), 'don', { creeLe, montantCentimes: 100, jour: '2026-12-01', mouvementId: op }], [id(), 'reglageDon', { mois: 3 }], [id(), 'calculZakat', { jour: '2026-12-01', metal: 'or', prixGramme: 100.5, biensCentimes: 1_000_000, creeLe }],
  ];
  for (const [i, type, champs] of fiches) await ecrire(tel, type, i, 'modifier', champs as never, a(8));
  expect(await reprendreCopie(pc, await creerCopie(tel, phrase), phrase)).toEqual({ ajoutees: fiches.length, remplacees: 0 });
  expect(await pc.fiches.toArray()).toEqual(await tel.fiches.toArray());
});

it('exporte les dons et les coûts nets, chaque don une seule fois', async () => {
  const id = () => crypto.randomUUID(), achat = id(), porte = id(), mv = (i: string, champs: object) => ecrire(tel, 'mouvement', i, 'modifier', { sens: 'depense', jour: '2026-12-01', creeLe, ...champs } as never, a(8)), don = (champs: object) => ecrire(tel, 'don', id(), 'modifier', { creeLe, ...champs } as never, a(8));
  await mv(achat, { montantCentimes: 10_000, libelle: 'Chaussures' });
  await mv(id(), { sens: 'avoir', montantCentimes: 2_000, rembourseId: achat }); await mv(id(), { sens: 'avoir', montantCentimes: 1_000, rembourseId: achat });
  await mv(porte, { montantCentimes: 1_500, libelle: 'VIR ECOLE' }); await mv(id(), { montantCentimes: 2_500, libelle: 'Mosquée', don: 'zakat' });
  await don({ jour: '2026-12-01', montantCentimes: 1_500, beneficiaire: 'Une école', mouvementId: porte });
  await don({ jour: '2026-12-03', montantCentimes: 1_250, beneficiaire: '=Une association', commentaire: 'Collecte ; hiver', genre: 'sadaqa' });
  await don({ beneficiaire: 'Sans montant' });
  const lire = (csv: string) => { const [t, ...l] = csv.slice(1).split('\r\n').map((x) => x.slice(1, -1).split('";"')); return l.map((x) => Object.fromEntries(t!.map((k, i) => [k, x[i]]))); };
  const f = lire(await tableauFinances(tel)), d = lire(await tableauDons(tel));
  expect(f).toHaveLength(7);
  expect(f.find((x) => x.libelle === 'Chaussures')).toMatchObject({ montantEuros: '100,00', rembourseEuros: '30,00', coutNetEuros: '70,00' });
  expect(f.filter((x) => x.achatRembourse === 'Chaussures')).toHaveLength(2);
  expect(f.find((x) => x.libelle === 'VIR ECOLE')).toMatchObject({ beneficiaire: 'Une école', coutNetEuros: '15,00' });
  expect(f.filter((x) => x.sens === 'don hors dépenses').map((x) => [x.jour, x.montantEuros, x.beneficiaire, x.commentaire])).toEqual([['2026-12-03', '12,50', "'=Une association", 'Collecte ; hiver'], ['', '', 'Sans montant', '']]);
  expect(d.map((x) => [x.montantEuros, x.beneficiaire, x.dansLesDepenses]).sort()).toEqual([['', 'Sans montant', 'non'], ['12,50', "'=Une association", 'non'], ['15,00', 'Une école', 'oui'], ['25,00', 'Mosquée', 'oui']]);
});
