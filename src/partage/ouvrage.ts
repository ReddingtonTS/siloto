/**
 * Index d'un ouvrage, construit à partir du texte de ses pages. Il ne contient que ce qui est écrit dans le PDF, avec la page et la hauteur
 * d'où cela vient. Le PDF n'est jamais modifié ni remplacé : il fait foi.
 */

import { pluriel } from './bilans.ts';

/** Morceau de texte tel que le PDF le pose. `y` part du bas de la page. `corps` : taille du caractère. */
export interface Fragment { texte: string; x: number; y: number; corps: number; largeur: number; fin: boolean }
export interface PageLue { largeur: number; hauteur: number; fragments: Fragment[] }
/** Endroit du PDF. `haut` va de 0, en haut de la page, à 1. */
export interface Lieu { page: number; haut: number }

export interface Definition extends Lieu { terme: string; texte: string }
export interface Section extends Lieu { nom: string }
export interface Seance extends Lieu {
  n: number; titre: string; date: string | null; resume: string; finPage: number; finHaut: number;
  sections: Section[]; sousChapitres: Section[]; definitions: Definition[];
}
/** Entrée de l'index imprimé à la fin de l'ouvrage. Un lieu absent : le mot n'a pas été retrouvé tel quel dans cette séance. */
export interface Notion { nom: string; seances: { n: number; lieu: Lieu | null }[] }
export interface Annexe extends Lieu { nom: string }
export interface IndexOuvrage {
  version: number;
  /** Largeur et hauteur de chaque page. */
  formats: [number, number][];
  seances: Seance[]; annexes: Annexe[]; glossaire: Definition[]; notions: Notion[]; signalements: string[];
  /** Texte de chaque page, pour la recherche. */
  textes: LigneTexte[][];
}
export interface LigneTexte { t: string; haut: number }

/** À augmenter quand l'extraction change : l'index gardé sur l'appareil est alors refait à partir du PDF. */
export const VERSION_INDEX = 3;

export const plat = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[ʼ’‘`´]/g, "'").toLowerCase();
const serre = (t: string) => t.replace(/\s+/g, ' ').trim();
/** Lettres et chiffres seulement : une notion se reconnaît malgré une apostrophe, un tiret ou un accent différent. */
const lettres = (t: string) => plat(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

interface Ligne { page: number; haut: number; x: number; y: number; corps: number; t: string; cellule: boolean; ecart: number }
const TETE = 0.032, PIED = 0.032;
const SECTIONS = ['Récapitulatif', 'Définitions', 'Explications', 'Méthodes', 'Exemples', 'Formules', 'Exercices', 'À retenir'];
const proche = (a: number, b: number) => Math.abs(a - b) < 0.6;
const TITRE = 16.2, SECTION = 11.9, TABLEAU = 9.9, RESUME = 10.9, PARTIE = 27, TEXTE = 10.6;
const NUMERO = /^(?:\d+[.)]\s|[IVX]+\.\s|(?:Thème|Sujet) \d+\s[–—:-]\s)/;
/** Rubriques de compte rendu, présentes dans presque chaque séance : elles n'annoncent aucun contenu. */
const COURANTS = /^(objectifs?$|objectifs? de la|objet$|objet de|note$|remarque$|points clés|principales conclusions|conclusions? principale|idées principales|prochaines étapes|sujets abordés)/i;
/** Deux lignes qui se suivent. Un mot composé coupé après son trait d'union se recolle. */
const joindre = (a: string, b: string) => serre(/\p{L}-$/u.test(a) && /^\p{L}/u.test(b) ? a + b : `${a} ${b}`);

/** Les lignes d'une page, dans l'ordre du document. L'en-tête et le pied ajoutés à l'impression sont écartés de l'index, pas du PDF. */
function lignesDe({ hauteur, fragments }: PageLue, page: number): Ligne[] {
  const r: Ligne[] = [];
  let ouverte: Ligne | null = null, droite = 0;
  for (const f of fragments) {
    const haut = 1 - f.y / hauteur;
    if (!f.texte.trim()) { if (ouverte && f.texte && f.x >= droite - 1) ouverte.t += ' '; if (f.fin) ouverte = null; continue; }
    if (horsCorps(f, hauteur)) { ouverte = null; continue; }
    // Dans un tableau, la définition commence une nouvelle ligne à côté de son terme.
    const cellule = proche(f.corps, TABLEAU) && f.x > 75;
    if (ouverte && Math.abs(ouverte.y - f.y) < 2 && ouverte.cellule === (ouverte.cellule || (proche(f.corps, TABLEAU) && f.x - droite > 6 && f.x > 75))) ouverte.t += f.texte;
    else r.push(ouverte = { page, haut, x: f.x, y: f.y, corps: f.corps, t: f.texte, cellule, ecart: 0 });
    droite = f.x + f.largeur;
    if (f.fin) ouverte = null;
  }
  for (const l of r) l.t = serre(l.t);
  return r.filter((l) => l.t);
}

/** Part de la hauteur de page qui sépare les deux moitiés d'une même ligne coupée par l'impression. */
const COUPE = [0.9327, 0.9338] as const;

/**
 * Réunit les deux moitiés d'une ligne. Chacune a perdu les signes qui tombaient de l'autre côté de la coupe (« l'eau, » et « l eau »),
 * mais les garde dans le même ordre : la plus courte suite qui contient les deux est la ligne entière. `ajouts` : ce que la moitié la plus complète n'avait pas.
 */
export function fusionner(complete: string, autre: string): { texte: string; ajouts: string } {
  const lire = (t: string) => { const c: string[] = [], espace: boolean[] = []; let e = false; for (const x of t.trim()) if (/\s/.test(x)) e = true; else { c.push(x); espace.push(e); e = false; } return { c, espace }; };
  const a = lire(complete), b = lire(autre), n = a.c.length, m = b.c.length;
  const commun = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) commun[i]![j] = a.c[i] === b.c[j] ? 1 + commun[i + 1]![j + 1]! : Math.max(commun[i + 1]![j]!, commun[i]![j + 1]!);
  const suite: { x: string; i: number; j: number }[] = [];
  for (let i = 0, j = 0; i < n || j < m;) {
    if (i < n && j < m && a.c[i] === b.c[j] && commun[i]![j] === 1 + commun[i + 1]![j + 1]!) suite.push({ x: a.c[i]!, i: i++, j: j++ });
    else if (j < m && (i === n || commun[i]![j + 1]! >= commun[i + 1]![j]!)) suite.push({ x: b.c[j]!, i: -1, j: j++ });
    else suite.push({ x: a.c[i]!, i: i++, j: -1 });
  }
  let texte = '';
  suite.forEach((s, k) => {
    const p = suite[k - 1];
    // Une espace n'est sûre que dans une moitié où les deux signes se suivent : ailleurs, elle peut n'être qu'un signe perdu.
    const espace = !p ? false : p.i >= 0 && s.i === p.i + 1 ? a.espace[s.i]! : p.j >= 0 && s.j === p.j + 1 ? b.espace[s.j]! : false;
    texte += (espace ? ' ' : '') + s.x;
  });
  return { texte, ajouts: suite.filter((s) => s.i < 0).map((s) => s.x).join('') };
}

const horsCorps = (f: Fragment, hauteur: number) => { const haut = 1 - f.y / hauteur; return f.corps < 8.3 && (haut < TETE || haut > 1 - PIED); };
/** L'impression coupe parfois une ligne en deux : elle est alors écrite en bas d'une page et en haut de la suivante. Rend une copie des pages où chacune est entière, une seule fois, du côté le plus lisible. */
function reconstituer(pages: PageLue[]): { pages: PageLue[]; coupees: number; incertaines: number[] } {
  const r = pages.map((p) => ({ ...p })), incertaines: number[] = [];
  let coupees = 0;
  for (let i = 1; i < r.length; i++) {
    const a = r[i - 1]!, b = r[i]!, corps = (p: PageLue) => p.fragments.filter((f) => f.texte.trim() && !horsCorps(f, p.hauteur)), ca = corps(a), cb = corps(b);
    if (!ca.length || !cb.length) continue;
    const bas = Math.min(...ca.map((f) => f.y)), haut = Math.max(...cb.map((f) => f.y)), part = (haut - bas) / b.hauteur;
    if (part < COUPE[0] || part > COUPE[1]) continue;
    coupees++;
    const enBas = ca.filter((f) => f.y - bas < 1), enHaut = cb.filter((f) => haut - f.y < 1), compte = (l: Fragment[]) => l.reduce((n, f) => n + f.texte.replace(/\s/g, '').length, 0);
    const gardeHaut = compte(enHaut) >= compte(enBas), garde = gardeHaut ? enHaut : enBas, autre = [...(gardeHaut ? enBas : enHaut)].sort((x, y) => x.x - y.x);
    // Chaque morceau va avec la colonne sous laquelle il tombe : terme ou définition, colonne de gauche ou de droite.
    const parts = new Map<Fragment, string[]>(garde.map((f) => [f, []]));
    for (const f of autre) parts.get([...garde].sort((x, y) => x.x - y.x).findLast((g) => g.x <= f.x + 1) ?? garde[0]!)!.push(f.texte);
    const nouveaux = new Map(garde.map((g) => { const { texte, ajouts } = fusionner(g.texte, parts.get(g)!.join(' ')); if (/[\p{L}\p{N}]/u.test(ajouts)) incertaines.push(i, i + 1); return [g, { ...g, texte }]; }));
    const ote = new Set(autre), [cote, reste] = gardeHaut ? [b, a] : [a, b];
    cote.fragments = cote.fragments.map((f) => nouveaux.get(f) ?? f);
    reste.fragments = reste.fragments.filter((f) => !ote.has(f));
  }
  return { pages: r, coupees, incertaines: [...new Set(incertaines)] };
}

const FIN_ENTREE = /^(.*?)\s*:\s*ch\.?\s*(\d+(?:\s*,\s*\d+)*)$/;
/** Entrées de l'index imprimé, « nom : ch. 3, 4 ». Une entrée peut tenir sur plusieurs lignes. */
function lireIndex(lignes: string[], signaler: (t: string) => void) {
  const r: { nom: string; chapitres: number[] }[] = [];
  let t = '';
  for (const l of lignes) {
    t = t ? joindre(t, l) : l;
    const m = FIN_ENTREE.exec(t);
    if (m) { r.push({ nom: m[1]!, chapitres: m[2]!.split(',').map(Number) }); t = ''; }
  }
  if (t) signaler(`Index imprimé : « ${t} » n'a pas pu être rattaché à un chapitre.`);
  return r;
}

/** Premier endroit de la séance où l'expression est écrite, au besoin à cheval sur deux lignes. */
function trouver(nom: string, s: Seance, textes: LigneTexte[][]): Lieu | null {
  const essais = [nom, nom.replace(/\s*\(.*?\)/g, ''), /\((.+)\)/.exec(nom)?.[1] ?? ''].map(lettres).filter((x) => x.length > 2);
  const lignes: (Lieu & { t: string })[] = [];
  for (let p = s.page; p <= s.finPage; p++) for (const l of textes[p - 1]!) if ((p > s.page || l.haut >= s.haut) && (p < s.finPage || l.haut < s.finHaut)) lignes.push({ page: p, haut: l.haut, t: ` ${lettres(l.t)} ` });
  for (const e of essais) for (let i = 0; i < lignes.length; i++) {
    const seule = lignes[i]!.t.includes(` ${e} `);
    if (seule || (lignes[i]!.t + (lignes[i + 1]?.t ?? '').trimStart()).includes(` ${e} `)) {
      if (!seule && lignes[i + 1]!.t.includes(` ${e} `)) continue;
      return { page: lignes[i]!.page, haut: lignes[i]!.haut };
    }
  }
  return null;
}

/** L'intitulé qui ouvre un paragraphe : la ligne entière si une liste suit, sinon ce qui précède le premier point ou les deux-points. */
function intitule(t: string, listeEnsuite: boolean): string | null {
  const net = (x: string) => serre(x).replace(/\s*[:.]$/, '');
  const numero = NUMERO.exec(t)?.[0] ?? '', reste = t.slice(numero.length);
  if (t.length < 130 && !reste.includes('. ') && (listeEnsuite || t.endsWith(':'))) return net(t);
  const phrase = /^(.{3,110}?)(?:\.\s|\.$)/.exec(reste)?.[1], question = /^[^.:]{3,90}?\?/.exec(reste)?.[0], avant = /^([^:.]{3,90}?)\s*:/.exec(reste)?.[1];
  const nom = question ?? (numero ? phrase ?? avant : avant);
  return nom ? net(numero + nom) : null;
}

export function indexer(pages: PageLue[]): IndexOuvrage {
  const entieres = reconstituer(pages), parPage = entieres.pages.map((p, i) => lignesDe(p, i + 1)), signalements: string[] = [];
  if (entieres.coupees) signalements.push(`${pluriel(entieres.coupees, 'ligne est coupée', 'lignes sont coupées')} entre deux pages dans le PDF. Leurs deux moitiés sont réunies dans la recherche et le sommaire. Le PDF reste tel quel.`);
  if (entieres.incertaines.length) signalements.push(`Lignes coupées à vérifier dans le PDF, pages ${entieres.incertaines.join(', ')} : leurs deux moitiés ne concordent pas entièrement.`);
  for (const p of parPage) p.forEach((l, i) => { l.ecart = i ? p[i - 1]!.y - l.y : 0; });
  const lignes = parPage.flat(), lieu = (l: Ligne): Lieu => ({ page: l.page, haut: Math.round(l.haut * 1000) / 1000 });

  /** Un paragraphe du récapitulatif commence après une ligne vide, ou en haut d'une page si la phrase précédente est finie. */
  const debutDeParagraphe = (l: Ligne, avant: Ligne) => /^["«(]?[\p{Lu}\d]/u.test(l.t) && (avant.page === l.page ? l.ecart > l.corps * 2 || !proche(avant.corps, TEXTE) || (NUMERO.test(l.t) && COURANTS.test(avant.t) && avant.t.endsWith(':')) : /[.;!?)]$/.test(avant.t) && (NUMERO.test(l.t) || !l.t.endsWith('.')));
  const paragraphe = (i: number) => { let j = i + 1; while (!lignes[j - 1]!.t.endsWith(':') && lignes[j] && proche(lignes[j]!.corps, TEXTE) && (lignes[j]!.page !== lignes[j - 1]!.page || lignes[j]!.ecart < lignes[i]!.corps * 2) && !/^- /.test(lignes[j]!.t) && !NUMERO.test(lignes[j]!.t)) j++; return { t: lignes.slice(i, j).map((l) => l.t).reduce(joindre), j }; };
  /** Une ligne et celles qui la continuent dans le même corps. */
  const bloc = (i: number) => { let j = i + 1; while (lignes[j] && proche(lignes[j]!.corps, lignes[i]!.corps) && (lignes[j]!.ecart < lignes[i]!.corps * 1.5)) j++; return { t: lignes.slice(i, j).map((l) => l.t).reduce(joindre), j }; };
  const tableau = (i: number): { l: Definition[]; j: number } => {
    const l: Definition[] = [];
    let j = i;
    let dernier: Ligne | null = null;
    for (; lignes[j] && proche(lignes[j]!.corps, TABLEAU); j++) {
      const x = lignes[j]!;
      if (!x.cellule) {
        // Un terme trop long continue juste en dessous, ou en haut de la page suivante s'il était coupé après son trait d'union.
        const d = l.at(-1), suite = !!d && !!dernier && (dernier.page === x.page ? dernier.y - x.y < TABLEAU * 1.9 : d.terme.endsWith('-') && d.terme.length > 4);
        if (suite) d.terme = joindre(d.terme, x.t); else l.push({ terme: x.t, texte: '', ...lieu(x) });
        dernier = x;
      }
      else if (l.length) { l.at(-1)!.texte = joindre(l.at(-1)!.texte, x.t); }
    }
    return { l, j };
  };

  const seances: Seance[] = [], annexes: Annexe[] = [];
  let glossaire: Definition[] = [], brut: Ligne[] = [], section = '', ici: Seance | null = null;
  const clore = (l: Ligne) => { if (ici) { ici.finPage = l.page; ici.finHaut = lieu(l).haut; } ici = null; };
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i]!;
    if (proche(l.corps, TITRE) || proche(l.corps, PARTIE)) {
      const { t, j } = bloc(i), m = /^Chapitre (\d+)\. Séance (\d+) — (.+)$/.exec(t);
      clore(l);
      section = '';
      if (m) {
        if (m[1] !== m[2]) signalements.push(`Page ${l.page} : le chapitre ${m[1]} porte la séance ${m[2]}.`);
        seances.push(ici = { n: Number(m[2]), titre: m[3]!, date: null, resume: '', ...lieu(l), finPage: pages.length, finHaut: 1, sections: [], sousChapitres: [], definitions: [] });
      } else if (l.page > 1 && !/^Mon livre/.test(t)) { annexes.push({ nom: t, ...lieu(l) }); section = t; }
      i = j - 1;
      continue;
    }
    if (section === 'Glossaire' && proche(l.corps, TABLEAU)) { const { l: d, j } = tableau(i); glossaire = [...glossaire, ...d]; i = j - 1; continue; }
    if (section === 'Index') { brut.push(l); continue; }
    if (!ici) continue;
    const s: Seance = ici;
    if (!s.date && /^Cours du /.test(l.t)) { s.date = /^Cours du (.+?)(?: \(|$)/.exec(l.t)![1]!; continue; }
    if (proche(l.corps, RESUME) && !s.sections.length) { s.resume = serre(`${s.resume} ${l.t}`); continue; }
    if (proche(l.corps, SECTION) && /^Conclusion/.test(l.t)) { clore(l); annexes.push({ nom: l.t, ...lieu(l) }); section = l.t; continue; }
    if (proche(l.corps, SECTION)) { if (s.sections.at(-1)?.nom !== l.t) s.sections.push({ nom: l.t, ...lieu(l) }); section = l.t; if (!SECTIONS.includes(l.t)) signalements.push(`Séance ${s.n}, page ${l.page} : section inattendue « ${l.t} ».`); continue; }
    if (proche(l.corps, TABLEAU)) { const { l: d, j } = tableau(i); s.definitions.push(...d); i = j - 1; continue; }
    if (section === 'Récapitulatif' && proche(l.corps, TEXTE)) {
      const { t, j } = paragraphe(i), nom = debutDeParagraphe(l, lignes[i - 1]!) && intitule(t, /^(?:- |1\) )/.test(lignes[j]?.t ?? ''));
      if (nom && !COURANTS.test(nom)) s.sousChapitres.push({ nom, ...lieu(l) });
      if (nom && nom.length >= t.length - 2) i = j - 1;
    }
  }

  for (const s of seances) for (const d of s.definitions) if (!d.texte) signalements.push(`Séance ${s.n}, page ${d.page} : la définition de « ${d.terme} » n'a pas pu être lue.`);

  const textes = parPage.map((p) => p.map((l) => ({ t: l.t, haut: lieu(l).haut })));
  const notions = lireIndex([...brut.filter((l) => l.x < 280), ...brut.filter((l) => l.x >= 280)].map((l) => l.t), (t) => signalements.push(t)).map(({ nom, chapitres }) => ({ nom, seances: chapitres.flatMap((n) => { const s = seances.find((x) => x.n === n); return s ? [{ n, lieu: trouver(nom, s, textes) }] : []; }) }));
  const vagues = notions.reduce((n, x) => n + x.seances.filter((s) => !s.lieu).length, 0);
  if (vagues) signalements.push(`${vagues} renvois de l'index imprimé n'ont pas été retrouvés mot pour mot dans leur séance. Ils mènent au début de la séance.`);
  return { version: VERSION_INDEX, formats: pages.map((p) => [p.largeur, p.hauteur]), seances, annexes, glossaire, notions, signalements, textes };
}

/** Entrées de l'index imprimé, réunies quand elles ne diffèrent que par les majuscules, les accents ou la ponctuation. */
export function notionsReunies(index: IndexOuvrage): Notion[] {
  const r = new Map<string, Notion>();
  for (const n of index.notions) {
    const k = lettres(n.nom), deja = r.get(k);
    if (!deja) r.set(k, { nom: n.nom, seances: [...n.seances] });
    else for (const s of n.seances) if (!deja.seances.some((x) => x.n === s.n)) deja.seances.push(s);
  }
  return [...r.values()].map((n) => ({ ...n, seances: n.seances.sort((a, b) => a.n - b.n) })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

const passe = (a: Lieu, b: Lieu) => a.page < b.page || (a.page === b.page && a.haut <= b.haut);
/** La séance où l'on se trouve. Rien avant la première, ni dans les annexes. */
export const seanceA = (index: IndexOuvrage, l: Lieu) => index.seances.find((s) => passe(s, l) && !passe({ page: s.finPage, haut: s.finHaut }, l)) ?? null;

export interface Trouvaille extends Lieu { avant: string; mot: string; apres: string }
/** Lettre à lettre, pour retrouver dans le texte d'origine ce qui a été reconnu sans accent, majuscule, apostrophe ni tiret. */
function reperer(t: string) {
  let net = '';
  const ou: number[] = [];
  [...t.matchAll(/./gsu)].forEach((m) => {
    const c = plat(m[0]);
    if (c === "'") return;
    for (const x of /^[\p{L}\p{N}]+$/u.test(c) ? c : ' ') { if (x === ' ' && net.endsWith(' ')) continue; net += x; ou.push(m.index); }
  });
  return { net, ou };
}
/** Tous les endroits du PDF où l'expression est écrite, y compris à cheval sur deux lignes. */
export function chercher(index: Pick<IndexOuvrage, 'textes'>, demande: string): Trouvaille[] {
  const q = reperer(demande).net.trim(), r: Trouvaille[] = [];
  if (q.length < 2) return r;
  index.textes.forEach((lignes, p) => {
    const debuts: number[] = [];
    let texte = '';
    for (const l of lignes) { if (texte && !/\p{L}-$/u.test(texte)) texte += ' '; debuts.push(texte.length); texte += l.t; }
    const { net, ou } = reperer(texte);
    for (let i = net.indexOf(q); i >= 0; i = net.indexOf(q, i + q.length)) {
      const de = ou[i]!, a = ou[i + q.length - 1]! + 1;
      // Le début d'un mot seulement : « eau » ne doit pas mener à « beaucoup ».
      if (de > 0 && /[\p{L}\p{N}]/u.test(texte[de - 1]!)) continue;
      const ligne = debuts.findLastIndex((d) => d <= de), deb = Math.max(0, de - 60), fin = Math.min(texte.length, a + 90);
      r.push({ page: p + 1, haut: lignes[ligne]!.haut, avant: (deb ? '…' : '') + texte.slice(deb, de).replace(deb ? /^\S*\s/ : /^/, ''), mot: texte.slice(de, a), apres: texte.slice(a, fin).replace(fin < texte.length ? /\s\S*$/ : /$/, '') + (fin < texte.length ? '…' : '') });
    }
  });
  return r;
}

/** Deux séances qui ne disent pas la même chose. Siloto ne choisit pas et ne corrige rien : il mène aux deux passages. `terme` : mot concerné. `indication` : ce qui diffère. */
export interface RegleDivergence { sur: string; seances: [number, number]; terme: RegExp; indication: RegExp }
export interface Divergence { sur: string; seances: [number, number]; terme: RegExp; passages: ({ n: number } & Lieu)[] }
export function divergences(index: IndexOuvrage, regles: readonly RegleDivergence[]): Divergence[] {
  return regles.flatMap(({ sur, seances, terme, indication }) => {
    const passages = index.textes.flatMap((lignes, p) => lignes.flatMap((l) => { const lieu = { page: p + 1, haut: l.haut }, n = seanceA(index, lieu)?.n; return n && seances.includes(n) && indication.test(plat(l.t)) ? [{ n, ...lieu }] : []; }));
    return seances.every((n) => passages.some((p) => p.n === n)) ? [{ sur, seances, terme, passages }] : [];
  });
}
