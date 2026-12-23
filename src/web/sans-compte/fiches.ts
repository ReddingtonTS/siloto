import { JOURS_CORBEILLE, type Operation } from '../../partage/protocole.ts';
import { verifierFiche, type Champs, type TypeFiche } from '../../partage/types-fiches.ts';
import type { BaseLocale } from '../base-locale.ts';

/** Sans compte, la fiche de l'appareil est la seule : elle est vérifiée puis écrite directement. */
export async function ecrire(b: BaseLocale, type: TypeFiche, id: string, action: Operation['action'], champs: Champs = {}, le = new Date()) {
  await b.transaction('rw', b.fiches, async () => {
    const f = await b.fiches.get(id);
    if (!f && action !== 'modifier') return;
    const nouveaux = action === 'modifier' ? { ...f?.champs, ...champs } : f!.champs;
    const v = verifierFiche(type, nouveaux);
    if (!v.ok) throw new Error(v.raison);
    const supprimeLe = action === 'supprimer' ? (f!.supprimeLe ?? le.toISOString()) : action === 'restaurer' ? null : (f?.supprimeLe ?? null);
    await b.fiches.put({ id, type, champs: nouveaux, versions: {}, rev: 0, purgee: false, supprimeLe, modifieLe: le.toISOString() });
  });
}

export async function purger(b: BaseLocale, le = new Date()) {
  const limite = new Date(le.getTime() - JOURS_CORBEILLE * 86_400_000).toISOString();
  await b.transaction('rw', b.fiches, b.fichiers, b.livres, b.apercus, async () => {
    const ids = await b.fiches.filter((f) => !!f.supprimeLe && f.supprimeLe < limite).primaryKeys();
    await Promise.all([b.fiches.bulkDelete(ids), b.fichiers.bulkDelete(ids), b.livres.bulkDelete(ids), b.apercus.bulkDelete(ids)]);
  });
}
