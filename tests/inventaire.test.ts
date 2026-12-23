import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { chercherInventaire, preparer, questionsParNotion, schemaInventaire } from '../src/partage/inventaire.ts';
import { indexer, type Fragment, type PageLue } from '../src/partage/ouvrage.ts';
import { BaseLocale } from '../src/web/base-locale.ts';
import { adresseVue, vueDe } from '../src/web/ecrans/cours/vues.ts';
import { livreOuvert } from '../src/web/modules.ts';
import { creerCopie, empreinte, reprendreCopie } from '../src/web/sans-compte/sauvegarde.ts';

// Livre et inventaire inventés.
const f = (texte: string, y: number, corps = 10.6, x = 61): Fragment => ({ texte, x, y, corps, largeur: texte.length * 5, fin: true });
const page = (...fragments: Fragment[]): PageLue => ({ largeur: 595, hauteur: 842, fragments });
const index = indexer([
  page(f('Chapitre 1. Séance 1 — Le wudu', 600, 16.2), f('Récapitulatif', 515, 11.9), f('1. Les étapes', 446), f('- Laver le visage, puis', 430), f('les mains.', 414), f('2. Se préparer', 390), f('1) Choisir un endroit propre.', 374), f('Définitions', 340, 11.9), f('Wudu', 320, 9.9, 66), f('Petites ablutions.', 320, 9.9, 150)),
  page(f('Chapitre 2. Séance 2 — Le wudu, suite', 700, 16.2), f('Récapitulatif', 660, 11.9), f('1. Les étapes', 640), f('- Laver les mains, puis le visage.', 624)),
]);
const octets = new TextEncoder().encode('livre inventé').buffer as ArrayBuffer, EMPREINTE = await empreinte(octets);
const inventaire = (plus: object = {}) => ({
  format: 'siloto-inventaire', version: 1, edition: 1, empreinte: EMPREINTE,
  matieres: [{ nom: 'Fiqh', themes: [{ nom: 'Pureté', sous: [{ nom: 'Ablutions', notions: [{ cle: 'wudu', nom: 'Wudu' }, { cle: 'ordre', nom: 'Ordre des gestes' }] }] }] }],
  elements: [
    { id: 's1-001', seance: 1, type: 'Définition', notions: ['wudu'], enonce: 'Wudu', definition: 'Petites ablutions.', passages: [{ page: 1, texte: 'Petites ablutions.' }] },
    { id: 's1-002', seance: 1, type: 'Règle', notions: ['ordre', 'wudu'], enonce: 'Ordre donné en séance 1', passages: [{ page: 1, texte: 'Laver le visage, puis les mains.' }] },
    { id: 's2-001', seance: 2, type: 'Règle', notions: ['ordre'], enonce: 'Ordre donné en séance 2', passages: [{ page: 2, texte: 'Laver les mains, puis le visage.' }] },
  ],
  vocabulaire: [{ nom: 'Wudu', formes: ['Woudou'], definitions: ['s1-001'], presences: [{ seance: 1, pages: [1] }] }],
  divergences: [{ id: 'd01', sujet: 'Ordre des gestes', nature: 'Contradiction', notion: 'ordre', ecart: 'Deux ordres différents.', question: 'Quel ordre retenir ?', passages: [{ libelle: 'Séance 1', seance: 1, page: 1, texte: 'Laver le visage, puis les mains.' }, { libelle: 'Séance 2', seance: 2, page: 2, texte: 'Laver les mains, puis le visage.' }] }],
  aVerifier: [], absents: [], voisins: [], ...plus,
});
const lu = (plus?: object) => schemaInventaire.parse(inventaire(plus));

describe('inventaire d’un livre', () => {
  it('situe chaque passage à sa page, même coupé sur deux lignes, et relie les notions', () => {
    const { inventaire: inv, refuses } = preparer(index, lu());
    expect(refuses).toEqual([]);
    expect(inv.elements.map((e) => [e.passages[0]!.page, e.passages[0]!.haut > 0])).toEqual([[1, true], [1, true], [2, true]]);
    expect(inv.notions.get('wudu')).toMatchObject({ matiere: 0, liees: ['ordre'] });
    expect(inv.notions.get('ordre')!.elements.map((e) => e.id)).toEqual(['s1-002', 's2-001']);
    expect(inv.divergences[0]!.passages.map((p) => p.page)).toEqual([1, 2]);
  });
  it('refuse un passage ou une définition que le livre ne contient pas', () => {
    const e = lu().elements;
    expect(preparer(index, lu({ elements: [{ ...e[0]!, definition: 'Grandes ablutions.' }, e[1], { ...e[2]!, passages: [{ page: 2, texte: 'Laver les pieds.' }] }] })).refuses).toEqual(['s1-001', 's2-001']);
    // Le bon texte, annoncé dans une autre séance.
    expect(preparer(index, lu({ elements: [e[0], e[1], { ...e[2]!, seance: 1 }] })).refuses).toEqual(['s2-001']);
  });
  it('sépare le terme de son explication quand le passage est une ligne du tableau', () => {
    const e = lu().elements, { inventaire: inv, refuses } = preparer(index, lu({ elements: [e[0], e[1], { ...e[2]!, seance: 1, passages: [{ page: 1, texte: 'Wudu Petites ablutions.' }] }] }));
    expect(refuses).toEqual([]);
    expect(inv.elements[2]!.passages[0]).toMatchObject({ terme: 'Wudu', texte: 'Petites ablutions.' });
    // Un signe ajouté à une définition suffit à la refuser.
    expect(preparer(index, lu({ elements: [{ ...e[0]!, definition: '-Petites ablutions.' }, e[1], e[2]] })).refuses).toEqual(['s1-001']);
  });
  it('refuse un identifiant en double, une notion ou une définition inconnue', () => {
    const e = lu().elements, v = lu().vocabulaire[0]!;
    for (const plus of [{ elements: [e[0], e[0], e[1]] }, { elements: [e[0], { ...e[1]!, notions: ['autre'] }] }, { vocabulaire: [{ ...v, definitions: ['s9-001'] }] }, { version: 2 }]) expect(schemaInventaire.safeParse(inventaire(plus)).success).toBe(false);
  });
  it('rattache une question à la notion dont elle cite un passage', () => {
    const { inventaire: inv } = preparer(index, lu()), q = (id: string, seance: number, page: number, extrait: string) => ({ id, sources: [{ seance, page, extrait }] });
    const r = questionsParNotion(inv, [q('a', 1, 1, 'Petites ablutions.'), q('b', 2, 2, 'puis le visage'), q('c', 1, 1, 'Choisir un endroit propre.')]);
    expect([...r].map(([k, l]) => [k, l.map((x) => x.id)])).toEqual([['wudu', ['a']], ['ordre', ['b']]]);
  });
  it('trouve un mot par une autre orthographe', () => {
    const { inventaire: inv } = preparer(index, lu());
    expect(chercherInventaire(inv, 'woudou')).toMatchObject({ notions: [{ cle: 'wudu' }], vocabulaire: [{ nom: 'Wudu' }] });
    expect(chercherInventaire(inv, 'oudou').vocabulaire).toEqual([]);
  });
  it('garde un sous-chapitre dont la liste est numérotée « 1) »', () => {
    expect(index.seances[0]!.sousChapitres.map((x) => x.nom)).toEqual(['1. Les étapes', '2. Se préparer']);
  });
  it('donne à chaque vue une adresse qui n’ouvre pas le lecteur', () => {
    for (const vue of [{ o: 'themes' }, { o: 'themes', m: 0 }, { o: 'notion', k: 'wudu' }, { o: 'seances' }, { o: 'seance', n: 12 }, { o: 'vocabulaire' }, { o: 'verifier' }] as const) {
      expect(vueDe(adresseVue('essai', vue))).toEqual({ cle: 'essai', vue });
      expect(livreOuvert(adresseVue('essai', vue))).toBeNull();
    }
    for (const a of ['#/religion/cours', '#/religion/cours/essai/3', '#/religion/cours/voir/essai/notion', '#/religion/cours/voir/essai/seance/x']) expect(vueDe(a)).toBeNull();
  });
  it('suit le livre dans la copie, l’ajoute à un livre déjà présent, sans jamais reculer d’édition', async () => {
    const livre = { cle: 'essai', titre: 'Essai', nomFichier: 'e.pdf', empreinte: EMPREINTE, octets, ajouteLe: '2026-01-01T00:00:00.000Z' }, edition = (n: number) => ({ ...lu({ edition: n }), ajouteLe: '2026-01-02T00:00:00.000Z' });
    const bases = ['inv-a', 'inv-b', 'inv-c', 'inv-d'].map((n) => new BaseLocale(n)) as [BaseLocale, BaseLocale, BaseLocale, BaseLocale];
    await bases[0].ouvrages.put({ ...livre, inventaire: edition(2) });
    await bases[2].ouvrages.put(livre);
    await bases[3].ouvrages.put({ ...livre, inventaire: edition(3) });
    const copie = await creerCopie(bases[0], 'phrase inventée');
    for (const b of bases.slice(1)) await reprendreCopie(b, copie, 'phrase inventée');
    expect(await Promise.all(bases.map(async (b) => (await b.ouvrages.get('essai'))?.inventaire?.edition))).toEqual([2, 2, 2, 3]);
  });
});
