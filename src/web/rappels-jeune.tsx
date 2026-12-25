import { useEffect } from 'react';
import { ID_REGLAGE_JEUNE, suggestion, type Suggestion } from '../partage/jeunes.ts';
import { idJeune } from '../partage/rappels.ts';
import type { RappelJeune, ReglageJeune } from '../partage/types-fiches.ts';
import { local } from './base-locale.ts';
import { useMaintenant, visibles } from './composants.tsx';
import { useFiches } from './etat.ts';
import { noterMontre } from './rappels-cle.ts';
import { aMontrerIci } from './rappels-fermes.ts';

export type Autorisation = NotificationPermission | 'absente';
/** Sur iPhone et iPad, les notifications n'existent qu'une fois Siloto ajouté à l'écran d'accueil. */
export const autorisation = (): Autorisation => ('Notification' in window && 'serviceWorker' in navigator ? Notification.permission : 'absente');

/** Affiche une notification sur cet appareil, qui ouvre `adresse`. Aucun serveur : Siloto doit être ouvert. Faux si elle n'a pas pu partir. */
export async function notifier(texte: string, etiquette: string, adresse = 'religion/jeunes'): Promise<boolean> {
  if (autorisation() !== 'granted') return false;
  try {
    const sw = await navigator.serviceWorker.getRegistration();
    if (!sw?.active) return false;
    await sw.showNotification('Siloto', { body: texte, tag: etiquette, lang: 'fr', data: { adresse }, icon: `${import.meta.env.BASE_URL}icone-192.png` });
    return true;
  } catch {
    return false;
  }
}

/** Le même rappel peut aussi arriver du serveur, Siloto fermé ou non. Faux s'il n'est pas encore à marquer comme montré. */
export async function notifierUneFois(id: string, texte: string, etiquette: string, adresse?: string): Promise<boolean> {
  const ici = await aMontrerIci(id);
  if (ici !== 'oui') return ici === 'deja';
  if (!(await notifier(texte, etiquette, adresse))) return false;
  await noterMontre(id).catch(() => {});
  return true;
}

export const useReglageJeune = () => visibles<ReglageJeune>(useFiches('reglageJeune')).find((x) => x.id === ID_REGLAGE_JEUNE)?.champs;

/** `undefined` tant que la base n'a pas répondu. */
export const usePonctuels = () => { const f = useFiches('rappelJeune'); return f && visibles<RappelJeune>(f).map((x) => x.champs); };

const CLE = 'rappelJeune', CLE_PONCTUEL = 'rappelJeunePonctuel';
/** Une seule notification par soir, même avec plusieurs onglets ouverts. Un rappel ponctuel dont l'heure change peut revenir. */
async function proposer({ cle, jour, heure, texte }: Suggestion) {
  const ponctuel = cle === 'ponctuel', marque = ponctuel ? CLE_PONCTUEL : CLE, valeur = ponctuel ? `${jour} ${heure}` : jour;
  // Un seul onglet à la fois. Le soir n'est marqué qu'après un envoi réussi : un échec est retenté au prochain passage.
  await navigator.locks.request('siloto-rappel-jeune', async () => {
    const deja = [(await local.meta.get(marque))?.valeur, ...(ponctuel ? [] : [String((await local.meta.get(CLE_PONCTUEL))?.valeur ?? '').slice(0, 10)])];
    if (!deja.includes(valeur) && await notifierUneFois(idJeune({ jour, heure }), texte, 'jeune')) await local.meta.put({ cle: marque, valeur });
  });
}

/** Veille tant que Siloto est ouvert, quel que soit l'écran. N'affiche rien. */
export function RappelsJeune() {
  const fiches = useFiches('reglageJeune'), ponctuels = usePonctuels(), reglage = useReglageJeune(), maintenant = useMaintenant();
  // Les deux lectures d'abord : sinon, la suggestion habituelle partirait avant le rappel choisi pour ce soir.
  const s = fiches && ponctuels ? suggestion(reglage, maintenant, ponctuels) : null, permis = autorisation() === 'granted';
  useEffect(() => { if (permis && s) void proposer(s).catch(() => {}); });
  return null;
}
