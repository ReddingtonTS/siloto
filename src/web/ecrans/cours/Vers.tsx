import type { ReactNode } from 'react';
import type { IndexOuvrage, Lieu } from '../../../partage/ouvrage.ts';
import { adresseDe } from './ouvrages.ts';

export interface Commun { index: IndexOuvrage; cle: string; /** Dans le lecteur : va à l'endroit sans quitter le livre. */ aller?: ((l: Lieu) => void) | undefined }
/** Lien vers un endroit du PDF. */
export function Vers({ c, lieu, children, ...reste }: { c: Commun; lieu: Lieu; children: ReactNode; className?: string; 'aria-current'?: 'location' | undefined }) {
  return <a {...reste} href={adresseDe(c.cle, lieu)} onClick={c.aller && ((e) => { e.preventDefault(); c.aller!({ page: lieu.page, haut: lieu.haut }); })}>{children}</a>;
}
