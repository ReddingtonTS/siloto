import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useSyncExternalStore } from 'react';
import type { ReponseSynchro } from '../partage/protocole.ts';
import { TYPES_FICHES, type Champs, type TypeFiche } from '../partage/types-fiches.ts';
import { ErreurReseau, ErreurServeur, envoyer, lire } from './api.ts';
import { enregistrer, lireFiches, lireMeta, local, viderAppareil, type Fiche } from './base-locale.ts';
import { SansCle, synchroniserCompte, VersionAncienne, type Transport } from './compte/synchro.ts';
import { PROTEGEE, SANS_COMPTE } from './mode.ts';
import { rapprocherRappels } from './rappels-fermes.ts';
import { ecrire, purger } from './sans-compte/fiches.ts';
import { synchroniser } from './synchro.ts';

export { SANS_COMPTE };

type Situation = 'a_jour' | 'en_cours' | 'hors_ligne' | 'erreur';
let situation: Situation = 'a_jour';
const abonnes = new Set<() => void>();
function definir(s: Situation) {
  situation = s;
  abonnes.forEach((f) => f());
}
export const useSituation = () => useSyncExternalStore((f) => (abonnes.add(f), () => abonnes.delete(f)), () => situation);

let surDeconnexion = () => {}, surCle = () => {};

/** Pourquoi la synchronisation du compte s'est arrêtée, quand la personne peut y faire quelque chose. */
let motif = '';
export const useMotif = () => useSyncExternalStore((f) => (abonnes.add(f), () => abonnes.delete(f)), () => motif);

const porte: Transport = {
  echanger: (d) => envoyer('/synchro', d),
  envoyerMorceau: async (cle, contenu) => void (await envoyer('/morceaux', { cle, contenu })),
  lireMorceau: async (cle) => (await lire<{ contenu: string }>(`/morceaux/${cle}`)).contenu,
  retirerMorceaux: async (cles) => void (await envoyer('/morceaux/retirer', { cles })),
};
async function synchroniserProtegee() {
  definir('en_cours');
  try {
    await synchroniserCompte(local, porte);
    motif = '';
    definir('a_jour');
    // À part : un service de notification en panne n'arrête pas la synchronisation.
    await rapprocherRappels().catch(() => {});
  } catch (e) {
    motif = e instanceof VersionAncienne ? 'Un autre appareil utilise une version plus récente de Siloto. Fermez puis rouvrez Siloto ici.' : e instanceof ErreurServeur && e.code === 'plein' ? e.message : '';
    if (e instanceof ErreurServeur && e.statut === 401) surDeconnexion();
    if (e instanceof SansCle || (e instanceof ErreurServeur && e.code === 'autre_trousseau')) surCle();
    definir(e instanceof ErreurReseau ? 'hors_ligne' : 'erreur');
  }
}

export async function lancerSynchro() {
  if (SANS_COMPTE && !PROTEGEE) return;
  const faire = PROTEGEE ? synchroniserProtegee : async () => {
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
  await (SANS_COMPTE ? ecrire : enregistrer)(local, type, id, action, champs);
  if (SANS_COMPTE && !PROTEGEE) return;
  clearTimeout(attente);
  attente = setTimeout(() => void lancerSynchro(), PROTEGEE ? 100 : 400);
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

export function useSynchroAutomatique(deconnecte: () => void, relier = () => {}) {
  useEffect(() => {
    void navigator.storage?.persist?.();
    if (SANS_COMPTE) void purger(local);
    if (SANS_COMPTE && !PROTEGEE) return;
    surDeconnexion = deconnecte;
    surCle = relier;
    const lancer = () => { if (document.visibilityState === 'visible') void lancerSynchro(); };
    lancer();
    // Une minute : assez vif entre deux appareils, et la base distante peut s'endormir dès que Siloto n'est plus affiché.
    const m = setInterval(lancer, PROTEGEE ? 20_000 : 60_000);
    addEventListener('online', lancer);
    // En quittant l'écran aussi : ce qui vient d'être saisi ne doit pas attendre la prochaine ouverture.
    const bascule = () => { if (PROTEGEE) void lancerSynchro(); else lancer(); };
    document.addEventListener('visibilitychange', bascule);
    return () => {
      clearInterval(m);
      removeEventListener('online', lancer);
      document.removeEventListener('visibilitychange', bascule);
    };
  }, [deconnecte, relier]);
}

export const useFiches = (type: TypeFiche) => useLiveQuery(() => lireFiches(local, type), [type]);
/** Toutes les fiches présentes, pour les écrans qui réunissent plusieurs modules. */
export const useToutes = () => useLiveQuery(async () => Object.fromEntries(await Promise.all(TYPES_FICHES.map(async (t) => [t, (await lireFiches(local, t)).filter((f) => !f.supprimee)] as const))) as Record<TypeFiche, Fiche[]>, []);
/** `undefined` tant que l'appareil n'a pas répondu : « tout est synchronisé » ne s'annonce pas avant de le savoir. */
export const useEnAttente = () => useLiveQuery(async () => {
  if (!local.synchro) return local.file.count();
  // Avant le premier échange, rien n'est encore parti.
  return (await lireMeta(local, 'curseur')) === undefined ? local.fiches.count() : local.synchro.where('sale').equals(1).count();
}, []);
export const useConflits = () => useLiveQuery(() => local.conflits.toArray(), []) ?? [];
