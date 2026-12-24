import { ErreurReseau, lire } from '../api.ts';
import { local } from '../base-locale.ts';
import { oublierConfiance } from './confiance.ts';
import { nePasConfier } from './rafraichir.ts';

/** Avec du réseau, la connexion est vérifiée à chaque ouverture : un appareil déconnecté à distance revient à la page de connexion. Sans réseau, l'appareil s'ouvre s'il se souvient du mot de passe, ou avec lui. */
export async function verifierSession(): Promise<{ etat: 'ouverte' | 'fermee' | 'inconnue'; compte?: string; motDePasse?: boolean }> {
  try {
    const e = await Promise.race([lire<{ connecte: boolean; compte?: string; motDePasse?: boolean }>('/etat'), new Promise<never>((_, non) => setTimeout(() => non(new ErreurReseau()), 4_000))]);
    return { etat: e.connecte ? 'ouverte' : 'fermee', compte: e.compte, motDePasse: e.motDePasse };
  } catch {
    return { etat: 'inconnue' };
  }
}
/** Un appareil déconnecté, sur place ou à distance, redemandera le mot de passe, même sans réseau. */
export const allerConnexion = async () => {
  nePasConfier();
  await oublierConfiance(local).catch(() => {});
  location.replace('/connexion/');
};
