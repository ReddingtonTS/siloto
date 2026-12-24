import Dexie, { type EntityTable, type Table } from 'dexie';
import type { Inventaire } from '../partage/inventaire.ts';
import type { IndexOuvrage } from '../partage/ouvrage.ts';
import type { Carnet } from '../partage/revisions.ts';
import type { FicheServeur, Operation } from '../partage/protocole.ts';
import type { Champs, TypeFiche } from '../partage/types-fiches.ts';
import { PROTEGEE } from './mode.ts';
import { chiffrement } from './verrou/chiffrement.ts';

export interface OperationLocale extends Operation {
  ordre: number;
  /** Une opération peut-être déjà reçue par le serveur ne change plus : elle sera renvoyée à l'identique. */
  envoyee: 0 | 1;
}

export interface Conflit {
  id: string;
  ficheId: string;
  type: TypeFiche;
  champ: string | null;
  valeurAppareil: unknown;
  valeurServeur: unknown;
  /** Présente quand le serveur a refusé toute la saisie. */
  raison?: string;
}

export interface Fiche {
  id: string;
  type: TypeFiche;
  champs: Champs;
  supprimee: boolean;
  enAttente: boolean;
}

/** Sans serveur, la date sert à garder la version la plus récente quand on reprend une copie. */
export type FicheLocale = FicheServeur & { modifieLe?: string };

/** Fichier d'un document, chiffré avec la phrase du coffre-fort. L'identifiant est celui de la fiche. */
export interface FichierChiffre { id: string; sel: Uint8Array<ArrayBuffer>; iterations: number; iv: Uint8Array<ArrayBuffer>; donnees: ArrayBuffer }

/** Un livre importé : ses octets d'origine, jamais modifiés, et l'index qui en est tiré. L'index peut toujours être refait à partir des octets. */
export interface OuvrageLocal { cle: string; titre: string; nomFichier: string; /** SHA-256 des octets. */ empreinte: string; octets: ArrayBuffer; ajouteLe: string; index?: IndexOuvrage; /** Questions de révision, importées à part. */ carnet?: Carnet & { ajouteLe: string }; /** Contenu classé par notion, importé à part. */ inventaire?: Inventaire & { ajouteLe: string } }

/** Le PDF d'un ouvrage de « Ma bibliothèque », le fichier GPX ou FIT compressé d'une sortie, ou la photo d'un projet : jamais modifié. L'identifiant est celui de sa fiche, `livre`, `activite` ou `photoProjet`. */
export interface LivreLocal { id: string; /** SHA-256 des octets. */ empreinte: string; octets: ArrayBuffer }
/** Ce qui se tire du PDF pour l'afficher sans l'ouvrir. Refait à partir du livre s'il manque : il n'est donc pas dans les copies. */
export interface ApercuLivre { id: string; /** Largeur et hauteur de chaque page. */ formats: [number, number][]; /** Faux quand toutes les pages sont des images. */ texte: boolean; /** Première page, en JPEG. Absente si elle est vide ou illisible. */ couverture?: ArrayBuffer }

/** Version protégée : où en est chaque élément par rapport au compte en ligne (`compte/`). */
export interface Suivi { id: string; /** 1 : à envoyer. 2 : un livre ou un document à recevoir. */ sale: 0 | 1 | 2; /** Change à chaque saisie : un envoi parti avant n'efface pas une saisie faite pendant. */ marque: number; /** Dernière version connue en ligne, 0 si aucune. */ rev: number; /** Son contenu, pour savoir qui a changé quoi. */ base?: unknown; /** Dernier contenu envoyé sans réponse reçue : s'il revient, c'est le nôtre. */ parti?: unknown }

export class BaseLocale extends Dexie {
  synchro?: EntityTable<Suivi, 'id'>;
  fiches!: EntityTable<FicheLocale, 'id'>;
  file!: EntityTable<OperationLocale, 'ordre'>;
  conflits!: EntityTable<Conflit, 'id'>;
  fichiers!: EntityTable<FichierChiffre, 'id'>;
  ouvrages!: EntityTable<OuvrageLocal, 'cle'>;
  livres!: EntityTable<LivreLocal, 'id'>;
  apercus!: EntityTable<ApercuLivre, 'id'>;
  meta!: Table<{ cle: string; valeur: unknown }, string>;

  constructor(nom = 'siloto', protegee = PROTEGEE) {
    // Sans le cache de lecture de Dexie : une page ouverte juste après une saisie y retrouvait parfois l'ancienne valeur, et la gardait.
    super(nom, { cache: 'disabled' });
    this.version(1).stores({ fiches: 'id, type', file: '++ordre, ficheId, opId', conflits: 'id, ficheId', meta: 'cle' });
    this.version(2).stores({ fichiers: 'id' });
    this.version(3).stores({ ouvrages: 'cle' });
    this.version(4).stores({ livres: 'id', apercus: 'id' });
    if (protegee) {
      this.version(5).stores({ synchro: 'id, sale' });
      this.use(chiffrement);
    }
  }
}

export const local = new BaseLocale();

export async function lireMeta<T>(b: BaseLocale, cle: string): Promise<T | undefined> {
  return (await b.meta.get(cle))?.valeur as T | undefined;
}

/** Ce que voit la personne : le dernier état du serveur, plus ses saisies pas encore envoyées. */
export async function lireFiches(b: BaseLocale, type: TypeFiche): Promise<Fiche[]> {
  const [serveur, file] = await Promise.all([b.fiches.where('type').equals(type).toArray(), b.file.orderBy('ordre').toArray()]);
  const vues = new Map<string, Fiche>(serveur.map((f) => [f.id, { id: f.id, type, champs: f.champs, supprimee: !!f.supprimeLe, enAttente: false }]));
  for (const op of file) {
    if (op.type !== type) continue;
    const v = vues.get(op.ficheId) ?? { id: op.ficheId, type, champs: {}, supprimee: false, enAttente: true };
    vues.set(op.ficheId, {
      ...v, enAttente: true, champs: { ...v.champs, ...op.champs },
      supprimee: op.action === 'supprimer' ? true : op.action === 'restaurer' ? false : v.supprimee,
    });
  }
  return [...vues.values()];
}

/** Enregistre une saisie sur l'appareil. Elle est visible aussitôt et partira à la prochaine synchronisation. */
export async function enregistrer(b: BaseLocale, type: TypeFiche, ficheId: string, action: Operation['action'], champs: Champs = {}) {
  await b.transaction('rw', b.fiches, b.file, async () => {
    const versions = (await b.fiches.get(ficheId))?.versions ?? {};
    const derniere = (await b.file.where('ficheId').equals(ficheId).sortBy('ordre')).at(-1);
    const base = Object.fromEntries(Object.keys(champs).map((k) => [k, versions[k] ?? 0]));
    if (action === 'modifier' && derniere?.action === 'modifier' && !derniere.envoyee) {
      await b.file.update(derniere.ordre, { champs: { ...derniere.champs, ...champs }, base: { ...base, ...derniere.base } });
      return;
    }
    await b.file.add({ opId: crypto.randomUUID(), ficheId, type, action, champs, base, envoyee: 0 });
  });
}

/** Retire les données lisibles de l'appareil. Les saisies non envoyées ne partent que sur demande. */
export async function viderAppareil(b: BaseLocale, avecSaisies: boolean) {
  await b.transaction('rw', [b.fiches, b.file, b.conflits, b.meta, b.fichiers, b.ouvrages, b.livres, b.apercus, ...(b.synchro ? [b.synchro] : [])], async () => {
    // L'époque reste tant qu'il y a des saisies : elle dira si le serveur a été restauré entre-temps.
    // Vider l'appareil n'efface rien ailleurs : son suivi part avec le reste.
    await b.synchro?.clear();
    await Promise.all([b.fiches.clear(), b.fichiers.clear(), b.ouvrages.clear(), b.livres.clear(), b.apercus.clear(), avecSaisies ? b.meta.clear() : b.meta.where('cle').notEqual('epoque').delete()]);
    if (avecSaisies) await Promise.all([b.file.clear(), b.conflits.clear()]);
  });
  // Les pages du Coran gardées hors ligne libèrent aussi leur place.
  if (avecSaisies && 'caches' in globalThis) await caches.delete('siloto-coran').catch(() => false);
}
