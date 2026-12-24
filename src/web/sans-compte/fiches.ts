import { JOURS_CORBEILLE, type Operation } from '../../partage/protocole.ts';
import { verifierFiche, type Champs, type TypeFiche } from '../../partage/types-fiches.ts';
import type { BaseLocale } from '../base-locale.ts';
import { marquer, suivi } from '../compte/suivi.ts';

/** Sans compte, la fiche de l'appareil est la seule : elle est vérifiée puis écrite directement. */
export async function ecrire(b: BaseLocale, type: TypeFiche, id: string, action: Operation['action'], champs: Champs = {}, le = new Date()) {
  await b.transaction('rw', [b.fiches, ...suivi(b)], async () => {
    const f = await b.fiches.get(id);
    if (!f && action !== 'modifier') return;
    const nouveaux = action === 'modifier' ? { ...f?.champs, ...champs } : f!.champs;
    const v = verifierFiche(type, nouveaux);
    if (!v.ok) throw new Error(v.raison);
    const supprimeLe = action === 'supprimer' ? (f!.supprimeLe ?? le.toISOString()) : action === 'restaurer' ? null : (f?.supprimeLe ?? null);
    await b.fiches.put({ id, type, champs: nouveaux, versions: {}, rev: 0, purgee: false, supprimeLe, modifieLe: le.toISOString() });
    await marquer(b, [id]);
  });
}

export async function purger(b: BaseLocale, le = new Date()) {
  const limite = new Date(le.getTime() - JOURS_CORBEILLE * 86_400_000).toISOString();
  await b.transaction('rw', [b.fiches, b.fichiers, b.livres, b.apercus, ...suivi(b)], async () => {
    const ids = await b.fiches.filter((f) => !!f.supprimeLe && f.supprimeLe < limite).primaryKeys();
    // La photo d'un projet effacé part avec lui.
    ids.push(...await b.fiches.where('type').equals('photoProjet').filter((f) => ids.includes(String(f.champs.projetId))).primaryKeys());
    const pieces = [...(await b.livres.where('id').anyOf(ids).primaryKeys()).map((x) => `livre:${x}`), ...(await b.fichiers.where('id').anyOf(ids).primaryKeys()).map((x) => `fichier:${x}`)];
    await Promise.all([b.fiches.bulkDelete(ids), b.fichiers.bulkDelete(ids), b.livres.bulkDelete(ids), b.apercus.bulkDelete(ids)]);
    await marquer(b, [...ids, ...pieces]);
  });
}
