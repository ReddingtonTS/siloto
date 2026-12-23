import { useEffect } from 'react';
import { ID_REGLAGE_JEUNE, suggestion } from '../partage/jeunes.ts';
import type { ReglageJeune } from '../partage/types-fiches.ts';
import { local } from './base-locale.ts';
import { useMaintenant, visibles } from './composants.tsx';
import { useFiches } from './etat.ts';

export type Autorisation = NotificationPermission | 'absente';
/** Sur iPhone et iPad, les notifications n'existent qu'une fois Siloto ajouté à l'écran d'accueil. */
export const autorisation = (): Autorisation => ('Notification' in window && 'serviceWorker' in navigator ? Notification.permission : 'absente');

/** Affiche une notification sur cet appareil. Aucun serveur : Siloto doit être ouvert. Faux si elle n'a pas pu partir. */
export async function notifier(texte: string, etiquette: string): Promise<boolean> {
  if (autorisation() !== 'granted') return false;
  try {
    const sw = await navigator.serviceWorker.getRegistration();
    if (!sw?.active) return false;
    await sw.showNotification('Siloto', { body: texte, tag: etiquette, lang: 'fr', icon: `${import.meta.env.BASE_URL}icone-192.png` });
    return true;
  } catch {
    return false;
  }
}

export const useReglageJeune = () => visibles<ReglageJeune>(useFiches('reglageJeune')).find((x) => x.id === ID_REGLAGE_JEUNE)?.champs;

const CLE = 'rappelJeune';
/** Une seule notification par soir, même avec plusieurs onglets ouverts. */
async function proposer(jour: string, texte: string) {
  const libre = await local.transaction('rw', local.meta, async () => {
    if ((await local.meta.get(CLE))?.valeur === jour) return false;
    await local.meta.put({ cle: CLE, valeur: jour });
    return true;
  });
  if (libre && !(await notifier(texte, 'jeune'))) await local.meta.delete(CLE);
}

/** Veille tant que Siloto est ouvert, quel que soit l'écran. N'affiche rien. */
export function RappelsJeune() {
  const s = suggestion(useReglageJeune(), useMaintenant()), jour = s?.jour, texte = s?.texte, permis = autorisation() === 'granted';
  useEffect(() => { if (permis && jour && texte) void proposer(jour, texte); }, [permis, jour, texte]);
  return null;
}
