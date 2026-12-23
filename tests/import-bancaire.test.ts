import { expect, it } from 'vitest';
import { analyser, decoder, deviner, extraire, formatDates, lireCsv, lireDate, lireMontant, manque, marchand, preparer, type Contexte, type Ecriture } from '../src/partage/import-bancaire.ts';
import { verifierFiche, type Coffre, type Enveloppe, type Mouvement, type Recurrent } from '../src/partage/types-fiches.ts';

const LE = '2026-12-20T10:00:00.000Z';
let n = 0;
const id = () => `${String(++n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const ctx = (p: Partial<Contexte> = {}): Contexte => ({ mouvements: [], supprimes: [], recurrents: [], enveloppes: [], coffres: [], compte: 'Compte courant', ...p });
const lire = (csv: string) => { const l = lireCsv(csv), r = deviner(l)!; return extraire(l, r); };
const ecrire = (csv: string, c: Contexte, ajuster: (p: ReturnType<typeof analyser>) => void = () => {}) => {
  const { lues, rejets } = lire(csv), p = analyser(lues, c); ajuster(p);
  const f = preparer(p, rejets, { importId: id(), nomFichier: 'releve.csv', compte: c.compte, horsSolde: false, le: LE }, id);
  for (const x of f) if (x.type !== 'mouvement' || x.champs.sens) expect(verifierFiche(x.type, x.champs), JSON.stringify(x)).toEqual({ ok: true });
  return { p, f };
};
const enBase = (f: Ecriture[]) => f.filter((x) => x.type === 'mouvement').map((x) => ({ id: x.id, champs: x.champs as unknown as Mouvement }));
const RELEVE = `Date;Libellé;Débit;Crédit
01/12/2026;CARTE 30/11 CARREFOUR CITY CB*1234;82,40;
03/12/2026;PRLV SEPA EDF CLIENTS;96,00;
05/12/2026;VIR SEPA RECU EMPLOYEUR SA;;3 200,00
06/12/2026;CARTE 05/12 LA PETITE BOUTIQUE;12,00;`;

it('lit les montants au centime, et refuse ce qui est équivoque', () => {
  for (const [t, c] of [['1 234,56', 123456], ['-12,5 €', -1250], ['1.234,56', 123456], ['1,234.56', 123456], ['12,50-', -1250], ['(3,10)', -310], ['+0,29', 29], ['1 000', 100000], ['1\u202f000,10', 100010], ['0,00', 0], ['1.234.567', 123456700]] as const) expect(lireMontant(t), t).toBe(c);
  for (const t of ['', '1,234', '1.234', 'abc', '12,345', '1.234.56', '--3']) expect(lireMontant(t), t).toBeNull();
});

it('reconnaît un seul format de date pour toute la colonne', () => {
  expect(formatDates(['01/02/2026', '13/02/2026'])).toBe('jma');
  expect(formatDates(['01/02/2026', '02/13/2026', '02/14/2026'])).toBe('mja');
  expect(formatDates(['01/02/2026'])).toBe('jma');
  expect([lireDate('31/02/2026', 'jma'), lireDate('5/1/26', 'jma'), lireDate('2026-12-05 10:22:01', 'amj')]).toEqual([null, '2026-01-05', '2026-12-05']);
});

it('lit les présentations habituelles des banques', () => {
  const avecIntro = `Compte ; 00012345\nSolde au 20/12/2026 ; 1 200,00\n\nDate de comptabilisation;Libelle simplifie;Libelle operation;Reference;Informations complementaires;Type operation;Categorie;Sous categorie;Debit;Credit;Date operation;Date de valeur\n04/12/2026;CARREFOUR;CB CARREFOUR FACT 031226;AB12;;Carte bancaire;Alimentation;Hyper;-82,40;;03/12/2026;05/12/2026`;
  expect(lire(avecIntro).lues).toMatchObject([{ jour: '2026-12-03', jourValeur: '2026-12-05', montantCentimes: -8240, reference: 'AB12', categorie: 'Alimentation', libelle: 'CB CARREFOUR FACT 031226' }]);
  expect(lire('dateOp;dateVal;label;category;amount\n2026-12-03;2026-12-04;"CARTE 02/12/26 ""LE"" CAFE; PARIS";Restaurants;"-1 012,00"').lues).toMatchObject([{ jour: '2026-12-03', libelle: 'CARTE 02/12/26 "LE" CAFE; PARIS', montantCentimes: -101200 }]);
  expect(lire('Date,Description,Amount,Currency,State\n2026-12-03,Shop,-10.00,EUR,COMPLETED\n2026-12-04,Shop,-10.00,USD,COMPLETED\n2026-12-05,Shop,-9.00,EUR,PENDING\n2026-12-06,Shop,-9.00,EUR,REVERTED')).toMatchObject({ lues: [{ enAttente: false }, { enAttente: true }], rejets: [{ raison: 'Montant en USD, pas en euros' }, { raison: 'Opération « REVERTED »' }] });
  expect(lire('Date;Libellé;Montant;Sens\n03/12/2026;A;10,00;D\n03/12/2026;B;10,00;C').lues.map((l) => l.montantCentimes)).toEqual([-1000, 1000]);
  expect(lire('03/12/2026;CB BOULANGERIE;-3,20\n04/12/2026;CB LIBRAIRIE;-15,00').lues).toHaveLength(2);
  expect(deviner(lireCsv('a;b\n1;2'))).toBeNull();
  expect(decoder(new Uint8Array([0x4c, 0x69, 0x62, 0x65, 0x6c, 0x6c, 0xe9]))).toBe('Libellé');
});

it('ne perd aucune ligne d’un fichier incomplet', () => {
  const { lues, rejets } = lire(`${RELEVE}\n07/12/2026;SANS MONTANT;;\npas une date;X;5,00;\n08/12/2026;NUL;0,00;\n09/12/2026;DEUX;1,00;2,00\n10/12/2026;COUP`);
  expect(lues).toHaveLength(4);
  expect(rejets.map((r) => r.raison)).toEqual(['Montant absent', 'Date illisible', 'Montant nul', 'Débit et crédit remplis sur la même ligne', 'Montant absent']);
});

it('nettoie un libellé sans inventer de commerçant', () => {
  expect(marchand('CARTE 30/11 CARREFOUR CITY CB*1234')).toBe('carrefour city');
  expect(marchand('PRLV SEPA EDF CLIENTS 0098765432')).toBe('edf clients');
});

it('propose, sans rien inventer, et demande pour les virements', () => {
  const p = analyser(lire(RELEVE).lues, ctx({ enveloppes: [{ id: id(), champs: { nom: 'courses', creeLe: LE } as Enveloppe }] }));
  expect(p.map((x) => [x.groupe, x.choix, x.sens, x.categorie])).toEqual([['nouvelle', 'ajouter', 'depense', 'Courses'], ['nouvelle', 'ajouter', 'depense', 'Énergie'], ['verifier', null, 'revenu', null], ['nouvelle', 'ajouter', 'depense', null]]);
  expect(p[0]!.enveloppeId).not.toBeNull();
  expect(p[3]).toMatchObject({ libelle: 'La Petite Boutique', source: null });
});

it('n’ajoute que les nouveautés quand deux relevés se chevauchent', () => {
  const { f } = ecrire(RELEVE, ctx(), (p) => { p[2]!.choix = 'ajouter'; });
  const base = enBase(f);
  expect(base).toHaveLength(4);
  // Le même fichier, une seconde fois : rien de neuf.
  expect(enBase(ecrire(RELEVE, ctx({ mouvements: base })).f)).toHaveLength(0);
  // Une opération corrigée depuis reste reconnue.
  const corrigee = base.map((m, i) => (i ? m : { ...m, champs: { ...m.champs, montantCentimes: 1, jour: '2026-11-01', libelle: 'Autre' } }));
  const suite = ecrire(`${RELEVE}\n12/12/2026;CARTE 11/12 LIDL;20,00;`, ctx({ mouvements: corrigee }));
  expect(suite.p.map((x) => x.groupe)).toEqual(['deja', 'deja', 'deja', 'deja', 'nouvelle']);
  expect(suite.f.at(-1)!.champs).toMatchObject({ lues: 5, ajoutees: 1, dejaLa: 4 });
  // Un autre compte n'est pas confondu.
  expect(analyser(lire(RELEVE).lues, ctx({ mouvements: base, compte: 'Compte joint' })).some((x) => x.groupe === 'deja')).toBe(false);
});

it('signale deux lignes identiques au lieu de choisir', () => {
  const deux = `Date;Libellé;Montant\n03/12/2026;CB METRO;-2,10\n03/12/2026;CB METRO;-2,10`;
  const { p, f } = ecrire(deux, ctx());
  expect(p.map((x) => x.choix)).toEqual(['ajouter', null]);
  expect(enBase(f)).toHaveLength(1);
  // La première est là : l'autre reste signalée au relevé suivant.
  expect(analyser(lire(deux).lues, ctx({ mouvements: enBase(f) })).map((x) => x.groupe)).toEqual(['deja', 'verifier']);
});

it('utilise la référence de la banque quand elle identifie vraiment l’opération', () => {
  const csv = (date: string, montant: string, ref = 'R1') => `Date;Libellé;Montant;Référence\n${date};CB A;${montant};${ref}\n09/12/2026;CB B;-1,00;R9`;
  const base = enBase(ecrire(csv('03/12/2026', '-5,00'), ctx()).f);
  expect(analyser(lire(csv('04/12/2026', '-5,00')).lues, ctx({ mouvements: base }))[0]!.groupe).toBe('deja');
  expect(analyser(lire(csv('03/12/2026', '-6,00')).lues, ctx({ mouvements: base }))[0]).toMatchObject({ groupe: 'verifier', choix: null });
  expect(lire('Date;Libellé;Montant;Référence\n03/12/2026;A;-1,00;X\n04/12/2026;B;-1,00;X').lues.map((l) => l.reference)).toEqual([null, null]);
});

it('rapproche une saisie à la main ou une échéance, sans double compte', () => {
  const r = '9f8b3c1e-5a4d-4c2b-8e7f-0123456789ab', loyer = { id: r, champs: { nom: 'Loyer', genre: 'charge', montantCentimes: 95000, debut: '2026-01-05', frequence: 'mensuel', creeLe: LE } as Recurrent };
  const main = { id: id(), champs: { sens: 'depense', montantCentimes: 1200, jour: '2026-12-05', libelle: 'Cadeau', creeLe: LE } as Mouvement };
  const csv = 'Date;Libellé;Montant\n06/12/2026;CB BOUTIQUE;-12,00\n04/12/2026;PRLV LOYER DECEMBRE;-950,00';
  const { p, f } = ecrire(csv, ctx({ mouvements: [main], recurrents: [loyer] }), (l) => { l[0]!.choix = 'relier'; });
  expect(p.map((x) => x.groupe)).toEqual(['verifier', 'nouvelle']);
  expect(f[0]).toMatchObject({ id: main.id, champs: { banque: { montantCentimes: -1200 } } });
  expect(Object.keys(f[0]!.champs)).toEqual(['banque']);
  expect(f[1]).toMatchObject({ id: '20261205-5a4d-4c2b-8e7f-0123456789ab', champs: { recurrentId: r, echeance: '2026-12-05', jour: '2026-12-04' } });
  // L'échéance déjà réglée à la main est retrouvée.
  const regle = { id: id(), champs: { sens: 'depense', montantCentimes: 95000, jour: '2026-12-05', recurrentId: r, echeance: '2026-12-05', creeLe: LE } as Mouvement };
  expect(analyser(lire(csv).lues, ctx({ mouvements: [regle], recurrents: [loyer] }))[1]).toMatchObject({ groupe: 'verifier', choix: 'relier' });
});

it('ne ramène pas une opération supprimée, et laisse de côté celles en attente', () => {
  const base = enBase(ecrire(RELEVE, ctx()).f);
  expect(analyser(lire(RELEVE).lues, ctx({ supprimes: base }))[0]).toMatchObject({ groupe: 'verifier', choix: 'ignorer' });
  expect(analyser(lire('Date;Libellé;Montant;Statut\n03/12/2026;CB A;-5,00;En attente').lues, ctx())[0]).toMatchObject({ groupe: 'verifier', choix: 'ignorer' });
});

it('range l’épargne, les prêts et les virements internes hors des dépenses', () => {
  const coffre = { id: id(), champs: { nom: 'Voyage', genre: 'epargne', creeLe: LE } as Coffre };
  const { p, f } = ecrire('Date;Libellé;Montant\n03/12/2026;VIR LIVRET;-100,00\n04/12/2026;VIR SAMI;-50,00\n05/12/2026;VIR AUTRE COMPTE;-10,00', ctx({ coffres: [coffre] }), (l) => {
    expect(manque(Object.assign(l[0]!, { choix: 'ajouter', sens: 'epargne' }))).toContain('épargne'); l[0]!.coffreId = coffre.id;
    expect(manque(Object.assign(l[1]!, { choix: 'ajouter', sens: 'pret' }))).toContain('personne'); l[1]!.personne = 'Sami';
    Object.assign(l[2]!, { choix: 'ajouter', sens: 'virementSortant' });
  });
  expect(p.map(manque)).toEqual([null, null, null]);
  expect(f.map((x) => x.type)).toEqual(['mouvement', 'coffre', 'mouvement', 'mouvement', 'importBancaire']);
  expect(f[2]!.champs.coffreId).toBe(f[1]!.id);
  // La même nature est proposée la fois suivante, d'après ce choix.
  expect(analyser(lire('Date;Libellé;Montant\n03/01/2027;VIR LIVRET;-100,00').lues, ctx({ mouvements: enBase(f), coffres: [coffre] }))[0]).toMatchObject({ sens: 'epargne', coffreId: coffre.id, choix: 'ajouter' });
});
