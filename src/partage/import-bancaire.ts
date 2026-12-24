import { budgetDe, plat, SUGGESTIONS } from './categories.ts';
import { effet, entre, idReglement, prochainesAutour, reglement, type Echeance } from './finances.ts';
import { resteARembourser } from './remboursements.ts';
import type { Champs, Coffre, Enveloppe, Mouvement, Recurrent, TypeFiche } from './types-fiches.ts';

/**
 * Lecture d'un relevé CSV, entièrement sur l'appareil. Trois règles :
 * - une ligne illisible est montrée, jamais devinée ni perdue en silence ;
 * - rien n'est enregistré sans l'accord de la personne ;
 * - un doute se signale, il ne se tranche pas tout seul.
 */

type A<T> = { id: string; champs: T };

// --- Du fichier aux cases -------------------------------------------------

/** UTF-8 s'il est valable, sinon l'encodage habituel des banques françaises. */
export function decoder(octets: Uint8Array): string {
  if (octets[0] === 0xff && octets[1] === 0xfe) return new TextDecoder('utf-16le').decode(octets);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(octets); } catch { return new TextDecoder('windows-1252').decode(octets); }
}

function decouper(texte: string, sep: string): string[][] {
  const lignes: string[][] = []; let ligne: string[] = [], c = '', cite = false;
  for (let i = 0; i < texte.length; i++) {
    const x = texte[i]!;
    if (cite) { if (x !== '"') c += x; else if (texte[i + 1] === '"') { c += '"'; i++; } else cite = false; }
    else if (x === '"' && !c.trim()) { cite = true; c = ''; }
    else if (x === sep) { ligne.push(c.trim()); c = ''; }
    else if (x === '\n') { ligne.push(c.trim()); lignes.push(ligne); ligne = []; c = ''; }
    else c += x;
  }
  if (c.trim() || ligne.length) { ligne.push(c.trim()); lignes.push(ligne); }
  return lignes.map((l) => l.map((x) => x.replace(/\s*\n\s*/g, ' '))).filter((l) => l.some(Boolean));
}

/** Le séparateur retenu est celui qui donne le plus de lignes de même largeur. */
export function lireCsv(brut: string): string[][] {
  const texte = brut.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^sep=.\n/i, '');
  const essais = [';', '\t', ',', '|'].map((s) => {
    const lignes = decouper(texte, s), largeurs = new Map<number, number>();
    for (const l of lignes) if (l.length > 1) largeurs.set(l.length, (largeurs.get(l.length) ?? 0) + 1);
    return { lignes, note: Math.max(0, ...[...largeurs].map(([n, fois]) => fois * Math.min(n, 4))) };
  });
  return essais.sort((a, b) => b.note - a.note)[0]!.lignes;
}

// --- Dates et montants ----------------------------------------------------

type Format = 'jma' | 'mja' | 'amj';
export function lireDate(t: string, format: Format): string | null {
  const m = format === 'amj' ? /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(t) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(t) : /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})(?: .*)?$/.exec(t);
  if (!m) return null;
  const [a, mo, j] = (format === 'amj' ? [m[1], m[2], m[3]] : format === 'jma' ? [m[3], m[2], m[1]] : [m[3], m[1], m[2]]).map(Number) as [number, number, number];
  const annee = a < 100 ? 2000 + a : a, d = new Date(Date.UTC(annee, mo - 1, j));
  return annee >= 1990 && annee < 2100 && d.getUTCMonth() === mo - 1 && d.getUTCDate() === j ? d.toISOString().slice(0, 10) : null;
}
/** Un seul format pour toute la colonne. Le jour avant le mois, sauf si le fichier prouve le contraire. */
export function formatDates(valeurs: string[]): Format {
  const lues = valeurs.filter(Boolean), n = (f: Format) => lues.filter((v) => lireDate(v, f)).length;
  return (['jma', 'amj', 'mja'] as const).reduce((m, f) => (n(f) > n(m) ? f : m));
}

/** Centimes signés, sans passer par un nombre à virgule. `null` : vide, illisible ou équivoque (« 1,234 »). */
export function lireMontant(t: string): number | null {
  let x = t.replace(/[\s\u00a0\u202f']/g, '').replace(/€|EUR/gi, '').replace(/[−–]/g, '-');
  let signe = 1;
  if (/^\(.*\)$/.test(x)) { signe = -1; x = x.slice(1, -1); }
  if (/^[-+]/.test(x)) { if (x[0] === '-') signe = -signe; x = x.slice(1); } else if (/[-+]$/.test(x)) { if (x.endsWith('-')) signe = -signe; x = x.slice(0, -1); }
  const m = /^(\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)(?:([.,])(\d{1,2}))?$/.exec(x);
  if (!m) return null;
  const milliers = /[.,]/.exec(m[1]!)?.[0];
  if (milliers && (!m[2] ? m[1]!.split(milliers).length === 2 : m[2] === milliers)) return null;
  const c = Number(m[1]!.replace(/[.,]/g, '')) * 100 + Number((m[3] ?? '').padEnd(2, '0') || 0);
  return Number.isSafeInteger(c) && c <= 100_000_000_00 ? (c === 0 ? 0 : signe * c) : null;
}

// --- Colonnes -------------------------------------------------------------

export const COLONNES = ['date', 'dateValeur', 'libelle', 'complement', 'montant', 'debit', 'credit', 'sens', 'reference', 'statut', 'devise', 'categorie', 'frais'] as const;
export type Colonnes = Partial<Record<(typeof COLONNES)[number], number>>;
export interface Reglage { /** Première ligne d'opérations. */ debut: number; colonnes: Colonnes }

/** Du nom le plus sûr au moins sûr. */
const NOMS: Record<(typeof COLONNES)[number], RegExp[]> = {
  dateValeur: [/^date (de )?valeur$/, /^date ?val$/, /^value date$/, /valeur/],
  date: [/^date (de l ?)?(d )?operation$/, /^date (d )?op(eration)?$/, /^dateop$/, /^date de transaction$/, /^booking date$/, /^started date$/, /^date$/, /^date de comptabilisation$/, /^date comptable$/, /^completed date$/, /^date\b/],
  montant: [/^montant( de l ?operation)?( en)?( euros?| eur)?$/, /^amount( eur)?$/, /^montant/, /^valeur$/],
  debit: [/^debits?( euros?| eur)?$/, /^montant (au )?debit/, /debit/], credit: [/^credits?( euros?| eur)?$/, /^montant (au )?credit/, /credit/],
  libelle: [/^libelle (de l ?)?(d )?operation$/, /^libelles?$/, /^label$/, /^description$/, /^libelle\b/, /^partner name$/, /^intitule/, /^designation$/, /^beneficiaire$/, /^nature/, /^motif$/],
  complement: [/^informations? complementaires?$/, /^detail/, /^payment reference$/, /^libelle complementaire$/, /^commentaire$/, /^comment$/],
  sens: [/^sens$/, /^debit ?\/? ?credit$/, /^type (de )?mouvement$/], reference: [/^reference( operation| bancaire)?$/, /^ref$/, /^(transaction )?id$/, /^identifiant/, /^fitid$/, /^numero (d )?operation$/],
  statut: [/^statut$/, /^etat$/, /^state$/, /^status$/], devise: [/^devise$/, /^currency$/], categorie: [/^categorie$/, /^category$/], frais: [/^frais$/, /^fee$/],
};
const entete = (t: string) => plat(t).replace(/[^a-z0-9/]+/g, ' ').trim();

/** Trouve la ligne des titres, même après quelques lignes de présentation. Sans titres reconnus, cherche d'après le contenu. `null` : à indiquer à la main. */
export function deviner(lignes: string[][]): Reglage | null {
  for (let i = 0; i < Math.min(lignes.length, 40); i++) {
    const titres = lignes[i]!.map(entete), colonnes: Colonnes = {}, prises = new Set<number>();
    // « Débit/Crédit » est un sens, pas un débit : il est cherché en premier.
    for (const k of ['sens', 'dateValeur', 'date', 'montant', 'debit', 'credit', 'libelle', 'complement', 'reference', 'statut', 'devise', 'categorie', 'frais'] as const) {
      for (const r of NOMS[k]) { const j = titres.findIndex((t, n) => !prises.has(n) && r.test(t)); if (j >= 0) { colonnes[k] = j; prises.add(j); break; } }
    }
    if (complet(colonnes)) return { debut: i + 1, colonnes };
  }
  const pleines = lignes.filter((l) => l.length >= 3);
  if (!pleines.length) return null;
  const large = Math.max(...pleines.map((l) => l.length)), part = (j: number, f: (v: string) => boolean) => pleines.filter((l) => f(l[j] ?? '')).length / pleines.length, cases = Array.from({ length: large }, (_, j) => j);
  const date = cases.find((j) => part(j, (v) => (['jma', 'amj', 'mja'] as const).some((f) => lireDate(v, f))) > 0.8);
  const montants = cases.filter((j) => j !== date && part(j, (v) => lireMontant(v) !== null && /[.,]\d{2}\D*$/.test(v)) > 0.8);
  const libelle = cases.filter((j) => j !== date && !montants.includes(j)).sort((a, b) => pleines.reduce((t, l) => t + (l[b]?.length ?? 0) - (l[a]?.length ?? 0), 0))[0];
  // Deux colonnes de montants sans titre : l'une peut être un solde. La personne choisit.
  return date === undefined || montants.length !== 1 || libelle === undefined ? null : { debut: 0, colonnes: { date, montant: montants[0]!, libelle } };
}
export const complet = (c: Colonnes) => c.date !== undefined && c.libelle !== undefined && (c.montant !== undefined || (c.debit !== undefined && c.credit !== undefined));

// --- Des cases aux opérations ---------------------------------------------

export interface Lue { rang: number; jour: string; jourValeur: string | null; libelle: string; montantCentimes: number; reference: string | null; categorie: string | null; enAttente: boolean; notes: string[] }
export interface Rejet { texte: string; raison: string }

export function extraire(lignes: string[][], { debut, colonnes: c }: Reglage): { lues: Lue[]; rejets: Rejet[] } {
  const corps = lignes.slice(debut), v = (l: string[], k: keyof Colonnes) => (c[k] === undefined ? '' : (l[c[k]!] ?? '')), format = formatDates(corps.map((l) => v(l, 'date'))), formatValeur = formatDates(corps.map((l) => v(l, 'dateValeur')));
  const lues: Lue[] = [], rejets: Rejet[] = [], fois = new Map<string, number>();
  for (const l of corps) { const r = v(l, 'reference'); if (r) fois.set(r, (fois.get(r) ?? 0) + 1); }
  corps.forEach((l, rang) => {
    const refuser = (raison: string) => rejets.push({ texte: l.join(' ; ').slice(0, 1000), raison });
    const jour = lireDate(v(l, 'date'), format), libelle = [v(l, 'libelle'), v(l, 'complement')].filter((x, i, t) => x && (i === 0 || !t[0]!.includes(x))).join(' ').replace(/\s+/g, ' ').slice(0, 500), notes: string[] = [];
    if (!jour) return void refuser(v(l, 'date') ? 'Date illisible' : 'Date absente');
    let montant: number | null;
    if (c.debit !== undefined && c.credit !== undefined && (v(l, 'debit') || v(l, 'credit') || c.montant === undefined)) {
      const d = v(l, 'debit') ? lireMontant(v(l, 'debit')) : 0, r = v(l, 'credit') ? lireMontant(v(l, 'credit')) : 0;
      if (!v(l, 'debit') && !v(l, 'credit')) return void refuser('Montant absent');
      if (d === null || r === null) return void refuser('Montant illisible');
      if (d && r) return void refuser('Débit et crédit remplis sur la même ligne');
      montant = d ? -Math.abs(d) : Math.abs(r);
    } else {
      montant = lireMontant(v(l, 'montant'));
      if (montant === null) return void refuser(v(l, 'montant') ? 'Montant illisible' : 'Montant absent');
      const sens = entete(v(l, 'sens'));
      if (sens) { if (/^(d|debit|dbit|-)$/.test(sens)) montant = -Math.abs(montant); else if (/^(c|credit|crdt|\+)$/.test(sens)) montant = Math.abs(montant); else notes.push(`Sens « ${v(l, 'sens')} » non reconnu`); }
    }
    if (montant === 0) return void refuser('Montant nul');
    const devise = v(l, 'devise').toUpperCase();
    if (devise && !/^(EUR|€|EUROS?)$/.test(devise)) return void refuser(`Montant en ${devise}, pas en euros`);
    const frais = lireMontant(v(l, 'frais'));
    if (frais) notes.push(`Frais à part dans le relevé : ${v(l, 'frais')}`);
    if (!libelle) notes.push('Sans libellé');
    const statut = entete(v(l, 'statut'));
    if (/annul|revert|declin|refus|failed|rejet/.test(statut)) return void refuser(`Opération « ${v(l, 'statut')} »`);
    const reference = v(l, 'reference').slice(0, 200);
    lues.push({
      rang, jour, jourValeur: lireDate(v(l, 'dateValeur'), formatValeur), libelle, montantCentimes: montant, notes,
      // Une référence répétée dans le fichier n'identifie pas une opération.
      reference: reference && fois.get(reference) === 1 && !/^[0\-. ]*$/.test(reference) ? reference : null,
      categorie: v(l, 'categorie').slice(0, 100) || null, enAttente: /attente|a venir|pending|en cours|non comptabilis/.test(statut) || /\b(en attente|a venir)\b/.test(plat(libelle)),
    });
  });
  return { lues, rejets };
}

// --- Commerçants et propositions ------------------------------------------

export const normaliser = (l: string) => plat(l).replace(/[^a-z0-9]+/g, ' ').trim();
/** Ce qui reste d'un libellé sans le mode de paiement, les dates ni les numéros. */
export function marchand(libelle: string): string {
  return ` ${plat(libelle).replace(/[^a-z0-9/&'. -]+/g, ' ')} `
    .replace(/\b\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?\b/g, ' ')
    .replace(/\b(paiement|achat|carte|cb|psc|facture carte|prlv|prelevement|sepa|virement|vir|inst|instantane|recu|emis|europeen|retrait|dab|du|ref|mandat|numero|n)\b(?!')/g, ' ')
    .replace(/\b[a-z]*\d[a-z0-9]{2,}\b/g, ' ').replace(/\bx+\d*\b/g, ' ').replace(/\s[-./&']+(?=\s)/g, ' ').replace(/\s+/g, ' ').trim();
}
const titre = (t: string) => t.replace(/(^|[\s-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

/** Quelques enseignes sans équivoque. Une enseigne absente d'ici reste « à classer ». */
const ENSEIGNES: [RegExp, string, string][] = [
  [/\bcarrefour\b/, 'Carrefour', 'Courses'], [/\be ?\.?leclerc\b/, 'E.Leclerc', 'Courses'], [/\bauchan\b/, 'Auchan', 'Courses'], [/\blidl\b/, 'Lidl', 'Courses'], [/\baldi\b/, 'Aldi', 'Courses'], [/\bintermarche\b/, 'Intermarché', 'Courses'], [/\b(super|hyper) u\b/, 'Super U', 'Courses'], [/\bmonoprix\b/, 'Monoprix', 'Courses'], [/\bfranprix\b/, 'Franprix', 'Courses'], [/\bpicard\b/, 'Picard', 'Courses'],
  [/\btotal ?energies\b/, 'TotalEnergies', 'Trajets'], [/\besso\b/, 'Esso', 'Trajets'], [/\bsncf\b/, 'SNCF', 'Trajets'], [/\bratp\b/, 'RATP', 'Trajets'], [/\bblablacar\b/, 'BlaBlaCar', 'Trajets'], [/\b(vinci|aprr|sanef|cofiroute)\b.*\bautoroutes?\b|\bautoroutes?\b/, '', 'Trajets'],
  [/\bpharmacie\b/, '', 'Santé'], [/\b(edf|engie)\b/, '', 'Énergie'], [/\b(orange|sfr|bouygues telecom|free mobile|free telecom|sosh)\b/, '', 'Internet et téléphone'], [/\bnetflix\b/, 'Netflix', 'Abonnements'], [/\bspotify\b/, 'Spotify', 'Abonnements'], [/\bdeezer\b/, 'Deezer', 'Abonnements'],
];

export type Choix = 'ajouter' | 'relier' | 'echeance' | 'ignorer' | null;
export interface Proposition {
  ligne: Lue;
  groupe: 'nouvelle' | 'verifier' | 'deja';
  raisons: string[];
  /** `null` : la personne doit choisir. Une ligne sans choix n'est pas enregistrée. */
  choix: Choix;
  sens: Mouvement['sens'];
  libelle: string;
  categorie: string | null;
  /** D'où vient la catégorie proposée. */
  source: 'habitude' | 'enseigne' | 'banque' | null;
  enveloppeId: string | null;
  coffreId: string | null;
  /** Remboursement reçu : l'achat concerné. `null` : aucun achat précis. */
  rembourseId: string | null;
  /** Nouveau prêt : la personne concernée. */
  personne: string | null;
  existante: A<Mouvement> | null;
  echeance: Echeance | null;
}
export interface Contexte { mouvements: A<Mouvement>[]; /** Opérations dans la corbeille. */ supprimes: A<Mouvement>[]; recurrents: A<Recurrent>[]; enveloppes: A<Enveloppe>[]; coffres: A<Coffre>[]; compte: string }

/** Natures possibles d'une ligne, selon qu'elle entre ou sort. */
export const NATURES = { sortie: ['depense', 'virementSortant', 'epargne', 'pret'], entree: ['revenu', 'avoir', 'virementEntrant', 'retrait', 'rendu'] } as const;

const ecart = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const signe = (m: Mouvement) => m.banque?.montantCentimes ?? effet(m);
const motsCommuns = (a: string, b: string) => { const x = new Set(normaliser(a).split(' ')); return normaliser(b).split(' ').some((m) => m.length > 2 && x.has(m)); };

export function analyser(lues: Lue[], ctx: Contexte): Proposition[] {
  const cle = (jour: string, montant: number, libelle: string) => `${jour}|${montant}|${normaliser(libelle)}`, pris = new Set<string>(), memeCompte = (m: A<Mouvement>) => plat(m.champs.banque?.compte ?? '') === plat(ctx.compte);
  const deLaBanque = ctx.mouvements.filter((m) => m.champs.banque && memeCompte(m)), jetees = ctx.supprimes.filter((m) => m.champs.banque && memeCompte(m));
  const habitudes = new Map<string, Mouvement>();
  for (const m of [...ctx.mouvements].sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe))) if (m.champs.banque && !m.champs.recurrentId) { const k = marchand(m.champs.banque.libelle); if (k.length > 2) habitudes.set(`${m.champs.banque.montantCentimes < 0}|${k}`, m.champs); }
  const sures = new Map<Lue, A<Mouvement>>();
  // D'abord les correspondances exactes de tout le fichier, pour qu'une ligne voisine ne prenne pas la place d'une autre.
  for (const l of lues) if (l.reference) { const m = deLaBanque.find((x) => !pris.has(x.id) && x.champs.banque!.reference === l.reference && x.champs.banque!.montantCentimes === l.montantCentimes); if (m) { pris.add(m.id); sures.set(l, m); } }
  for (const l of lues) if (!sures.has(l)) {
    const m = deLaBanque.find((x) => { const b = x.champs.banque!; return !pris.has(x.id) && !(l.reference && b.reference) && cle(b.jour, b.montantCentimes, b.libelle) === cle(l.jour, l.montantCentimes, l.libelle); });
    if (m) { pris.add(m.id); sures.set(l, m); }
  }
  const vues = new Map<string, number>(), echeancesPrises = new Set<string>();
  return lues.map((l): Proposition => {
    const entree = l.montantCentimes > 0, nu = plat(l.libelle), nom = marchand(l.libelle), enseigne = ENSEIGNES.find(([r]) => r.test(nom)), habitude = habitudes.get(`${!entree}|${nom}`);
    const raisons = [...l.notes], virement = /\b(vir|virement|transfer)\b/.test(nu), especes = /\b(retrait|dab)\b/.test(nu) && !entree;
    let sens: Mouvement['sens'] = entree ? 'revenu' : 'depense', categorie: string | null = null, source: Proposition['source'] = null;
    if (habitude) { sens = habitude.sens; categorie = habitude.categorie ?? ctx.enveloppes.find((e) => e.id === habitude.enveloppeId)?.champs.nom ?? null; if (categorie) source = 'habitude'; }
    else if (!entree && enseigne) { categorie = enseigne[2]; source = 'enseigne'; }
    else if (!entree && especes) { categorie = 'Espèces'; source = 'enseigne'; }
    else if (l.categorie) { categorie = SUGGESTIONS.find(([n]) => plat(n) === plat(l.categorie!))?.[0] ?? l.categorie; source = 'banque'; }
    if (!habitude && entree && (/\b(rembourst?|remboursement|avoir|cpam|mutuelle|annulation)\b/.test(nu) || /\b(cb|carte)\b/.test(nu))) sens = 'avoir';
    const p: Proposition = { ligne: l, groupe: 'nouvelle', raisons, choix: 'ajouter', sens, libelle: (enseigne?.[1] || titre(nom) || l.libelle).slice(0, 200), categorie, source, enveloppeId: sens === 'depense' ? budgetDe(categorie, ctx.enveloppes) : null, coffreId: null, rembourseId: null, personne: null, existante: null, echeance: null };
    if (habitude?.coffreId && ctx.coffres.some((c) => c.id === habitude.coffreId)) p.coffreId = habitude.coffreId;
    const verifier = (raison: string, choix: Choix = null) => { p.groupe = 'verifier'; raisons.push(raison); p.choix = choix; };

    const sure = sures.get(l), k = cle(l.jour, l.montantCentimes, l.libelle), n = (vues.get(k) ?? 0) + 1; vues.set(k, n);
    if (sure) return { ...p, groupe: 'deja', choix: 'ignorer', existante: sure };
    if (l.enAttente) verifier('Opération en attente : elle peut encore changer. Elle reviendra dans un prochain relevé.', 'ignorer');
    else if (l.reference && deLaBanque.some((x) => x.champs.banque!.reference === l.reference)) verifier('Même référence qu’une opération déjà importée, mais un autre montant.');
    else {
      const jetee = jetees.find((x) => cle(x.champs.banque!.jour, x.champs.banque!.montantCentimes, x.champs.banque!.libelle) === k || (!!l.reference && x.champs.banque!.reference === l.reference));
      const proche = deLaBanque.find((x) => { const b = x.champs.banque!; return !pris.has(x.id) && b.montantCentimes === l.montantCentimes && ecart(b.jour, l.jour) <= 3 && (marchand(b.libelle) === nom || motsCommuns(b.libelle, l.libelle)); });
      const main = ctx.mouvements.filter((x) => !x.champs.banque && !pris.has(x.id) && signe(x.champs) === l.montantCentimes && Math.min(ecart(x.champs.jour, l.jour), x.champs.echeance ? ecart(x.champs.echeance, l.jour) : 99) <= 7).sort((a, b) => ecart(a.champs.jour, l.jour) - ecart(b.champs.jour, l.jour))[0];
      if (jetee) verifier('Déjà importée, puis supprimée par vous.', 'ignorer');
      else if (proche) { p.existante = proche; verifier(`Ressemble à une opération déjà importée, au ${proche.champs.banque!.jour.split('-').reverse().join('/')}.`); }
      else if (main) {
        pris.add(main.id); p.existante = main;
        const connu = `${main.champs.libelle ?? ''} ${ctx.recurrents.find((r) => r.id === main.champs.recurrentId)?.champs.nom ?? ''}`;
        verifier('Vous avez déjà noté une opération du même montant à une date proche.', motsCommuns(connu, l.libelle) ? 'relier' : null);
      } else {
        const possibles = prochainesAutour(ctx.recurrents, ctx.mouvements, l.jour, 7).filter((e) => (e.recurrent.champs.genre === 'revenu') === entree && !echeancesPrises.has(`${e.recurrent.id}${e.jour}`));
        const nomme = (e: Echeance) => motsCommuns(e.recurrent.champs.nom, l.libelle), egal = (e: Echeance) => e.recurrent.champs.montantCentimes === Math.abs(l.montantCentimes);
        const e = possibles.find((x) => egal(x) && nomme(x)) ?? possibles.find(nomme) ?? possibles.find(egal);
        if (e) {
          p.echeance = e; echeancesPrises.add(`${e.recurrent.id}${e.jour}`);
          if (egal(e) && nomme(e)) { p.choix = 'echeance'; raisons.push('Reconnue comme une échéance prévue.'); }
          else verifier(egal(e) ? 'Même montant qu’une échéance prévue à une date proche.' : 'Le nom rappelle une échéance prévue, avec un autre montant.');
        }
      }
    }
    if (p.groupe === 'nouvelle' && p.choix === 'ajouter') {
      if (n > 1) verifier('Deux lignes identiques dans ce relevé. Ce sont peut-être deux vrais achats.');
      else if (l.notes.length) verifier('Ligne inhabituelle.');
      else if (!habitude && virement) verifier('Virement : dites s’il s’agit d’un transfert entre vos comptes, d’épargne, d’un prêt, ou d’une vraie dépense ou recette.');
      else if (!habitude && especes) verifier('Retrait d’espèces : ajoutez-le seulement si vous ne notez pas à part les achats payés avec cet argent.');
      else if (p.enveloppeId && ctx.mouvements.some((x) => x.champs.consommation && x.champs.enveloppeId === p.enveloppeId && ecart(x.champs.jour, l.jour) <= 7)) verifier('Une consommation est déjà notée dans ce budget à une date proche. Si elle comprend cet achat, ne l’ajoutez pas : il serait compté deux fois.');
      else if (!habitude && sens === 'avoir') verifier('Semble être un remboursement, qui n’est pas compté comme un revenu.', 'ajouter');
    }
    return p;
  });
}

/** Ce qui empêche d'enregistrer cette ligne telle quelle. */
export function manque(p: Proposition): string | null {
  if (p.choix !== 'ajouter') return null;
  if (['epargne', 'retrait'].includes(p.sens) && !p.coffreId) return 'Choisissez l’épargne concernée.';
  if (p.sens === 'rendu' && !p.coffreId) return 'Choisissez le prêt remboursé.';
  if (p.sens === 'pret' && !p.coffreId && !p.personne?.trim()) return 'Indiquez la personne à qui vous avez prêté.';
  return entre(p.sens) === p.ligne.montantCentimes > 0 ? null : 'Le sens ne correspond pas à la ligne.';
}

/** Même commerçant, d'après le libellé : sert à présenter d'abord les achats les plus probables, jamais à choisir seul. */
export const memeMarchand = (libelle: string, m: Mouvement) => motsCommuns(marchand(libelle), marchand(`${m.libelle ?? ''} ${m.banque?.libelle ?? ''}`));
/** Remboursements de ce relevé qui dépasseraient leur achat, seuls ou ensemble. */
export function tropRembourses(l: Proposition[], mouvements: A<Mouvement>[]): Set<Proposition> {
  const trop = new Set<Proposition>(), cumul = new Map<string, number>();
  for (const p of l) if (p.choix === 'ajouter' && p.sens === 'avoir' && p.rembourseId) {
    const achat = mouvements.find((m) => m.id === p.rembourseId), t = (cumul.get(p.rembourseId) ?? 0) + Math.abs(p.ligne.montantCentimes); cumul.set(p.rembourseId, t);
    if (!achat || t > resteARembourser(achat, mouvements)) trop.add(p);
  }
  return trop;
}

export interface Ecriture { type: TypeFiche; id: string; champs: Champs }
/** Les fiches à écrire, sans rien écrire. Une opération reliée garde tout ce qui avait été noté : seule la ligne de la banque s'y ajoute. */
export function preparer(propositions: Proposition[], rejets: Rejet[], i: { importId: string; nomFichier: string; compte: string; horsSolde: boolean; le: string; enveloppes?: A<Enveloppe>[]; coffres?: A<Coffre>[] }, nouvelId: () => string = () => crypto.randomUUID()): Ecriture[] {
  const fiches: Ecriture[] = [], compte = { ajoutees: 0, reliees: 0, dejaLa: 0 }, nonRetenues = rejets.map((r) => ({ texte: r.texte.slice(0, 1000), raison: r.raison })), jours = propositions.map((p) => p.ligne.jour).sort();
  for (const p of propositions) {
    const l = p.ligne, banque = { importId: i.importId, compte: i.compte, jour: l.jour, jourValeur: l.jourValeur, libelle: l.libelle, montantCentimes: l.montantCentimes, reference: l.reference };
    if (p.groupe === 'deja') { compte.dejaLa++; continue; }
    if (p.choix === 'relier' && p.existante) { compte.reliees++; fiches.push({ type: 'mouvement', id: p.existante.id, champs: { banque } }); continue; }
    if (p.choix !== 'ajouter' && p.choix !== 'echeance') { nonRetenues.push({ texte: `${l.jour} ; ${l.libelle} ; ${(l.montantCentimes / 100).toFixed(2).replace('.', ',')}`.slice(0, 1000), raison: p.choix === 'ignorer' ? 'Écartée' : 'Laissée sans choix' }); continue; }
    const base = { montantCentimes: Math.abs(l.montantCentimes), jour: l.jour, banque, ...(i.horsSolde ? { horsSolde: true } : {}), creeLe: i.le };
    compte.ajoutees++;
    if (p.choix === 'echeance' && p.echeance) {
      const r = p.echeance.recurrent;
      fiches.push({ type: 'mouvement', id: idReglement(r.id, p.echeance.jour), champs: { ...base, ...reglement(r, i.coffres ?? [], i.enveloppes ?? []), recurrentId: r.id, echeance: p.echeance.jour } });
      continue;
    }
    let coffreId = p.coffreId;
    if (p.sens === 'pret' && !coffreId) { coffreId = nouvelId(); fiches.push({ type: 'coffre', id: coffreId, champs: { nom: p.personne!.trim().slice(0, 100), genre: 'pret', creeLe: i.le } }); }
    fiches.push({ type: 'mouvement', id: nouvelId(), champs: { ...base, sens: p.sens, libelle: p.libelle || null, categorie: p.sens === 'depense' && p.enveloppeId ? null : p.categorie?.trim() || null, enveloppeId: p.sens === 'depense' ? p.enveloppeId : null, coffreId: ['epargne', 'retrait', 'pret', 'rendu'].includes(p.sens) ? coffreId : null, ...(p.sens === 'avoir' && p.rembourseId ? { rembourseId: p.rembourseId } : {}) } });
  }
  fiches.push({ type: 'importBancaire', id: i.importId, champs: { nomFichier: i.nomFichier.slice(0, 300), compte: i.compte, debut: jours[0] ?? null, fin: jours.at(-1) ?? null, lues: propositions.length + rejets.length, ...compte, nonRetenues: nonRetenues.slice(0, 5000), creeLe: i.le } });
  return fiches;
}
