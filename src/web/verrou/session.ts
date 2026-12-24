import { ErreurReseau, lire } from '../api.ts';
import { nePasConfier } from './rafraichir.ts';

/** Avec du réseau, la connexion est vérifiée à chaque ouverture : un appareil déconnecté à distance revient à la page de connexion. Sans réseau, seule la phrase ouvre Siloto. */
export async function verifierSession(): Promise<{ etat: 'ouverte' | 'fermee' | 'inconnue'; compte?: string }> {
  try {
    const e = await Promise.race([lire<{ connecte: boolean; compte?: string }>('/etat'), new Promise<never>((_, non) => setTimeout(() => non(new ErreurReseau()), 4_000))]);
    return { etat: e.connecte ? 'ouverte' : 'fermee', compte: e.compte };
  } catch {
    return { etat: 'inconnue' };
  }
}
export const allerConnexion = () => { nePasConfier(); location.replace('/connexion/'); };
