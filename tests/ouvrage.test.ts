import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { chercher, divergences, fusionner, indexer, notionsReunies, seanceA, type Fragment, type PageLue } from '../src/partage/ouvrage.ts';
import { classer } from '../src/partage/themes-cours.ts';
import { BaseLocale, viderAppareil } from '../src/web/base-locale.ts';
import { creerCopie, empreinte, reprendreCopie } from '../src/web/sans-compte/sauvegarde.ts';

// Livre inventé, avec la mise en page d'un export de cours. `y` part du bas de la page.
const H = 842;
const f = (texte: string, y: number, corps = 10.6, x = 61): Fragment => ({ texte, x, y, corps, largeur: texte.length * 5, fin: true });
const page = (...fragments: Fragment[]): PageLue => ({ largeur: 595, hauteur: H, fragments: [f('01/01/2026 10:00', 820, 8, 24), ...fragments, f('https://exemple.test 1/3', 14, 8, 24)] });
const LIVRE = [
  page(f('Sommaire', 700, 16.2), f('1. Séance 1 — Le wudu', 670),
    f('Chapitre 1. Séance 1 — Le wudu et', 600, 16.2), f("l'intention", 582, 16.2), f('Cours du 1 janvier 2026 (déduite de la date)', 560), f('Un résumé inventé.', 540, 10.9),
    f('Récapitulatif', 515, 11.9), f('Points clés :', 495), f('- Un point.', 479), f('1. Les étapes', 446), f('- Laver le visage.', 430), f("Eau de pluie : elle convient pour l'exemple.", 397),
    f('Définitions', 370, 11.9), f('Wudu', 350, 9.9, 66), f('Petites ablutions.', 350, 9.9, 150), f("L'intention", 324, 9.9, 66), f('(niyyah)', 308, 9.9, 66), f('Dans le cœur.', 324, 9.9, 150),
    f('Une ligne coupée en deux', 24)),
  // Même ligne, écrite de nouveau en haut de la page suivante.
  page(f('Une ligne  cou ée, en', 24 + H * 0.9332), f('suite du texte sans rapport.', 780),
    f('Chapitre 2. Séance 2 — Report du cours de Fiqh', 700, 16.2), f('Récapitulatif', 660, 11.9), f('Nouvel horaire', 640), f('- Un autre jour.', 624)),
  page(f('Glossaire', 780, 16.2), f('Wudu', 750, 9.9, 66), f('Petites ablutions.', 750, 9.9, 150), f('Index', 700, 16.2), f('ablutions : ch. 1', 680), f('Wudu : ch. 1,', 664), f('2', 648), f('wudu : ch. 1', 680, 10.6, 303), f('sans chapitre', 664, 10.6, 303)),
];
const index = indexer(LIVRE);

describe("index d'un livre de cours", () => {
  it('relève les séances, leurs parties, leurs sous-chapitres et leurs définitions, avec leur page', () => {
    expect(index.seances.map((s) => [s.n, s.titre, s.date, s.page])).toEqual([[1, "Le wudu et l'intention", '1 janvier 2026', 1], [2, 'Report du cours de Fiqh', null, 2]]);
    const s = index.seances[0]!;
    expect(s.resume).toBe('Un résumé inventé.');
    expect(s.sections.map((x) => x.nom)).toEqual(['Récapitulatif', 'Définitions']);
    expect(s.sousChapitres.map((x) => x.nom)).toEqual(['1. Les étapes', 'Eau de pluie']);
    expect(s.definitions.map((d) => [d.terme, d.texte, d.page])).toEqual([['Wudu', 'Petites ablutions.', 1], ["L'intention (niyyah)", 'Dans le cœur.', 1]]);
    expect(index.annexes.map((a) => a.nom)).toEqual(['Glossaire', 'Index']);
  });
  it("écarte l'en-tête et le pied, réunit une ligne coupée, et signale les doutes", () => {
    // La moitié du haut avait perdu des lettres, celle du bas une virgule : la ligne est entière, une seule fois.
    expect(index.textes[0]!.map((l) => l.t)).toContain('Une ligne coupée, en deux');
    expect(chercher(index, 'coupee en deux')).toHaveLength(1);
    expect(index.textes[1]![0]!.t).toBe('suite du texte sans rapport.');
    expect(index.textes.flat().some((l) => /exemple\.test|10:00/.test(l.t))).toBe(false);
    expect(index.signalements.join('\n')).toContain('1 ligne est coupée');
    expect(index.signalements.join('\n')).toContain('« sans chapitre »');
  });
  it("suit l'index imprimé sans inventer d'endroit", () => {
    const wudu = notionsReunies(index).find((n) => n.nom === 'Wudu')!;
    expect(wudu.seances.map((s) => [s.n, s.lieu?.page ?? null])).toEqual([[1, 1], [2, null]]);
  });
  it('cherche sans accent, apostrophe ni majuscule, au début des mots', () => {
    expect(chercher(index, 'LINTENTION').length).toBeGreaterThan(0);
    expect(chercher(index, 'resume invente')[0]).toMatchObject({ page: 1, mot: 'résumé inventé' });
    expect(chercher(index, 'blutions')).toEqual([]);
    expect(chercher(index, 'a')).toEqual([]);
  });
  it("réunit deux moitiés sans perdre ni inventer un signe, ni une espace", () => {
    expect(fusionner("tiré d'un cas similaire (exemple prise en", 'tiré d un cas similaire (exemple, prise en')).toEqual({ texte: "tiré d'un cas similaire (exemple, prise en", ajouts: ',' });
    expect(fusionner('mot du bas Ceux-ci', 'mot du bas. Ceux ci').texte).toBe('mot du bas. Ceux-ci');
    expect(fusionner("L'eau : ch. 13, 14", "L eau ch 13 14")).toEqual({ texte: "L'eau : ch. 13, 14", ajouts: '' });
    expect(fusionner('abc', 'abd').ajouts).toBe('d');
  });
  it('mène aux deux passages qui divergent, sans en choisir un', () => {
    const regle = { sur: 'un essai', seances: [1, 2] as [number, number], terme: /x/, indication: /un point|autre jour/ };
    expect(divergences(index, [regle])[0]?.passages.map((p) => p.n)).toEqual([1, 2]);
    expect(divergences(index, [{ ...regle, indication: /un point/ }])).toEqual([]);
  });
  it('sait dans quelle séance on se trouve', () => {
    expect(seanceA(index, { page: 1, haut: 0.9 })?.n).toBe(1);
    expect(seanceA(index, { page: 2, haut: 0.5 })?.n).toBe(2);
    expect(seanceA(index, { page: 3, haut: 0.5 })).toBeNull();
  });
  it('classe une séance dans plusieurs thèmes, sans attribuer son sujet à un cours reporté', () => {
    const themes = classer(index), de = (nom: string) => themes.find((t) => t.nom === nom)?.seances.map((s) => [s.n, s.principal]);
    expect(de('Purification (Tahara)')).toEqual([[1, true]]);
    expect(de('Adoration et intention')).toEqual([[1, true]]);
    expect(de('Fiqh')).toEqual([[2, false]]);
    expect(de('Organisation des cours')).toEqual([[2, true]]);
    expect(de('Hadith et Sunna')).toBeUndefined();
  });
});

describe('livre gardé sur l’appareil', () => {
  const octets = new TextEncoder().encode('livre inventé').buffer as ArrayBuffer;
  const livre = async () => ({ cle: 'essai', titre: 'Essai', nomFichier: 'essai.pdf', empreinte: await empreinte(octets), octets, ajouteLe: '2026-01-01T00:00:00.000Z', index });
  it("revient d'une copie à l'octet près, et part avec l'effacement", async () => {
    const a = new BaseLocale('livre-a'), b = new BaseLocale('livre-b');
    await a.ouvrages.put(await livre());
    const copie = await creerCopie(a, 'une phrase secrète');
    await reprendreCopie(b, copie, 'une phrase secrète');
    const recu = (await b.ouvrages.get('essai'))!;
    expect(await empreinte(recu.octets)).toBe((await livre()).empreinte);
    expect(recu.index).toEqual(index);
    await viderAppareil(b, true);
    expect(await b.ouvrages.count()).toBe(0);
  });
  it("laisse de côté un index ancien ou abîmé : il sera refait à partir du livre", async () => {
    for (const [nom, mauvais] of [['vieux', { ...index, version: 0 }], ['abime', { ...index, seances: 'x' }]] as const) {
      const a = new BaseLocale(`livre-a-${nom}`), b = new BaseLocale(`livre-b-${nom}`);
      await a.ouvrages.put({ ...(await livre()), index: mauvais as unknown as typeof index });
      await reprendreCopie(b, await creerCopie(a, 'phrase'), 'phrase');
      expect((await b.ouvrages.get('essai'))!.index).toBeUndefined();
    }
  });
  it('refuse toute la copie si un livre a changé', async () => {
    const a = new BaseLocale('livre-c'), b = new BaseLocale('livre-d');
    await a.ouvrages.put({ ...(await livre()), empreinte: '0'.repeat(64) });
    await expect(reprendreCopie(b, await creerCopie(a, 'phrase'), 'phrase')).rejects.toThrow("n'est pas identique");
    expect(await b.ouvrages.count()).toBe(0);
  });
});
