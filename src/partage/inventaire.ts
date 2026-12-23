import { z } from 'zod';
import { plat, type IndexOuvrage, type Lieu } from './ouvrage.ts';

/**
 * Inventaire d'un ouvrage : son contenu classé par matière, thème, sous-thème et notion. Il est personnel et s'importe à côté du livre.
 * Chaque élément porte le passage exact d'où il vient. Un passage absent de la page annoncée fait refuser tout l'inventaire.
 */
export const TYPES_ELEMENT = ['Définition', 'Définition hors tableau', 'Règle', 'Condition ou pilier', 'Obligation', 'Recommandation', 'Interdiction', 'Exception', "Avis d'école", 'Méthode', 'Explication', 'Notion ou fait', 'Exemple', 'Analogie', 'Référence ou citation', 'Question', 'Travail ou suite annoncée', 'Organisation et suivi'] as const;
export type TypeElement = (typeof TYPES_ELEMENT)[number];

const texte = z.string().trim().min(1), court = texte.max(300), long = texte.max(3_000), page = z.number().int().min(1), seance = z.number().int().min(1);
const id = z.string().regex(/^[a-z0-9-]{1,60}$/), passage = z.object({ page, texte: long }), situe = passage.extend({ seance });
export const schemaInventaire = z.object({
  format: z.literal('siloto-inventaire'), version: z.literal(1), edition: z.number().int().min(1), empreinte: z.string().regex(/^[0-9a-f]{64}$/),
  matieres: z.array(z.object({ nom: court, themes: z.array(z.object({ nom: court, sous: z.array(z.object({ nom: court, notions: z.array(z.object({ cle: id, nom: court })).min(1).max(100) })).min(1).max(50) })).min(1).max(50) })).min(1).max(50),
  /** `enonce` : description écrite pour classer. `definition` : texte exact du livre. La première notion est la principale. */
  elements: z.array(z.object({ id, seance, type: z.enum(TYPES_ELEMENT), notions: z.array(id).min(1).max(20), enonce: long, definition: long.optional(), passages: z.array(passage).min(1).max(30) })).min(1).max(20_000),
  /** `formes` : orthographes trouvées dans le livre. `sens` : ce qu'en dit le passage quand le livre ne le définit pas. */
  vocabulaire: z.array(z.object({ nom: court, formes: z.array(court).max(40), sens: long.optional(), definitions: z.array(id).max(50), presences: z.array(z.object({ seance, pages: z.array(page).min(1) })).max(200) })).max(5_000),
  divergences: z.array(z.object({ id, sujet: court, nature: court, notion: id, ecart: long, question: long, passages: z.array(situe.extend({ libelle: court })).min(1).max(20) })).max(500),
  aVerifier: z.array(z.object({ id, sujet: court, raison: long, passages: z.array(situe).min(1).max(20) })).max(500),
  absents: z.array(z.object({ ou: court, sujet: long, constat: long })).max(200),
  voisins: z.array(z.object({ un: court, autre: court, difference: long })).max(200),
  orthographes: z.string().max(3_000).optional(),
}).superRefine((x, c) => {
  const notions = x.matieres.flatMap((m) => m.themes.flatMap((t) => t.sous.flatMap((s) => s.notions.map((n) => n.cle)))), connues = new Set(notions), elements = new Set(x.elements.map((e) => e.id)), points = [...x.divergences, ...x.aVerifier].map((d) => d.id);
  const non = (message: string) => c.addIssue({ code: 'custom', message });
  if (connues.size !== notions.length || elements.size !== x.elements.length || new Set(points).size !== points.length) non('identifiant en double');
  if (x.elements.some((e) => e.notions.some((n) => !connues.has(n))) || x.divergences.some((d) => !connues.has(d.notion))) non('notion inconnue');
  if (x.vocabulaire.some((v) => v.definitions.some((d) => !elements.has(d)))) non('définition inconnue');
});
export type Inventaire = z.infer<typeof schemaInventaire>;

export interface Endroit extends Lieu { seance: number; texte: string; /** Terme que ce texte définit, quand le passage est une ligne du tableau des définitions. */ terme?: string; /** Place dans la séance, en lettres. */ de: number; a: number }
export interface Element extends Omit<Inventaire['elements'][number], 'passages'> { passages: Endroit[] }
export interface Notion { cle: string; nom: string; matiere: number; theme: number; sous: number; elements: Element[]; /** Notions citées par les mêmes éléments, les plus liées d'abord. */ liees: string[] }
export interface Divergence extends Omit<Inventaire['divergences'][number], 'passages'> { passages: (Endroit & { libelle: string })[] }
export interface PointAVerifier extends Omit<Inventaire['aVerifier'][number], 'passages'> { passages: Endroit[] }
export interface InventairePret {
  source: Inventaire; elements: Element[]; parId: Map<string, Element>; notions: Map<string, Notion>; divergences: Divergence[]; aVerifier: PointAVerifier[];
  /** Retrouve un extrait dans sa séance, à la page annoncée. */
  situer: (seance: number, page: number, texte: string) => Endroit | null;
}

const sansEspaces = (t: string) => t.replace(/\s+/g, '');
const lettres = (t: string) => plat(t).replace(/[^\p{L}\p{N}]+/gu, '');

/** Le texte de chaque séance, réduit à ses lettres et ses chiffres, avec l'endroit où commence chaque ligne. */
function situeur(index: IndexOuvrage): InventairePret['situer'] {
  const seances = new Map(index.seances.map((s) => {
    let net = '';
    const lignes: (Lieu & { de: number })[] = [];
    for (let p = s.page; p <= s.finPage; p++) for (const l of index.textes[p - 1] ?? []) {
      if ((p === s.page && l.haut < s.haut) || (p === s.finPage && l.haut >= s.finHaut)) continue;
      lignes.push({ page: p, haut: l.haut, de: net.length });
      net += lettres(l.t);
    }
    return [s.n, { net, lignes }];
  }));
  return (seance, page, texte) => {
    const s = seances.get(seance), q = lettres(texte);
    if (!s || !q) return null;
    // Une ligne coupée par l'impression n'est gardée que d'un côté : le passage peut alors commencer sur la page voisine.
    let voisin: Endroit | null = null;
    for (let i = s.net.indexOf(q); i >= 0; i = s.net.indexOf(q, i + 1)) {
      const l = s.lignes.findLast((x) => x.de <= i)!, r = { seance, texte, page: l.page, haut: l.haut, de: i, a: i + q.length };
      if (l.page === page) return r;
      if (Math.abs(l.page - page) === 1) voisin ??= r;
    }
    return voisin;
  };
}

/** Retrouve chaque passage dans le livre. `refuses` nomme ceux qui n'y sont pas : l'inventaire ne doit alors pas servir. */
export function preparer(index: IndexOuvrage, source: Inventaire): { inventaire: InventairePret; refuses: string[] } {
  const situer = situeur(index), refuses: string[] = [];
  const placer = <T extends { page: number; texte: string }>(de: string, seance: number, p: T): (T & Endroit)[] => { const e = situer(seance, p.page, p.texte); if (!e) refuses.push(de); const d = lignes.get(`${seance} ${lettres(p.texte)}`); return e ? [{ ...p, ...e, ...d }] : []; };
  const tableau = index.seances.flatMap((s) => s.definitions.map((d) => ({ n: s.n, terme: d.terme, texte: d.texte }))), definitions = new Set(tableau.map((d) => `${d.n} ${sansEspaces(d.texte)}`));
  // Le terme et son explication sont dans deux colonnes : ils ne forment pas une phrase.
  const lignes = new Map(tableau.map((d) => [`${d.n} ${lettres(d.terme + d.texte)}`, { terme: d.terme, texte: d.texte }]));
  const elements = source.elements.map((e): Element => {
    if (e.definition && !definitions.has(`${e.seance} ${sansEspaces(e.definition)}`)) refuses.push(e.id);
    return { ...e, passages: e.passages.flatMap((p) => placer(e.id, e.seance, p)) };
  });
  const notions = new Map<string, Notion>();
  source.matieres.forEach((m, matiere) => m.themes.forEach((t, theme) => t.sous.forEach((s, sous) => s.notions.forEach((n) => notions.set(n.cle, { ...n, matiere, theme, sous, elements: [], liees: [] })))));
  const liens = new Map<string, Map<string, number>>();
  for (const e of elements) for (const n of new Set(e.notions)) {
    notions.get(n)!.elements.push(e);
    const l = liens.get(n) ?? new Map<string, number>();
    for (const x of e.notions) if (x !== n) l.set(x, (l.get(x) ?? 0) + 1);
    liens.set(n, l);
  }
  for (const n of notions.values()) {
    n.elements.sort((a, b) => Number(b.notions[0] === n.cle) - Number(a.notions[0] === n.cle) || a.seance - b.seance);
    n.liees = [...liens.get(n.cle) ?? []].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }
  const divergences = source.divergences.map((d): Divergence => ({ ...d, passages: d.passages.flatMap((p) => placer(d.id, p.seance, p)) }));
  const aVerifier = source.aVerifier.map((d): PointAVerifier => ({ ...d, passages: d.passages.flatMap((p) => placer(d.id, p.seance, p)) }));
  return { inventaire: { source, elements, parId: new Map(elements.map((e) => [e.id, e])), notions, divergences, aVerifier, situer }, refuses: [...new Set(refuses)] };
}

/** Questions dont un extrait recouvre un passage de la notion. */
export function questionsParNotion<Q extends { sources: { seance: number; page: number; extrait: string }[] }>(inv: InventairePret, questions: readonly Q[]): Map<string, Q[]> {
  const parSeance = new Map<number, { e: Element; de: number; a: number }[]>(), r = new Map<string, Q[]>();
  for (const e of inv.elements) for (const p of e.passages) { const l = parSeance.get(e.seance) ?? []; l.push({ e, de: p.de, a: p.a }); parSeance.set(e.seance, l); }
  for (const q of questions) {
    const vues = new Set<string>();
    for (const s of q.sources) {
      const p = inv.situer(s.seance, s.page, s.extrait);
      if (p) for (const x of parSeance.get(s.seance) ?? []) if (x.de < p.a && p.de < x.a) x.e.notions.forEach((n) => vues.add(n));
    }
    for (const n of vues) r.set(n, [...(r.get(n) ?? []), q]);
  }
  return r;
}

const net = (t: string) => ` ${plat(t).replaceAll("'", '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/** Notions, mots du vocabulaire et éléments où un mot commence par la demande. Une orthographe voisine du livre mène au même mot. */
export function chercherInventaire(inv: InventairePret, demande: string): { notions: Notion[]; vocabulaire: Inventaire['vocabulaire']; elements: Element[] } {
  const q = net(demande).trimEnd();
  if (q.trim().length < 2) return { notions: [], vocabulaire: [], elements: [] };
  const dit = (t: string) => net(t).includes(q), vocabulaire = inv.source.vocabulaire.filter((v) => [v.nom, ...v.formes].some(dit));
  const parMot = new Set(vocabulaire.flatMap((v) => v.definitions.map((d) => inv.parId.get(d)!.notions[0]!)));
  const notions = [...inv.notions.values()], directes = notions.filter((n) => dit(n.nom));
  return { notions: [...directes, ...notions.filter((n) => parMot.has(n.cle) && !directes.includes(n))], vocabulaire, elements: inv.elements.filter((e) => dit(e.enonce)) };
}
