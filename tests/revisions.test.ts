import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { indexer, type Fragment, type PageLue } from '../src/partage/ouvrage.ts';
import { aRetravailler, bilan, correspond, derniers, estExtraite, evaluees, interroger, noterChoix, ordreDesChoix, questionsDeDefinition, schemaCarnet, tirer, verifierCarnet, type Carnet } from '../src/partage/revisions.ts';
import { verifierFiche, type ReponseRevision } from '../src/partage/types-fiches.ts';
import { BaseLocale } from '../src/web/base-locale.ts';
import { creerCopie, empreinte, reprendreCopie } from '../src/web/sans-compte/sauvegarde.ts';

// Livre et questions inventés. `y` part du bas de la page.
const f = (texte: string, y: number, corps = 10.6, x = 61): Fragment => ({ texte, x, y, corps, largeur: texte.length * 5, fin: true });
const page = (...fragments: Fragment[]): PageLue => ({ largeur: 595, hauteur: 842, fragments });
const index = indexer([
  page(f('Chapitre 1. Séance 1 — Le wudu', 700, 16.2), f('Récapitulatif', 660, 11.9), f('Le wudu commence par une', 640), f('intention inventée.', 624), f('Définitions', 580, 11.9), f('Wudu', 560, 9.9, 66), f('Petites ablutions.', 560, 9.9, 150), f('Explications', 520, 11.9), f('Le wudu sert ici', 500), f("d'exemple.", 484), f('Autre phrase.', 468), f('À retenir', 440, 11.9), f('Fin inventée.', 420)),
  page(f('Chapitre 2. Séance 2 — Le jeûne', 700, 16.2), f('Récapitulatif', 660, 11.9), f('Le mois compte trente jours.', 640), f('Définitions', 580, 11.9), f('Wudu', 560, 9.9, 66), f('Autre définition inventée.', 560, 9.9, 150)),
]);
const EMPREINTE = 'a'.repeat(64);
const base = { niveau: 1, notions: ['Wudu'], enonce: 'Question ?', attendu: 'Réponse.', explication: 'Explication.' };
const carnet = (questions: unknown[]) => ({ format: 'siloto-questions', version: 1, edition: 1, empreinte: EMPREINTE, questions });
const bon = carnet([
  { ...base, id: 'a', genre: 'courte', accepte: ['trente', '30'], sources: [{ seance: 2, page: 2, extrait: 'Le mois compte trente jours.' }] },
  { ...base, id: 'b', genre: 'synthese', niveau: 3, notions: ['Mois'], points: ['Un point'], sources: [{ seance: 1, page: 1, extrait: 'commence par une intention inventée.' }, { seance: 2, page: 2, extrait: 'trente jours' }] },
  { ...base, id: 'c', genre: 'qcm', niveau: 2, choix: [{ texte: 'x', juste: true, pourquoi: 'p' }, { texte: 'y', juste: true, pourquoi: 'p' }, { texte: 'z', juste: false, pourquoi: 'p' }], sources: [{ seance: 1, page: 1, extrait: 'Petites ablutions.' }] },
]) as Carnet;
const rep = (question: string, resultat: ReponseRevision['resultat'], creeLe: string, notions = ['Wudu']) => ({ question, resultat, creeLe, notions });

describe('questions de révision', () => {
  it('retrouve chaque extrait à sa page, même à cheval sur deux lignes, et écarte le reste', () => {
    const c = schemaCarnet.parse(bon), r = verifierCarnet(index, c);
    expect(r.refusees).toEqual([]);
    expect(r.questions[1]!.sources.map((s) => [s.seance, s.page])).toEqual([[1, 1], [2, 2]]);
    expect(r.questions[1]!.sources[0]!.haut).toBeCloseTo(1 - 640 / 842, 2);
    const source = (x: object) => verifierCarnet(index, { ...c, questions: [{ ...c.questions[0]!, sources: [{ seance: 2, page: 2, extrait: 'Le mois compte trente jours.', ...x }] }] }).refusees;
    expect(source({})).toEqual([]);
    for (const x of [{ extrait: 'Le mois compte trente et un jours.' }, { page: 1 }, { seance: 1 }, { seance: 9 }]) expect(source(x), JSON.stringify(x)).toEqual(['a']);
  });
  it('refuse une question sans source, sans correction possible, en double, ou une synthèse sur une seule séance', () => {
    const [a, b, c] = bon.questions as unknown as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
    for (const q of [[{ ...a, sources: [] }], [{ ...a, accepte: undefined }], [{ ...b, points: undefined }], [{ ...b, sources: [(b.sources as unknown[])[0]] }], [{ ...c, choix: [{ texte: 'x', juste: false, pourquoi: 'p' }, { texte: 'y', juste: false, pourquoi: 'p' }] }], [a, a], [{ ...a, id: 'def-1-wudu' }]]) expect(schemaCarnet.safeParse(carnet(q)).success).toBe(false);
  });
  it('fait une question de chaque définition, mot pour mot, avec les autres séances qui définissent le terme', () => {
    const q = questionsDeDefinition(index, [], [{ mots: ['wudu'], texte: 'Avis inventé.' }]);
    expect(q.map((x) => [x.id, x.attendu, x.sources.map((s) => s.seance)])).toEqual([['def-1-wudu', 'Petites ablutions.', [1, 2]], ['def-2-wudu', 'Autre définition inventée.', [2, 1]]]);
    expect(q[0]!.explication).toBe("La séance ajoute : Le wudu sert ici d'exemple.");
    expect(q[0]!.themes).toContain('Wudu (ablutions)');
    expect(q[0]!.divergence).toBe('Avis inventé.');
  });
  it('ne note une réponse courte que si elle contient les mots attendus', () => {
    const q = { accepte: ['trente', '2,5 %'] };
    for (const [t, x] of [['Trente', true], ['trente jours', true], ['2.5', true], ['12,5', false], ['quarante', false], ['pas trente', false], ['', false]] as const) expect(correspond(q, t), t).toBe(x);
  });
  it('note un choix multiple : tout, une partie, rien', () => {
    const q = verifierCarnet(index, bon).questions[2]!;
    expect([[0, 1], [0], [0, 1, 2], [2], []].map((c) => noterChoix(q, c))).toEqual(['reussie', 'partielle', 'partielle', 'aRevoir', 'aRevoir']);
    expect(ordreDesChoix(q, 's1')).toEqual(ordreDesChoix(q, 's1'));
    expect([...ordreDesChoix(q, 's1')].sort()).toEqual([0, 1, 2]);
  });
  it('compte seulement les questions évaluées, d’après la dernière réponse', () => {
    const { questions } = verifierCarnet(index, bon), l = [rep('a', 'reussie', '2026-01-02'), rep('a', 'aRevoir', '2026-01-01'), rep('b', null, '2026-01-03', ['Mois'])];
    expect(bilan(questions, derniers(l))).toEqual({ total: 3, posees: 1, reussie: 1, partielle: 0, aRevoir: 0, jamais: 2 });
    expect(aRetravailler(questions, derniers(l))).toEqual([]);
    expect(aRetravailler(questions, derniers([...l, rep('c', 'partielle', '2026-01-04')])).map((n) => [n.nom, n.questions.length])).toEqual([['Wudu', 1]]);
    // Une question jamais posée ne se mêle jamais à une reprise, même sur une notion déjà vue.
    const vus = derniers([...l, rep('c', 'partielle', '2026-01-04')]), ids = (r?: ('reussie' | 'partielle' | 'aRevoir')[]) => evaluees(questions, vus, r).map((q) => q.id);
    expect([ids(), ids(['aRevoir']), ids(['partielle']), ids(['aRevoir', 'partielle']), ids([])]).toEqual([['a', 'c'], [], ['c'], ['c'], []]);
    // Changer l'évaluation d'une réponse change le bilan, pas le nombre de réponses.
    const avant = [rep('a', 'aRevoir', '2026-01-01'), rep('b', null, '2026-01-02')], apres = avant.map((x) => (x.question === 'a' ? { ...x, resultat: 'reussie' as const } : x));
    expect([avant, apres].map((x) => { const b = bilan(questions, derniers(x)); return [b.posees, b.reussie, b.aRevoir, b.jamais]; })).toEqual([[1, 0, 1, 2], [1, 1, 0, 2]]);
    expect(questions.some(estExtraite)).toBe(false);
    expect(questionsDeDefinition(index).every(estExtraite)).toBe(true);
  });
  it("tire d'abord les questions les moins posées, sans doublon, de la plus facile à la plus difficile", () => {
    const { questions } = verifierCarnet(index, bon);
    expect(tirer(questions, [], 50).map((q) => q.id)).toEqual(['a', 'c', 'b']);
    const memes = questions.map((q) => ({ ...q, genre: 'ouverte' as const }));
    for (let i = 0; i < 20; i++) expect(tirer(memes, [rep('a', 'reussie', '2026-01-01')], 2).map((q) => q.id)).toEqual(['c', 'b']);
  });
  it('répond avec les passages du livre, et dit ce qui n’y figure pas', () => {
    expect(interroger(index, 'Combien de jours compte le mois ?').passages[0]).toMatchObject({ seance: 2, page: 2 });
    expect(interroger(index, 'Que signifie astronomie ?')).toEqual({ passages: [], absents: ['astronomie'], presents: [] });
    expect(interroger(index, 'mois et intention')).toMatchObject({ passages: [], absents: [], presents: ['mois', 'intention'] });
  });
});

describe('historique et copies', () => {
  it('accepte une réponse complète et refuse une réponse sans question', () => {
    const x = { sessionId: crypto.randomUUID(), ouvrage: 'essai', question: 'a', enonce: 'Q ?', genre: 'courte', niveau: 1, notions: ['Wudu'], seances: [1], reponse: null, choix: null, resultat: null, creeLe: '2026-01-01T00:00:00.000Z' };
    expect(verifierFiche('reponseRevision', x).ok).toBe(true);
    expect(verifierFiche('reponseRevision', { ...x, question: '' }).ok).toBe(false);
    expect(verifierFiche('reponseRevision', { ...x, resultat: 'zero' }).ok).toBe(false);
  });
  it('reprend le carnet avec le livre, ou l’ajoute à un livre déjà présent, sans jamais reculer d’édition', async () => {
    const octets = new TextEncoder().encode('livre inventé').buffer, e = await empreinte(octets), livre = { cle: 'essai', titre: 't', nomFichier: 'e.pdf', empreinte: e, octets, ajouteLe: '2026-01-01T00:00:00.000Z' };
    const edition = (n: number) => ({ ...bon, empreinte: e, edition: n, ajouteLe: '2026-01-02T00:00:00.000Z' }), bases = ['r1', 'r2', 'r3', 'r4'].map((n) => new BaseLocale(n)) as [BaseLocale, BaseLocale, BaseLocale, BaseLocale];
    await bases[0].ouvrages.put({ ...livre, carnet: edition(2) });
    await bases[2].ouvrages.put(livre);
    await bases[3].ouvrages.put({ ...livre, carnet: edition(3) });
    const copie = await creerCopie(bases[0], 'phrase inventée');
    expect(copie).not.toContain('Question ?');
    for (const b of bases.slice(1)) await reprendreCopie(b, copie, 'phrase inventée');
    expect(await Promise.all(bases.map(async (b) => (await b.ouvrages.get('essai'))?.carnet?.edition))).toEqual([2, 2, 2, 3]);
    expect((await bases[1].ouvrages.get('essai'))?.carnet?.questions).toEqual(bon.questions);
  });
});
