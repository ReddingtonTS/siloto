import { journal } from './schema.ts';
import type { Base, Transaction } from './base.ts';

export type ActionJournal =
  | 'compte.cree' | 'connexion.cle' | 'connexion.secours' | 'deconnexion' | 'appareil.deconnecte'
  | 'cle.ajoutee' | 'cle.supprimee' | 'codes.renouveles' | 'export' | 'fiche.supprimee' | 'fiche.restauree' | 'corbeille.videe';

/** Le journal garde la trace d'une opération, jamais le contenu concerné. */
export async function noter(base: Base | Transaction, le: Date, action: ActionJournal, detail?: string) {
  await base.insert(journal).values({ id: crypto.randomUUID(), action, detail: detail ?? null, le });
}
