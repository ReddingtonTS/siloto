import { z } from 'zod';
import { divergences, plat, type IndexOuvrage, type Lieu, type RegleDivergence, type Seance } from './ouvrage.ts';
import { themesDes } from './themes-cours.ts';
import { RESULTATS, type ReponseRevision, type Resultat } from './types-fiches.ts';

/**
 * Questions de révision d'un ouvrage. Deux origines, et aucune autre : les définitions du livre, reprises mot pour mot, et un carnet importé à côté du livre.
 * Chaque question du carnet porte les extraits exacts qui la justifient. Un extrait absent de la page annoncée la fait refuser.
 */
export const ABSENTE = 'Cette information ne figure pas dans tes cours.';

const texte = z.string().trim().min(1), source = z.object({ seance: z.number().int().min(1), page: z.number().int().min(1), extrait: texte.max(2_000) });
const question = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,100}$/).refine((x) => !x.startsWith('def-')), genre: z.enum(['qcm', 'courte', 'ouverte', 'comparaison', 'reflexion', 'synthese']), niveau: z.number().int().min(1).max(3),
  notions: z.array(texte.max(200)).min(1).max(20), enonce: texte.max(2_000), attendu: texte.max(3_000), explication: texte.max(3_000), sources: z.array(source).min(1).max(20),
  choix: z.array(z.object({ texte: texte.max(500), juste: z.boolean(), pourquoi: texte.max(1_000) })).min(2).max(8).optional(),
  /** Formes acceptées d'une réponse courte. */
  accepte: z.array(texte.max(200)).min(1).max(20).optional(),
  /** Ce qu'une réponse rédigée doit contenir. */
  points: z.array(texte.max(500)).min(1).max(10).optional(),
  /** Séances qui ne disent pas la même chose. */
  divergence: texte.max(2_000).optional(),
  /** Part de la correction qui n'est pas écrite telle quelle dans le livre. */
  lecture: texte.max(1_000).optional(),
  /** Le livre ne répond pas. Les sources montrent où le sujet est seulement évoqué. */
  absente: z.boolean().optional(),
}).refine((q) => (q.genre === 'qcm' ? q.choix?.some((c) => c.juste) : q.genre === 'courte' ? q.accepte : q.points), 'réponse incomplète')
  .refine((q) => q.genre !== 'synthese' || new Set(q.sources.map((s) => s.seance)).size > 1, 'une synthèse relie plusieurs séances');
export const schemaCarnet = z.object({
  format: z.literal('siloto-questions'), version: z.literal(1), edition: z.number().int().min(1), empreinte: z.string().regex(/^[0-9a-f]{64}$/), questions: z.array(question).min(1).max(5_000),
  /** Divergences à rappeler quand une définition porte sur ces mots. */
  avis: z.array(z.object({ mots: z.array(texte).min(1), texte })).max(100).optional(),
}).refine((c) => new Set(c.questions.map((q) => q.id)).size === c.questions.length, 'question en double');
export type Carnet = z.infer<typeof schemaCarnet>;

export interface Source extends Lieu { seance: number; extrait: string }
export interface Question extends Omit<z.infer<typeof question>, 'genre' | 'sources'> { genre: ReponseRevision['genre']; sources: Source[]; themes: string[] }

const serre = (t: string) => t.replace(/\s+/g, ' ').trim();
const mots = (t: string) => plat(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Le texte d'une séance d'un seul tenant, avec l'endroit du PDF où commence chaque ligne. */
export function texteDeSeance(index: IndexOuvrage, s: Seance) {
  let t = '';
  const lignes: (Lieu & { de: number })[] = [];
  for (let p = s.page; p <= s.finPage; p++) for (const l of index.textes[p - 1] ?? []) {
    if ((p === s.page && l.haut < s.haut) || (p === s.finPage && l.haut >= s.finHaut)) continue;
    if (t && !/\p{L}-$/u.test(t)) t += ' ';
    lignes.push({ de: t.length, page: p, haut: l.haut });
    t += serre(l.t);
  }
  return { t, lignes };
}

/** Questions du carnet dont tous les extraits se retrouvent mot pour mot, à la page annoncée. Les autres sont nommées dans `refusees`. */
export function verifierCarnet(index: IndexOuvrage, carnet: Carnet): { questions: Question[]; refusees: string[] } {
  const seances = new Map(index.seances.map((s) => [s.n, texteDeSeance(index, s)])), refusees: string[] = [];
  const questions = carnet.questions.flatMap((q): Question[] => {
    const sources = q.sources.flatMap((s): Source[] => {
      const { t, lignes } = seances.get(s.seance) ?? { t: '', lignes: [] }, e = serre(s.extrait);
      for (let i = t.indexOf(e); i >= 0; i = t.indexOf(e, i + 1)) { const l = lignes.findLast((x) => x.de <= i)!; if (l.page === s.page) return [{ seance: s.seance, page: l.page, haut: l.haut, extrait: e }]; }
      return [];
    });
    if (sources.length !== q.sources.length) { refusees.push(q.id); return []; }
    return [{ ...q, sources, themes: themesDes([...q.notions, q.enonce]) }];
  });
  return { questions, refusees };
}

/** Une question par définition du livre. La réponse attendue est la définition elle-même. */
export function questionsDeDefinition(index: IndexOuvrage, regles: readonly RegleDivergence[] = [], avis: Carnet['avis'] = []): Question[] {
  const vus = new Map<string, number>(), signalees = divergences(index, regles);
  const toutes = index.seances.flatMap((s) => s.definitions.filter((d) => d.texte).map((d) => ({ ...d, n: s.n })));
  return index.seances.flatMap((s) => {
    const explications = phrases(index, s);
    return s.definitions.filter((d) => d.texte).map((d): Question => {
      const nom = mots(d.terme), base = `def-${s.n}-${nom.replaceAll(' ', '-') || 'terme'}`.slice(0, 100), n = (vus.get(base) ?? 0) + 1;
      vus.set(base, n);
      const coeur = mots(d.terme.replace(/\s*\(.*?\)/g, '')), ailleurs = toutes.filter((x) => x.n !== s.n && mots(x.terme.replace(/\s*\(.*?\)/g, '')) === coeur);
      const liees = coeur.length > 2 ? explications.filter((x) => ` ${mots(x)} `.includes(` ${coeur} `)).slice(0, 2) : [];
      const rappels = avis.filter((a) => a.mots.some((m) => ` ${nom} `.includes(` ${mots(m)} `))).map((a) => a.texte);
      const notes = rappels.length ? rappels : signalees.filter((x) => x.terme.test(plat(d.terme)) && x.seances.includes(s.n)).map((x) => `Les séances ${x.seances.join(' et ')} ne disent pas la même chose sur ${x.sur}. Siloto n'en choisit aucune.`);
      return {
        id: n > 1 ? `${base}-${n}` : base, genre: 'definition', niveau: 1, notions: [d.terme], enonce: `Que signifie « ${d.terme} » dans la séance ${s.n} ?`, attendu: d.texte,
        explication: liees.length ? `La séance ajoute : ${liees.join(' ')}` : ailleurs.length ? `La séance ${s.n} ne développe pas davantage ce terme dans ses explications. Il est aussi défini ailleurs : comparez les passages ci-dessous.` : 'Cette définition est celle du livre, mot pour mot. La séance ne la développe pas dans ses explications.',
        sources: [{ seance: s.n, page: d.page, haut: d.haut, extrait: d.texte }, ...ailleurs.map((x) => ({ seance: x.n, page: x.page, haut: x.haut, extrait: x.texte }))],
        themes: themesDes([d.terme]), ...(notes.length ? { divergence: notes.join(' ') } : {}),
      };
    });
  });
}
/** Phrases de la partie « Explications » d'une séance. */
function phrases(index: IndexOuvrage, s: Seance): string[] {
  const i = s.sections.findIndex((x) => x.nom === 'Explications'), de = s.sections[i];
  if (!de) return [];
  const fin = s.sections[i + 1] ?? { page: s.finPage, haut: s.finHaut }, { t, lignes } = texteDeSeance(index, s);
  const apres = (a: Lieu, b: Lieu) => a.page > b.page || (a.page === b.page && a.haut > b.haut + 0.0005), debut = lignes.find((l) => apres(l, de))?.de ?? t.length, bout = lignes.find((l) => !apres(fin, l))?.de ?? t.length;
  return t.slice(debut, bout).split(/(?<=\.)\s+(?=[\p{Lu}«])/u).map((x) => x.trim()).filter(Boolean);
}

/** Vrai quand la réponse courte contient une forme attendue. Faux ne veut pas dire « ratée » : la personne en décide. */
export function correspond(q: Pick<Question, 'accepte'>, reponse: string): boolean {
  const r = ` ${mots(reponse)} `;
  if (/ (pas|non|ni|aucune?|jamais|sauf) /.test(r)) return false;
  return (q.accepte ?? []).map(mots).some((a) => a && r.includes(` ${a} `) && r.trim().split(' ').length <= a.split(' ').length + 8);
}
/** Toutes les bonnes réponses et rien d'autre : réussie. Une partie seulement, ou une erreur en plus : partielle. */
export function noterChoix(q: Pick<Question, 'choix'>, coches: readonly number[]): Resultat {
  const l = q.choix ?? [], bons = coches.filter((i) => l[i]?.juste).length;
  return bons === l.filter((c) => c.juste).length && bons === coches.length ? 'reussie' : bons ? 'partielle' : 'aRevoir';
}

type Reponse = Pick<ReponseRevision, 'question' | 'resultat' | 'creeLe' | 'notions'>;
/** Dernier résultat de chaque question. Une question jamais posée, passée ou non évaluée n'y est pas. */
export function derniers<T extends Reponse>(reponses: readonly T[]): Map<string, T> {
  const r = new Map<string, T>();
  for (const x of [...reponses].sort((a, b) => a.creeLe.localeCompare(b.creeLe))) if (x.resultat) r.set(x.question, x);
  return r;
}
export interface Bilan { total: number; posees: number; reussie: number; partielle: number; aRevoir: number; jamais: number }
export function bilan(questions: readonly Question[], dernier: Map<string, Reponse>): Bilan {
  const b: Bilan = { total: questions.length, posees: 0, reussie: 0, partielle: 0, aRevoir: 0, jamais: 0 };
  for (const q of questions) { const r = dernier.get(q.id)?.resultat; if (r) { b.posees++; b[r]++; } else b.jamais++; }
  return b;
}
/** Notions dont au moins une question n'est pas réussie à sa dernière réponse. */
export function aRetravailler(questions: readonly Question[], dernier: Map<string, Reponse>): { nom: string; questions: Question[] }[] {
  const r = new Map<string, { nom: string; questions: Question[] }>();
  for (const q of questions) { const x = dernier.get(q.id)?.resultat; if (x && x !== 'reussie') for (const n of q.notions) { const k = mots(n), e = r.get(k) ?? { nom: n, questions: [] }; e.questions.push(q); r.set(k, e); } }
  return [...r.values()].sort((a, b) => b.questions.length - a.questions.length || a.nom.localeCompare(b.nom, 'fr'));
}
/** Questions dont la dernière évaluation est l'une de celles demandées. Une question jamais posée n'y est jamais. */
export function evaluees(questions: readonly Question[], dernier: Map<string, Reponse>, voulues: readonly Resultat[] = RESULTATS): Question[] {
  return questions.filter((q) => { const r = dernier.get(q.id)?.resultat; return !!r && voulues.includes(r); });
}
/** Deux origines : une définition reprise mot pour mot du livre, ou une question rédigée à partir des séances. */
export const estExtraite = (q: Pick<Question, 'genre'>) => q.genre === 'definition';

const melanger = <T,>(l: readonly T[], alea: () => number) => { const r = [...l]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [r[i], r[j]] = [r[j]!, r[i]!]; } return r; };
/** Tire `n` questions : d'abord les moins posées, en alternant les formats, puis de la plus facile à la plus difficile. */
export function tirer(questions: readonly Question[], reponses: readonly Reponse[], n: number, alea: () => number = Math.random): Question[] {
  const fois = new Map<string, number>();
  for (const r of reponses) fois.set(r.question, (fois.get(r.question) ?? 0) + 1);
  const parGenre = new Map<string, Question[]>();
  for (const q of melanger(questions, alea).sort((a, b) => (fois.get(a.id) ?? 0) - (fois.get(b.id) ?? 0))) parGenre.set(q.genre, [...(parGenre.get(q.genre) ?? []), q]);
  const piles = melanger([...parGenre.values()], alea), r: Question[] = [];
  while (r.length < Math.min(n, questions.length)) for (const p of piles) { const q = p.shift(); if (q && r.length < n) r.push(q); }
  return r.sort((a, b) => a.niveau - b.niveau);
}
/** Ordre des choix d'un QCM, différent d'une session à l'autre et stable dans la même. */
export function ordreDesChoix(q: Pick<Question, 'id' | 'choix'>, session: string): number[] {
  let g = 7;
  for (const c of q.id + session) g = Math.imul(g ^ c.codePointAt(0)!, 16_777_619) >>> 0;
  return melanger((q.choix ?? []).map((_, i) => i), () => (g = (Math.imul(g, 1_664_525) + 1_013_904_223) >>> 0) / 2 ** 32);
}

const VIDES = new Set("a ai au aux avec c ce ces cest cette comment combien d dans de des dit dites donc du elle elles en est et etre eux faire fait faut il ils j je l la le les leur lors m ma mais me mes moi mon ne nous on ou par pas peut plus pour pourquoi qu quand que quel quelle quelles quels qui quoi s sa sans se selon ses si son sont sur t ta te tes ton tu un une vos votre vous y signifie signification definition definir explique expliquer cours seance".split(' '));
export interface Passage extends Lieu { seance: number; extrait: string }
/** Passages des séances où tous les mots importants de la question sont proches. Rien n'est rédigé : seul le texte du livre est rendu. `absents` : mots écrits nulle part dans les séances. */
export function interroger(index: IndexOuvrage, demande: string): { passages: Passage[]; absents: string[]; presents: string[] } {
  const tous = mots(demande).split(' ').filter(Boolean), utiles = tous.filter((m) => !VIDES.has(m) && m.length > 1), voulus = [...new Set(utiles.length ? utiles : tous.filter((m) => m.length > 3))];
  const racine = (m: string) => (m.length > 4 ? m.replace(/(es|s|x|e)$/, '') : m), cherches = voulus.map(racine), trouves = new Set<string>();
  const r: Passage[] = [];
  for (const s of index.seances) {
    const { t, lignes } = texteDeSeance(index, s), entier = ` ${mots(t)}`;
    for (const m of cherches) if (entier.includes(` ${m}`)) trouves.add(m);
    for (let i = 0; cherches.length && i < lignes.length; i++) {
      const extrait = t.slice(lignes[i]!.de, lignes[i + 3]?.de ?? t.length).trim(), k = ` ${mots(extrait)}`;
      if (cherches.every((m) => k.includes(` ${m}`))) { r.push({ seance: s.n, page: lignes[i]!.page, haut: lignes[i]!.haut, extrait }); i += 2; }
    }
  }
  return { passages: r, absents: voulus.filter((m) => !trouves.has(racine(m))), presents: voulus.filter((m) => trouves.has(racine(m))) };
}
