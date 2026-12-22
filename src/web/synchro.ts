import { OPERATIONS_PAR_ENVOI, type DemandeSynchro, type ReponseSynchro } from '../partage/protocole.ts';
import { enregistrer, lireMeta, type BaseLocale, type Conflit } from './base-locale.ts';

export type Transport = (d: DemandeSynchro) => Promise<ReponseSynchro>;

/** Envoie les saisies en attente puis reçoit les changements, jusqu'à être entièrement à jour. */
export async function synchroniser(b: BaseLocale, envoyer: Transport): Promise<void> {
  for (;;) {
    const lot = await b.transaction('rw', b.file, async () => {
      // Une seule saisie par fiche et par envoi : la suivante doit partir de la version créée par la première.
      const vues = new Set<string>();
      const ops = await b.file.orderBy('ordre').filter((o) => !vues.has(o.ficheId) && !!vues.add(o.ficheId)).limit(OPERATIONS_PAR_ENVOI).toArray();
      await b.file.bulkUpdate(ops.map((o) => ({ key: o.ordre, changes: { envoyee: 1 as const } })));
      return ops;
    });
    const r = await envoyer({
      epoque: (await lireMeta<string>(b, 'epoque')) ?? null,
      curseur: (await lireMeta<number>(b, 'curseur')) ?? 0,
      operations: lot.map(({ opId, ficheId, type, action, champs, base }) => ({ opId, ficheId, type, action, champs, base })),
    });
    await integrer(b, r);
    if (!r.reinitialiser && !r.suite && (await b.file.count()) === 0) break;
    // Des saisies ont pu arriver pendant l'échange ; un lot vide sans suite signifie que tout est parti.
    if (!r.reinitialiser && !r.suite && lot.length === 0) break;
  }
  await b.meta.put({ cle: 'synchroLe', valeur: Date.now() });
}

async function integrer(b: BaseLocale, r: ReponseSynchro) {
  await b.transaction('rw', b.fiches, b.file, b.conflits, b.meta, async () => {
    if (r.reinitialiser) {
      await b.fiches.clear();
      // Le serveur est revenu à un état antérieur : les anciennes versions ne prouvent plus rien.
      await b.file.toCollection().modify((o) => { o.base = {}; });
    }
    for (const res of r.resultats) {
      const op = await b.file.where('opId').equals(res.opId).first();
      if (!op) continue;
      await b.file.delete(op.ordre);
      const conflits: Conflit[] = res.statut === 'refus'
        ? [{ id: op.opId, ficheId: op.ficheId, type: op.type, champ: null, valeurAppareil: op.champs, valeurServeur: null, raison: res.raison }]
        : res.conflits.map((x) => ({ id: `${op.ficheId}:${x.champ}`, ficheId: op.ficheId, type: op.type, ...x }));
      await b.conflits.bulkPut(conflits);
      // Une saisie suivante sur les mêmes champs part de la version qui vient d'être créée.
      await b.file.where('ficheId').equals(op.ficheId).modify((s) => {
        for (const [champ, v] of Object.entries(res.versions)) if (champ in s.champs) s.base[champ] = v;
      });
    }
    await b.fiches.bulkDelete(r.fiches.filter((f) => f.purgee).map((f) => f.id));
    await b.fiches.bulkPut(r.fiches.filter((f) => !f.purgee));
    await b.meta.bulkPut([{ cle: 'epoque', valeur: r.epoque }, { cle: 'curseur', valeur: r.curseur }]);
  });
}

export async function resoudre(b: BaseLocale, c: Conflit, garder: 'appareil' | 'serveur') {
  if (garder === 'appareil' && c.champ) await enregistrer(b, c.type, c.ficheId, 'modifier', { [c.champ]: c.valeurAppareil });
  await b.conflits.delete(c.id);
}
