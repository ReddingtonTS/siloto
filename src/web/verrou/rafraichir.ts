import type { BaseLocale } from '../base-locale.ts';
import { cleOuverte, donnerCle } from './chiffrement.ts';
import { aUnVerrou } from './verrou.ts';

/**
 * Un simple rafraîchissement ne redemande pas la phrase. La clé passe par la mémoire du service worker (`relais-sw.js`), jamais par le disque.
 * Le billet, propre à l'onglet, empêche un autre onglet de la reprendre. Au moindre doute, la phrase est demandée.
 */
const BILLET = 'siloto-rafraichissement', ATTENTE = 1_500;
let retenue = false;
/** À appeler avant de verrouiller ou de déconnecter : la clé ne sera pas confiée. */
export const nePasConfier = () => { retenue = true; };
/** Recharger la page efface la clé et tout ce qui était affiché. */
export const verrouiller = () => { nePasConfier(); location.reload(); };

/** Tant que Siloto est ouvert, confie la clé au moment où la page s'en va. */
export function confierAuDepart() {
  if (!('serviceWorker' in navigator)) return () => {};
  let inscription: ServiceWorkerRegistration | undefined;
  void navigator.serviceWorker.ready.then((r) => { inscription = r; });
  const partir = () => {
    const cle = cleOuverte(), sw = inscription?.active;
    if (retenue || !cle || !sw) return;
    const billet = crypto.randomUUID();
    sessionStorage.setItem(BILLET, billet);
    sw.postMessage({ type: 'verrou:confier', billet, cle });
  };
  addEventListener('pagehide', partir);
  return () => removeEventListener('pagehide', partir);
}

async function demander(): Promise<unknown> {
  const billet = sessionStorage.getItem(BILLET);
  sessionStorage.removeItem(BILLET);
  const [n] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (!billet || n?.type !== 'reload' || !('serviceWorker' in navigator)) return null;
  const sw = (await navigator.serviceWorker.getRegistration())?.active;
  if (!sw) return null;
  const canal = new MessageChannel();
  return new Promise((rendre) => {
    canal.port1.onmessage = (e) => rendre(e.data);
    setTimeout(() => rendre(null), ATTENTE);
    sw.postMessage({ type: 'verrou:reprendre', billet }, [canal.port2]);
  });
}
let reprise: Promise<unknown> | undefined;
/** Reprend la clé juste après un rafraîchissement, une seule fois par page. Elle n'ouvre rien : voir `rouvrir`. */
export const reprendreCle = () => (reprise ??= demander().catch(() => null));

/** Vrai si la clé ouvre bien les données de cet appareil. Sinon, tout reste verrouillé. */
export async function rouvrir(b: BaseLocale, cle: unknown): Promise<boolean> {
  if (!(cle instanceof Uint8Array) || cle.length !== 32 || !(await aUnVerrou(b))) return false;
  donnerCle(cle);
  try {
    await b.meta.toArray();
    await b.fiches.limit(1).toArray();
    return true;
  } catch {
    donnerCle(null);
    return false;
  }
}
