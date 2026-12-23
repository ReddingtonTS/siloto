import { useSyncExternalStore } from 'react';
import type { BaseLocale, FichierChiffre } from '../base-locale.ts';
import { cle, ErreurCopie } from './sauvegarde.ts';

/**
 * Lecture des documents conservés : rien ne s'y ajoute plus. Chaque fichier est chiffré sur l'appareil. La phrase n'est jamais enregistrée :
 * la clé reste en mémoire quelques minutes, puis disparaît.
 */
const DELAI = 5 * 60_000;

interface Cle { cle: CryptoKey; sel: Uint8Array<ArrayBuffer>; iterations: number }
let cles = new Map<string, Cle>();
let minuteur: ReturnType<typeof setTimeout> | undefined, limite = 0, version = 0;
const abonnes = new Set<() => void>();
const prevenir = () => { version++; abonnes.forEach((f) => f()); };
const nomDe = (f: { sel: Uint8Array; iterations: number }) => `${f.iterations}:${f.sel.join('.')}`;
const cadre = (id: string) => new TextEncoder().encode(id);

export function verrouiller() {
  clearTimeout(minuteur);
  cles = new Map();
  prevenir();
}
/** Repousse la fermeture à chaque usage. */
function prolonger() {
  limite = Date.now() + DELAI;
  clearTimeout(minuteur);
  minuteur = setTimeout(verrouiller, DELAI);
}
// Un téléphone en veille suspend les minuteurs : la limite est revérifiée au retour.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (cles.size && Date.now() > limite) verrouiller(); });

export const useCoffreOuvert = () => { useSyncExternalStore((f) => (abonnes.add(f), () => abonnes.delete(f)), () => version); return cles.size > 0; };

const dechiffrer = async (f: FichierChiffre, k: CryptoKey) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: f.iv, additionalData: cadre(f.id) }, k, f.donnees);

/** Ouvre tous les fichiers que cette phrase protège. */
export async function ouvrirCoffre(b: BaseLocale, phrase: string) {
  const fichiers = await b.fichiers.toArray();
  const groupes = new Map(fichiers.map((f) => [nomDe(f), f]));
  const trouvees = new Map(cles);
  for (const [nom, f] of groupes) {
    if (trouvees.has(nom)) continue;
    const k = await cle(phrase, f.sel, f.iterations);
    try { await dechiffrer(f, k); } catch { continue; }
    trouvees.set(nom, { cle: k, sel: f.sel, iterations: f.iterations });
  }
  if (trouvees.size === cles.size) throw new ErreurCopie('Cette phrase n’ouvre aucun document de cet appareil.');
  cles = trouvees;
  prolonger();
  prevenir();
}

export async function sortir(b: BaseLocale, id: string): Promise<ArrayBuffer> {
  const f = await b.fichiers.get(id);
  if (!f) throw new ErreurCopie('Le fichier de ce document n’est pas sur cet appareil.');
  const c = cles.get(nomDe(f));
  if (!c) throw new ErreurCopie('Ce document est protégé par une autre phrase. Saisissez-la pour l’ouvrir.');
  prolonger();
  try { return await dechiffrer(f, c.cle); } catch { throw new ErreurCopie('Ce fichier est abîmé. Reprenez-le depuis une copie de sauvegarde.'); }
}
