import { cle } from '../derivation.ts';
import { dansAndroid, demanderAndroid } from '../android.ts';
import { z } from 'zod';
import { TYPES_FICHES, verifierFiche, type Champs, type Don, type Mouvement, type TypeFiche } from '../../partage/types-fiches.ts';
import { carnet } from '../../partage/dons.ts';
import { remboursementsPar, coutAchat } from '../../partage/remboursements.ts';
import { schemaInventaire } from '../../partage/inventaire.ts';
import { schemaCarnet } from '../../partage/revisions.ts';
import { VERSION_INDEX, type IndexOuvrage } from '../../partage/ouvrage.ts';
import { lireMeta, type BaseLocale } from '../base-locale.ts';
import { ID_NOM, marquer, suivi } from '../compte/suivi.ts';

/** Message destiné à la personne. */
export class ErreurCopie extends Error {}

const ITERATIONS = 600_000;
const OCTETS_MAX = 150_000_000;
/** Place que tous les livres d'un appareil peuvent prendre. Au-delà, une copie chiffrée ne pourrait plus les contenir : un livre y occupe près du double. */
export const LIVRES_MAX = 75_000_000;

const lieu = { page: z.number().int().min(1), haut: z.number() }, nomme = z.array(z.object({ nom: z.string(), ...lieu })), definitions = z.array(z.object({ terme: z.string(), texte: z.string(), ...lieu }));
/** Index d'un livre. S'il est ancien ou illisible, il est laissé de côté et refait à partir du livre. */
const schemaIndex: z.ZodType<IndexOuvrage> = z.object({
  version: z.literal(VERSION_INDEX), formats: z.array(z.tuple([z.number().positive(), z.number().positive()])).min(1), annexes: nomme, glossaire: definitions, signalements: z.array(z.string()),
  seances: z.array(z.object({ n: z.number().int(), titre: z.string(), date: z.string().nullable(), resume: z.string(), finPage: z.number().int(), finHaut: z.number(), sections: nomme, sousChapitres: nomme, definitions, ...lieu })),
  notions: z.array(z.object({ nom: z.string(), seances: z.array(z.object({ n: z.number().int(), lieu: z.object(lieu).nullable() })) })),
  textes: z.array(z.array(z.object({ t: z.string(), haut: z.number() }))),
});

const schemaCarnetGarde = schemaCarnet.extend({ ajouteLe: z.iso.datetime() });

const schemaInventaireGarde = schemaInventaire.safeExtend({ ajouteLe: z.iso.datetime() });

const schemaContenu = z.object({
  nom: z.string().max(80),
  /** Date de la copie et thème choisi. Absents des premières copies ; ignorés par les versions qui ne les connaissent pas. */
  creeLe: z.iso.datetime().optional(), theme: z.enum(['clair', 'sombre']).optional().catch(undefined),
  fiches: z.array(z.object({
    id: z.uuid(), type: z.enum(TYPES_FICHES), champs: z.record(z.string(), z.unknown()),
    supprimeLe: z.iso.datetime().nullable(), modifieLe: z.iso.datetime(),
  })).max(200_000),
  /** Déjà chiffrés avec la phrase du coffre-fort. Absents des premières copies. */
  fichiers: z.array(z.object({ id: z.uuid(), iterations: z.number().int().min(100_000).max(5_000_000), sel: z.base64(), iv: z.base64(), donnees: z.base64() })).max(10_000).optional(),
  /** Livres importés, avec leur empreinte et leur index. Absents des premières copies. */
  ouvrages: z.array(z.object({ cle: z.string().regex(/^[a-z0-9-]{1,60}$/), titre: z.string().max(300), nomFichier: z.string().max(300), empreinte: z.string().regex(/^[0-9a-f]{64}$/), ajouteLe: z.iso.datetime(), donnees: z.base64(), index: z.unknown().optional(), carnet: z.unknown().optional(), inventaire: z.unknown().optional() })).max(100).optional(),
  /** PDF de « Ma bibliothèque », et fichiers de sortie de Sport. Absents des premières copies. */
  livres: z.array(z.object({ id: z.uuid(), empreinte: z.string().regex(/^[0-9a-f]{64}$/), donnees: z.base64() })).max(50_000).optional(),
});
const schemaEnveloppe = z.object({
  format: z.literal('siloto-copie'), version: z.literal(1),
  iterations: z.number().int().min(100_000).max(5_000_000), sel: z.base64(), iv: z.base64(), donnees: z.base64(),
});

function versBase64(o: Uint8Array): string {
  let t = '';
  // Par morceaux : trop d'arguments d'un coup feraient échouer une grosse copie.
  for (let i = 0; i < o.length; i += 32_768) t += String.fromCharCode(...o.subarray(i, i + 32_768));
  return btoa(t);
}
const depuisBase64 = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

export { cle };

/** SHA-256 en hexadécimal. */
export const empreinte = async (o: BufferSource) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', o))].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function creerCopie(b: BaseLocale, phrase: string, theme?: string): Promise<string> {
  const fiches = (await b.fiches.toArray()).map(({ id, type, champs, supprimeLe, modifieLe }) => ({ id, type, champs, supprimeLe, modifieLe }));
  const fichiers = (await b.fichiers.toArray()).map((f) => ({ id: f.id, iterations: f.iterations, sel: versBase64(f.sel), iv: versBase64(f.iv), donnees: versBase64(new Uint8Array(f.donnees)) }));
  const ouvrages = (await b.ouvrages.toArray()).map((o) => ({ cle: o.cle, titre: o.titre, nomFichier: o.nomFichier, empreinte: o.empreinte, ajouteLe: o.ajouteLe, donnees: versBase64(new Uint8Array(o.octets)), index: o.index, carnet: o.carnet, inventaire: o.inventaire }));
  const livres = (await b.livres.toArray()).map((l) => ({ id: l.id, empreinte: l.empreinte, donnees: versBase64(new Uint8Array(l.octets)) }));
  const contenu = new TextEncoder().encode(JSON.stringify({ nom: (await lireMeta<string>(b, 'nom')) ?? '', creeLe: new Date().toISOString(), theme: theme === 'auto' ? undefined : theme, fiches, fichiers, ouvrages, livres }));
  const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const donnees = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cle(phrase, sel, ITERATIONS), contenu);
  const copie = JSON.stringify({ format: 'siloto-copie', version: 1, iterations: ITERATIONS, sel: versBase64(sel), iv: versBase64(iv), donnees: versBase64(new Uint8Array(donnees)) });
  if (copie.length > OCTETS_MAX) throw new ErreurCopie('Vos livres et vos fichiers sont trop volumineux pour une seule copie. Téléchargez puis retirez un livre, et recommencez.');
  return copie;
}

/**
 * Une page du Coran vue le même jour sur deux appareils : la confirmation d'un côté ne doit pas disparaître parce que
 * la page a seulement été rouverte de l'autre. Entre deux réponses contraires, la plus récente est gardée.
 */
export function reunirPages(ancienne: Champs, recente: Champs): Champs {
  const lue = recente.lue ?? ancienne.lue, creeLe = [ancienne.creeLe, recente.creeLe].map(String).sort()[0];
  return { ...recente, creeLe, ...(ancienne.parcourue || recente.parcourue ? { parcourue: true } : {}), ...(lue === undefined ? {} : { lue }) };
}
/** Une seule fiche par jour ou par période, avec le même identifiant sur tous les appareils : deux appareils peuvent l'avoir remplie chacun de leur côté. */
const PAR_JOUR: TypeFiche[] = ['priere', 'mesure', 'jeune', 'rappelJeune', 'bilan'];
/**
 * Réunit deux fiches du même jour : ce qui n'a été noté que d'un côté est gardé. `null` est une réponse effacée, donc une saisie.
 * Quand les deux diffèrent, la plus récente s'affiche et l'autre est rendue à part, pour être signalée.
 */
export function reunirJour(type: TypeFiche, ancienne: Champs, recente: Champs): { champs: Champs; ecartes: string[] } {
  const champs = { ...ancienne, ...recente };
  return verifierFiche(type, champs).ok ? { champs, ecartes: Object.keys(recente).filter((k) => k in ancienne && JSON.stringify(ancienne[k] ?? null) !== JSON.stringify(recente[k] ?? null)) } : { champs: recente, ecartes: Object.keys(ancienne) };
}
/** Ce qui porte un nom choisi par la personne, et qu'elle a pu créer sur chacun de ses appareils. */
const NOMMES: TypeFiche[] = ['enveloppe', 'recurrent', 'coffre', 'velo', 'proche', 'projet'];
const memes = (a: Champs, b: Champs) => { const c = Object.keys({ ...a, ...b }); return c.every((k) => a[k] === b[k]); };

/** Ouvre une copie et contrôle ses fiches, sans rien écrire. */
async function lireCopie(texte: string, phrase: string) {
  if (texte.length > OCTETS_MAX) throw new ErreurCopie('Ce fichier est trop volumineux pour être une copie de Siloto.');
  let enveloppe;
  try {
    enveloppe = schemaEnveloppe.parse(JSON.parse(texte));
  } catch {
    throw new ErreurCopie("Ce fichier n'est pas une copie de sauvegarde de Siloto.");
  }
  let clair: ArrayBuffer;
  try {
    clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: depuisBase64(enveloppe.iv) }, await cle(phrase, depuisBase64(enveloppe.sel), enveloppe.iterations), depuisBase64(enveloppe.donnees));
  } catch {
    throw new ErreurCopie("Phrase secrète incorrecte, ou fichier abîmé. Rien n'a été modifié.");
  }
  const contenu = schemaContenu.safeParse(JSON.parse(new TextDecoder().decode(clair)));
  if (!contenu.success || contenu.data.fiches.some((f) => !verifierFiche(f.type, f.champs).ok)) {
    throw new ErreurCopie("Cette copie contient des données que cette version de Siloto ne reconnaît pas. Rien n'a été modifié.");
  }
  return contenu.data;
}

/** Relit une copie comme si elle allait être reprise, puis la compare à l'appareil. Rien n'est écrit. */
export async function verifierCopie(b: BaseLocale, texte: string, phrase: string) {
  const c = await lireCopie(texte, phrase), copie = new Map(c.fiches.map((f) => [f.id, f.modifieLe])), livres = new Set((c.livres ?? []).map((l) => l.id)), sorties = new Set(c.fiches.filter((f) => f.type === 'activite').map((f) => f.id)), photos = new Set(c.fiches.filter((f) => f.type === 'photoProjet').map((f) => f.id)), ouvrages = new Set((c.ouvrages ?? []).map((o) => o.cle)), fichiers = new Set((c.fichiers ?? []).map((f) => f.id));
  for (const l of [...(c.ouvrages ?? []), ...(c.livres ?? [])]) if ((await empreinte(depuisBase64(l.donnees))) !== l.empreinte) throw new ErreurCopie("Un livre de cette copie n'est pas identique à son original. Rien n'a été modifié.");
  const parType: Partial<Record<TypeFiche, number>> = {};
  for (const f of c.fiches) if (!f.supprimeLe) parType[f.type] = (parType[f.type] ?? 0) + 1;
  const absents = async (t: { toCollection(): { primaryKeys(): PromiseLike<string[]> } }, la: Set<string>) => (await t.toCollection().primaryKeys()).filter((k) => !la.has(k)).length;
  return {
    creeLe: c.creeLe, parType, corbeille: c.fiches.filter((f) => f.supprimeLe).length, livres: [...livres].filter((id) => !sorties.has(id) && !photos.has(id)).length + ouvrages.size, photos: [...livres].filter((id) => photos.has(id)).length, /** Fichiers GPX et FIT d'origine. */ sorties: [...livres].filter((id) => sorties.has(id)).length, documents: fichiers.size,
    /** Ce que l'appareil a de plus, ou de plus récent, que la copie. */
    manquants: (await b.fiches.filter((f) => { const m = copie.get(f.id); return m === undefined || m < (f.modifieLe ?? ''); }).count()) + (await absents(b.livres, livres)) + (await absents(b.ouvrages, ouvrages)) + (await absents(b.fichiers, fichiers)),
  };
}

/** Réunit la copie et l'appareil. Pour une même fiche, la version modifiée en dernier est gardée. Tout ou rien. */
export async function reprendreCopie(b: BaseLocale, texte: string, phrase: string) {
  const contenu = { data: await lireCopie(texte, phrase) };
  const ids = new Set(contenu.data.fiches.map((f) => f.id));
  // Le contenu d'un document ne change jamais : celui qui est déjà là est le bon.
  const presents = new Set(await b.fichiers.toCollection().primaryKeys());
  const fichiers = (contenu.data.fichiers ?? []).filter((f) => ids.has(f.id) && !presents.has(f.id))
    .map((f) => ({ id: f.id, iterations: f.iterations, sel: depuisBase64(f.sel), iv: depuisBase64(f.iv), donnees: depuisBase64(f.donnees).buffer }));
  // Un livre déjà présent sur l'appareil n'est jamais remplacé. Il reçoit seulement le carnet de questions et l'inventaire qui lui manquent, ou une édition plus récente.
  const livres = new Set(await b.ouvrages.toCollection().primaryKeys());
  const carnets = (contenu.data.ouvrages ?? []).flatMap((o) => { const c = schemaCarnetGarde.safeParse(o.carnet); return c.success && c.data.empreinte === o.empreinte ? [{ cle: o.cle, carnet: c.data }] : []; });
  const inventaires = (contenu.data.ouvrages ?? []).flatMap((o) => { const i = schemaInventaireGarde.safeParse(o.inventaire); return i.success && i.data.empreinte === o.empreinte ? [{ cle: o.cle, inventaire: i.data }] : []; });
  const ouvrages = (contenu.data.ouvrages ?? []).filter((o) => !livres.has(o.cle)).map(({ donnees, index, carnet: _, inventaire: __, ...o }) => { const i = schemaIndex.safeParse(index); return { ...o, octets: depuisBase64(donnees).buffer, ...(i.success ? { index: i.data } : {}) }; });
  for (const o of ouvrages) if ((await empreinte(o.octets)) !== o.empreinte) throw new ErreurCopie("Un livre de cette copie n'est pas identique à son original. Rien n'a été modifié.");
  // De même pour « Ma bibliothèque » : un PDF absent est ajouté, un PDF déjà là reste en place.
  const enPlace = new Set(await b.livres.toCollection().primaryKeys());
  const livresBiblio = (contenu.data.livres ?? []).filter((l) => ids.has(l.id) && !enPlace.has(l.id)).map((l) => ({ id: l.id, empreinte: l.empreinte, octets: depuisBase64(l.donnees).buffer }));
  for (const l of livresBiblio) if ((await empreinte(l.octets)) !== l.empreinte) throw new ErreurCopie("Un livre de cette copie n'est pas identique à son original. Rien n'a été modifié.");
  let ajoutees = 0, remplacees = 0;
  /** Un appareil déjà utilisé garde son propre thème. */
  const neuf = !(await b.meta.get('nom'));
  const cleNom = (f: { type: string; champs: Champs }) => `${f.type}:${String(f.champs.nom).trim().toLowerCase()}`, doubles = new Set<string>();
  await b.transaction('rw', [b.fiches, b.meta, b.fichiers, b.ouvrages, b.livres, b.conflits, ...suivi(b)], async () => {
    const noms = new Set((await b.fiches.where('type').anyOf(NOMMES).toArray()).filter((f) => !f.supprimeLe).map(cleNom));
    for (const f of contenu.data.fiches) {
      const ici = await b.fiches.get(f.id);
      const garder = !!ici && (ici.modifieLe ?? '') >= f.modifieLe;
      if (ici && f.type === 'pageCoran' && ici.type === 'pageCoran' && !ici.supprimeLe && !f.supprimeLe) {
        const champs = garder ? reunirPages(f.champs, ici.champs) : reunirPages(ici.champs, f.champs);
        if (memes(champs, ici.champs)) continue;
        remplacees++;
        await b.fiches.put({ ...ici, champs, modifieLe: garder ? ici.modifieLe! : f.modifieLe });
        await marquer(b, [f.id]);
        continue;
      }
      if (ici && PAR_JOUR.includes(f.type) && ici.type === f.type && !ici.supprimeLe && !f.supprimeLe) {
        const { champs, ecartes } = garder ? reunirJour(f.type, f.champs, ici.champs) : reunirJour(f.type, ici.champs, f.champs);
        // Seule la version avec un compte sait montrer « À vérifier ».
        if (b.synchro) for (const k of ecartes) await b.conflits.put({ id: `${f.id}:${k}`, ficheId: f.id, type: f.type, champ: k, valeurAppareil: ici.champs[k], valeurServeur: f.champs[k] });
        if (memes(champs, ici.champs)) continue;
        remplacees++;
        await b.fiches.put({ ...ici, champs, modifieLe: garder ? ici.modifieLe! : f.modifieLe });
        await marquer(b, [f.id]);
        continue;
      }
      if (garder) continue;
      if (!ici && !f.supprimeLe && NOMMES.includes(f.type) && noms.has(cleNom(f))) doubles.add(String(f.champs.nom).trim());
      if (ici) remplacees++; else ajoutees++;
      await b.fiches.put({ ...f, versions: {}, rev: 0, purgee: false });
      await marquer(b, [f.id]);
    }
    await b.fichiers.bulkPut(fichiers);
    await b.ouvrages.bulkPut(ouvrages);
    await b.livres.bulkPut(livresBiblio);
    for (const { cle, carnet } of carnets) { const o = await b.ouvrages.get(cle); if (o?.empreinte === carnet.empreinte && (o.carnet?.edition ?? 0) < carnet.edition) await b.ouvrages.update(cle, { carnet }); }
    for (const { cle, inventaire } of inventaires) { const o = await b.ouvrages.get(cle); if (o?.empreinte === inventaire.empreinte && (o.inventaire?.edition ?? 0) < inventaire.edition) await b.ouvrages.update(cle, { inventaire }); }
    if (!(await b.meta.get('nom'))) { await b.meta.put({ cle: 'nom', valeur: contenu.data.nom }); await marquer(b, [ID_NOM]); }
    await marquer(b, [...fichiers.map((f) => `fichier:${f.id}`), ...livresBiblio.map((l) => `livre:${l.id}`), ...ouvrages.map((o) => `ouvrage:${o.cle}`), ...carnets.map((c) => `carnet:${c.cle}`), ...inventaires.map((i) => `inventaire:${i.cle}`)]);
  });
  return { ajoutees, remplacees, ...(doubles.size ? { doubles: [...doubles] } : {}), theme: neuf ? contenu.data.theme : undefined };
}

/** Tableau lisible par Excel. `seulement` : ces champs, pour les fiches qui les ont tous. L'apostrophe empêche une saisie d'être prise pour une formule. */
export async function tableau(b: BaseLocale, type: TypeFiche, seulement?: readonly string[]): Promise<string> {
  const fiches = (await b.fiches.where('type').equals(type).toArray()).filter((f) => !seulement || seulement.every((k) => f.champs[k] != null));
  const colonnes = seulement ?? [...new Set(fiches.flatMap((f) => Object.keys(f.champs)))].sort();
  return enCsv(['dansLaCorbeille', ...colonnes], fiches.map((f) => ({ ...f.champs, dansLaCorbeille: !!f.supprimeLe })));
}

function enCsv(colonnes: readonly string[], lignes: Record<string, unknown>[]): string {
  const cellule = (v: unknown) => {
    const t = v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'oui' : 'non') : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return `"${(/^[=+\-@\t\r]/.test(t) && typeof v === 'string' ? `'${t}` : t).replaceAll('"', '""')}"`;
  };
  return '\uFEFF' + [colonnes, ...lignes.map((l) => colonnes.map((k) => l[k]))].map((l) => l.map(cellule).join(';')).join('\r\n');
}
const enEuros = (c: number | null | undefined) => (c == null ? null : (c / 100).toFixed(2).replace('.', ','));
const fichesDe = async <T>(b: BaseLocale, type: TypeFiche) => (await b.fiches.where('type').equals(type).toArray()) as unknown as { id: string; champs: T; supprimeLe: string | null }[];

/** Le carnet entier, chaque don une seule fois. Un don sans montant y garde une case vide. */
export async function tableauDons(b: BaseLocale): Promise<string> {
  const don = await fichesDe<Don>(b, 'don'), mouvement = await fichesDe<Mouvement>(b, 'mouvement');
  const lignes = [false, true].flatMap((jete) => {
    const garde = <T extends { supprimeLe: string | null }>(l: T[]) => l.filter((f) => !!f.supprimeLe === jete);
    // Un don jeté peut encore désigner une dépense gardée : il n'est alors plus compté.
    return carnet({ don: garde(don) as never, mouvement: garde(mouvement) as never }).map((d) => ({ dansLaCorbeille: jete, jour: d.jour, montantEuros: enEuros(d.montantCentimes), genre: d.genre, beneficiaire: d.beneficiaire, commentaire: d.commentaire, dansLesDepenses: !!d.depenseId }));
  });
  return enCsv(['dansLaCorbeille', 'jour', 'montantEuros', 'genre', 'beneficiaire', 'commentaire', 'dansLesDepenses'], lignes);
}

/** Toutes les opérations, puis les dons notés seulement dans le carnet. Un don déjà compté comme dépense complète sa ligne au lieu d'en ajouter une. */
export async function tableauFinances(b: BaseLocale): Promise<string> {
  const mouvements = await fichesDe<Mouvement>(b, 'mouvement'), dons = await fichesDe<Don>(b, 'don'), presents = mouvements.filter((m) => !m.supprimeLe), liens = remboursementsPar(presents), nom = new Map(mouvements.map((m) => [m.id, m.champs.libelle ?? m.champs.categorie ?? m.champs.jour]));
  const notes = carnet({ don: dons.filter((d) => !d.supprimeLe) as never, mouvement: presents as never }), parDepense = new Map(notes.filter((d) => d.depenseId).map((d) => [d.depenseId, d]));
  const operations = mouvements.map((m) => {
    const c = m.champs, d = m.supprimeLe ? undefined : parDepense.get(m.id), cout = !m.supprimeLe && c.sens === 'depense' ? coutAchat(m, liens.get(m.id)) : null;
    return { ...c, dansLaCorbeille: !!m.supprimeLe, montantEuros: enEuros(c.montantCentimes), rembourseEuros: cout?.nombre ? enEuros(cout.rembourse) : null, coutNetEuros: enEuros(cout?.net), achatRembourse: c.rembourseId ? nom.get(c.rembourseId) : null, don: d?.genre ?? c.don ?? (d ? 'autre' : null), beneficiaire: d?.beneficiaire, commentaire: c.commentaire ?? d?.commentaire };
  });
  const carnetSeul = [...notes.filter((d) => !d.depenseId).map((d) => ({ d, jete: false })), ...carnet({ don: dons.filter((d) => d.supprimeLe) as never }).map((d) => ({ d, jete: true }))].map(({ d, jete }) => ({ dansLaCorbeille: jete, sens: 'don hors dépenses', jour: d.jour, montantCentimes: d.montantCentimes, montantEuros: enEuros(d.montantCentimes), don: d.genre, beneficiaire: d.beneficiaire, commentaire: d.commentaire, creeLe: d.creeLe }));
  const tetes = ['dansLaCorbeille', 'jour', 'sens', 'libelle', 'montantEuros', 'rembourseEuros', 'coutNetEuros', 'achatRembourse', 'don', 'beneficiaire', 'commentaire'], lignes: Record<string, unknown>[] = [...operations, ...carnetSeul];
  return enCsv([...tetes, ...[...new Set(lignes.flatMap(Object.keys))].filter((k) => !tetes.includes(k)).sort()], lignes);
}

/** L'application Android demande où ranger le fichier, puis le reçoit par morceaux : une copie avec des livres peut être lourde. */
async function enregistrerAndroid(f: File) {
  try { await demanderAndroid('enregistrer', { nom: f.name, type: f.type.split(';')[0]! }); } catch { throw new ErreurCopie("Enregistrement annulé : aucune copie n'a été enregistrée."); }
  const MORCEAU = 384 * 1024;
  try {
    for (let i = 0; i < f.size; i += MORCEAU) await demanderAndroid('morceau', { donnees: versBase64(new Uint8Array(await f.slice(i, i + MORCEAU).arrayBuffer())) });
    await demanderAndroid('morceau', { fin: 'oui' });
  } catch { throw new ErreurCopie("Le fichier n'a pas pu être écrit en entier. Ne le gardez pas, et recommencez."); }
}

/** Sur téléphone, propose le partage (Fichiers, Drive…) quand il accepte ce fichier. Sinon, téléchargement. */
export async function remettre(nom: string, contenu: BlobPart, type: string) {
  const fichier = new File([contenu], nom, { type });
  if (dansAndroid()) return enregistrerAndroid(fichier);
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [fichier] })) {
    try {
      return await navigator.share({ files: [fichier] });
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') throw new ErreurCopie("Partage annulé : aucune copie n'a été enregistrée.");
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(fichier);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
