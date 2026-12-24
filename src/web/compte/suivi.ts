import type { BaseLocale, Suivi } from '../base-locale.ts';

/** Le prénom voyage comme une fiche, sous ce nom. */
export const ID_NOM = 'nom';
/** La table à joindre à une transaction qui marque. Absente hors de la version protégée : rien n'y est suivi, ni envoyé. */
export const suivi = (b: BaseLocale) => (b.synchro ? [b.synchro] : []);

/** Note que ces éléments ont changé ici et doivent partir. Une fiche porte son identifiant ; un livre ou un document, son genre devant. */
export async function marquer(b: BaseLocale, ids: string[]) {
  const t = b.synchro;
  if (!t || !ids.length) return;
  const connus = await t.bulkGet(ids);
  await t.bulkPut(ids.map((id, i): Suivi => ({ rev: 0, ...connus[i], id, sale: 1, marque: (connus[i]?.marque ?? 0) + 1 })));
}
