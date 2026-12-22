import { useSyncExternalStore } from 'react';
import type { Champs } from '../../partage/types-fiches.ts';
import type { BaseLocale, FichierChiffre } from '../base-locale.ts';
import { ecrire } from './fiches.ts';
import { cle, ErreurCopie, ITERATIONS } from './sauvegarde.ts';

/**
 * Coffre-fort des documents. Chaque fichier est chiffré sur l'appareil. La phrase n'est jamais enregistrée :
 * la clé reste en mémoire quelques minutes, puis disparaît.
 */
export const FICHIER_MAX = 10_000_000;
export const COFFRE_MAX = 40_000_000;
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
export const lisible = (f: Pick<FichierChiffre, 'sel' | 'iterations'>) => cles.has(nomDe(f));

const dechiffrer = async (f: FichierChiffre, k: CryptoKey) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: f.iv, additionalData: cadre(f.id) }, k, f.donnees);

/** Ouvre tous les fichiers que cette phrase protège. Un coffre vide accepte la phrase comme nouvelle. */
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
  if (!groupes.size) {
    const sel = crypto.getRandomValues(new Uint8Array(16));
    trouvees.set(nomDe({ sel, iterations: ITERATIONS }), { cle: await cle(phrase, sel, ITERATIONS), sel, iterations: ITERATIONS });
  }
  if (trouvees.size === cles.size) throw new ErreurCopie('Cette phrase n’ouvre aucun document de cet appareil.');
  cles = trouvees;
  prolonger();
  prevenir();
}

export async function ranger(b: BaseLocale, id: string, fichier: File, champs: Champs) {
  const c = [...cles.values()][0];
  if (!c) throw new ErreurCopie('Le coffre-fort s’est refermé. Ouvrez-le de nouveau.');
  if (!fichier.size) throw new ErreurCopie('Ce fichier est vide.');
  if (fichier.size > FICHIER_MAX) throw new ErreurCopie('Ce fichier dépasse 10 Mo. Une version plus légère conviendra mieux.');
  let total = fichier.size;
  await b.fichiers.each((f) => { total += f.donnees.byteLength; });
  if (total > COFFRE_MAX) throw new ErreurCopie('Le coffre-fort est plein : 40 Mo au total, pour que la copie de sauvegarde reste possible.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const donnees = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: cadre(id) }, c.cle, await fichier.arrayBuffer());
  // La fiche et son fichier arrivent ensemble, ou pas du tout.
  await b.transaction('rw', b.fiches, b.fichiers, async () => {
    await b.fichiers.add({ id, sel: c.sel, iterations: c.iterations, iv, donnees });
    await ecrire(b, 'document', id, 'modifier', { ...champs, fichierNom: fichier.name.slice(0, 300), mime: fichier.type.slice(0, 150), taille: fichier.size, creeLe: new Date().toISOString() });
  });
  prolonger();
}

export async function sortir(b: BaseLocale, id: string): Promise<ArrayBuffer> {
  const f = await b.fichiers.get(id);
  if (!f) throw new ErreurCopie('Le fichier de ce document n’est pas sur cet appareil.');
  const c = cles.get(nomDe(f));
  if (!c) throw new ErreurCopie('Ce document est protégé par une autre phrase. Saisissez-la pour l’ouvrir.');
  prolonger();
  try { return await dechiffrer(f, c.cle); } catch { throw new ErreurCopie('Ce fichier est abîmé. Reprenez-le depuis une copie de sauvegarde.'); }
}
