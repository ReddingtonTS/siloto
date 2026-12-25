import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { alertes } from '../partage/famille.ts';
import { jourDe } from '../partage/salat.ts';
import type { Evenement, Suivi } from '../partage/types-fiches.ts';
import { local } from './base-locale.ts';
import { useMaintenant, visibles } from './composants.tsx';
import { idFamille } from '../partage/rappels.ts';
import { useFiches } from './etat.ts';
import { PROTEGEE } from './mode.ts';
import { FAMILLE_COUPEE as COUPEES, revoirRappels } from './rappels-fermes.ts';
import { autorisation, notifierUneFois } from './rappels-jeune.tsx';

const CLE = 'rappelsFamille';
/** Choix propre à cet appareil. `undefined` tant que la base n'a pas répondu. */
export const useNotificationsFamille = () => useLiveQuery(async () => (await local.meta.get(COUPEES))?.valeur !== true, []);
export async function reglerNotifications(actives: boolean) {
  await local.meta.put({ cle: COUPEES, valeur: !actives });
  // Le choix vaut aussi pour les rappels reçus Siloto fermé. Sans réseau, il partira à la prochaine synchronisation.
  if (PROTEGEE) await revoirRappels().catch(() => {});
}

/** Veille tant que Siloto est ouvert. Chaque rappel choisi est proposé une seule fois par appareil, sans relance. */
export function RappelsFamille() {
  const evenements = useFiches('evenement'), suivis = useFiches('suivi'), actives = useNotificationsFamille(), maintenant = useMaintenant(), permis = autorisation() === 'granted';
  const l = evenements && suivis && actives && permis ? alertes(visibles<Evenement>(evenements), visibles<Suivi>(suivis), maintenant, jourDe(maintenant)) : [];
  useEffect(() => {
    if (l.length) void navigator.locks.request('siloto-rappels-famille', async () => {
      let deja = ((await local.meta.get(CLE))?.valeur ?? []) as string[];
      for (const a of l) if (!deja.includes(a.cle) && await notifierUneFois(idFamille(a.cle), a.texte, idFamille(a.cle), 'famille')) await local.meta.put({ cle: CLE, valeur: deja = [...deja, a.cle].slice(-200) });
    }).catch(() => {});
  });
  return null;
}
