import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useSyncExternalStore } from 'react';
import type { ReponseSynchro } from '../partage/protocole.ts';
import { TYPES_FICHES, type Champs, type TypeFiche } from '../partage/types-fiches.ts';
import { ErreurReseau, ErreurServeur, envoyer } from './api.ts';
import { enregistrer, lireFiches, local, viderAppareil, type Fiche } from './base-locale.ts';
import { ecrire, purger } from './sans-compte/fiches.ts';
import { synchroniser } from './synchro.ts';

/** Version sans compte ni serveur, choisie à la construction (« npm run build:sans-compte »). */
export const SANS_COMPTE = import.meta.env.MODE === 'sans-compte';

type Situation = 'a_jour' | 'en_cours' | 'hors_ligne' | 'erreur';
let situation: Situation = 'a_jour';
const abonnes = new Set<() => void>();
function definir(s: Situation) {
  situation = s;
  abonnes.forEach((f) => f());
}
export const useSituation = () => useSyncExternalStore((f) => (abonnes.add(f), () => abonnes.delete(f)), () => situation);

let surDeconnexion = () => {};

export async function lancerSynchro() {
  const faire = async () => {
    definir('en_cours');
    try {
      await synchroniser(local, (d) => envoyer<ReponseSynchro>('/synchro', d));
      definir('a_jour');
    } catch (e) {
      if (e instanceof ErreurServeur && e.statut === 401) {
        // Appareil déconnecté à distance : les données lisibles quittent l'appareil, pas les saisies en attente.
        await viderAppareil(local, false);
        surDeconnexion();
      }
      definir(e instanceof ErreurReseau ? 'hors_ligne' : 'erreur');
    }
  };
  // Un seul échange à la fois, même avec plusieurs onglets.
  await navigator.locks.request('siloto-synchro', faire);
}

let attente: ReturnType<typeof setTimeout> | undefined;
export async function saisir(type: TypeFiche, id: string, action: 'modifier' | 'supprimer' | 'restaurer', champs?: Champs) {
  if (SANS_COMPTE) return ecrire(local, type, id, action, champs);
  await enregistrer(local, type, id, action, champs);
  clearTimeout(attente);
  attente = setTimeout(() => void lancerSynchro(), 400);
}

/** Change une fiche d'après son contenu enregistré, et non d'après l'écran, qui peut avoir un instant de retard. `null` : rien à changer. */
let tour: Promise<unknown> = Promise.resolve();
export function changer(type: TypeFiche, id: string, calculer: (actuel: Champs) => Champs | null) {
  const suite = tour.then(async () => {
    const f = (await lireFiches(local, type)).find((x) => x.id === id);
    const champs = calculer(f?.champs ?? {});
    if (champs) await saisir(type, id, 'modifier', champs);
  });
  tour = suite.catch(() => {});
  return suite;
}

export function useSynchroAutomatique(deconnecte: () => void) {
  useEffect(() => {
    void navigator.storage?.persist?.();
    if (SANS_COMPTE) return void purger(local);
    surDeconnexion = deconnecte;
    const lancer = () => { if (document.visibilityState === 'visible') void lancerSynchro(); };
    lancer();
    // Une minute : assez vif entre deux appareils, et la base distante peut s'endormir dès que Siloto n'est plus affiché.
    const m = setInterval(lancer, 60_000);
    addEventListener('online', lancer);
    document.addEventListener('visibilitychange', lancer);
    return () => {
      clearInterval(m);
      removeEventListener('online', lancer);
      document.removeEventListener('visibilitychange', lancer);
    };
  }, [deconnecte]);
}

export const useFiches = (type: TypeFiche) => useLiveQuery(() => lireFiches(local, type), [type]);
/** Toutes les fiches présentes, pour les écrans qui réunissent plusieurs modules. */
export const useToutes = () => useLiveQuery(async () => Object.fromEntries(await Promise.all(TYPES_FICHES.map(async (t) => [t, (await lireFiches(local, t)).filter((f) => !f.supprimee)] as const))) as Record<TypeFiche, Fiche[]>, []);
export const useEnAttente = () => useLiveQuery(() => local.file.count(), []) ?? 0;
export const useConflits = () => useLiveQuery(() => local.conflits.toArray(), []) ?? [];
