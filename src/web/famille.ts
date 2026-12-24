import { idContact } from '../partage/famille.ts';
import { idReglement } from '../partage/finances.ts';
import { jourDe } from '../partage/salat.ts';
import type { Evenement } from '../partage/types-fiches.ts';
import { lireFiches, local } from './base-locale.ts';
import { changer, saisir } from './etat.ts';

/**
 * Marque une date comme faite, ou à refaire. Le suivi est celui de l'accueil. Pour une prise de nouvelles, le contact rejoint
 * l'historique du proche, à la date du jour : une seule fois, puisque son identifiant vient du rappel et de la date prévue.
 */
export async function marquer(evenementId: string, e: Evenement, prevuLe: string, fait: boolean) {
  await changer('suivi', idReglement(evenementId, prevuLe), () => ({ evenementId, jour: prevuLe, fait, quantite: null }));
  const procheId = e.procheIds?.[0];
  if (!e.contact || !procheId) return;
  const id = idContact(evenementId, prevuLe);
  const deja = (await lireFiches(local, 'echange')).find((f) => f.id === id);
  if (!fait) return deja && saisir('echange', id, 'supprimer');
  if (deja?.supprimee) await saisir('echange', id, 'restaurer');
  await changer('echange', id, () => ({ procheId, jour: jourDe(new Date()), genre: e.contact!, genreNom: e.contact === 'autre' ? e.contactFait ?? e.contactNom ?? null : null, evenementId, prevuLe, creeLe: new Date().toISOString() }));
}
