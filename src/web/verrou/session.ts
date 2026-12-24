import { ErreurReseau, lire } from '../api.ts';

/** Avec du réseau, la connexion est vérifiée à chaque ouverture : un appareil déconnecté à distance revient à la page de connexion. Sans réseau, seule la phrase ouvre Siloto. */
export async function verifierSession(): Promise<'ouverte' | 'fermee' | 'inconnue'> {
  try {
    const e = await Promise.race([lire<{ connecte: boolean }>('/etat'), new Promise<never>((_, non) => setTimeout(() => non(new ErreurReseau()), 4_000))]);
    return e.connecte ? 'ouverte' : 'fermee';
  } catch {
    return 'inconnue';
  }
}
export const allerConnexion = () => location.replace('/connexion/');
