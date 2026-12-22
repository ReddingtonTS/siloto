import { and, asc, eq, gt, isNotNull, lt, sql } from 'drizzle-orm';
import type { Base, Contexte, Transaction } from '../base.ts';
import { noter } from '../journal.ts';
import { defisUtilises, etatSynchro, fiches, journal, operations, sessions } from '../schema.ts';
import { JOURS_CORBEILLE, type DemandeSynchro, type FicheServeur, type Operation, type ReponseSynchro, type ResultatOperation } from '../../partage/protocole.ts';
import { verifierFiche, type TypeFiche } from '../../partage/types-fiches.ts';

const FICHES_PAR_PAGE = 300;
const PURGE_PAR_PASSAGE = 50;
const JOUR = 86_400_000;

/** Ordre des clés indifférent : PostgreSQL ne le conserve pas dans une colonne jsonb. */
export function identiques(a: unknown, b: unknown): boolean {
  if (a === b || (a ?? null) === (b ?? null)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const cles = new Set([...Object.keys(x), ...Object.keys(y)]);
  return [...cles].every((k) => identiques(x[k], y[k]));
}

/** Le verrou sur cette ligne met les écritures en file : aucun numéro n'est visible avant un plus petit. */
async function prochaineRev(tx: Transaction): Promise<number> {
  const [l] = await tx.update(etatSynchro).set({ rev: sql`${etatSynchro.rev} + 1` }).where(eq(etatSynchro.id, 1)).returning({ rev: etatSynchro.rev });
  if (!l) throw new Error('État de synchronisation absent : lancer les migrations');
  return l.rev;
}

async function appliquer(tx: Transaction, op: Operation, le: Date): Promise<ResultatOperation> {
  const rev = await prochaineRev(tx);
  const [deja] = await tx.select().from(operations).where(eq(operations.opId, op.opId));
  if (deja) return deja.resultat;

  const r: ResultatOperation = { opId: op.opId, statut: 'ok', versions: {}, conflits: [] };
  const refuser = (raison: string): ResultatOperation => ({ ...r, statut: 'refus', versions: {}, conflits: [], raison });
  const [f] = await tx.select().from(fiches).where(eq(fiches.id, op.ficheId));

  if (f && f.type !== op.type) return refuser('type de fiche différent');
  if (f?.purgee) return refuser('fiche définitivement supprimée');
  if (!f && op.action !== 'modifier') return refuser('fiche inconnue');

  const champs = { ...f?.champs }, versions = { ...f?.versions };
  let supprimeLe = f?.supprimeLe ?? null;

  if (op.action === 'modifier') {
    for (const [champ, valeur] of Object.entries(op.champs)) {
      const versionServeur = versions[champ] ?? 0;
      if (identiques(champs[champ], valeur)) {
        r.versions[champ] = versionServeur;
      } else if (versionServeur > (op.base[champ] ?? 0)) {
        r.conflits.push({ champ, valeurAppareil: valeur ?? null, valeurServeur: champs[champ] ?? null });
      } else {
        champs[champ] = valeur;
        versions[champ] = r.versions[champ] = rev;
      }
    }
    if (r.conflits.length) r.statut = 'conflit';
    const v = verifierFiche(op.type, champs);
    if (!v.ok) return refuser(v.raison);
  } else if (op.action === 'supprimer') {
    if (!supprimeLe) await noter(tx, le, 'fiche.supprimee', op.type);
    supprimeLe ??= le;
  } else {
    if (supprimeLe) await noter(tx, le, 'fiche.restauree', op.type);
    supprimeLe = null;
  }

  const ligne = { champs, versions, rev, supprimeLe };
  if (f) await tx.update(fiches).set(ligne).where(eq(fiches.id, f.id));
  else await tx.insert(fiches).values({ id: op.ficheId, type: op.type, ...ligne });
  return r;
}

export async function synchroniser({ base, maintenant }: Contexte, d: DemandeSynchro): Promise<ReponseSynchro> {
  const [etat] = await base.select().from(etatSynchro).where(eq(etatSynchro.id, 1));
  if (!etat) throw new Error('État de synchronisation absent : lancer les migrations');

  // Serveur restauré : ne rien appliquer tant que l'appareil n'a pas relu l'état actuel.
  const reinitialiser = (d.epoque !== etat.epoque && (d.epoque !== null || d.curseur > 0)) || d.curseur > etat.rev;
  const resultats: ResultatOperation[] = [];
  if (!reinitialiser) {
    for (const op of d.operations) {
      resultats.push(await base.transaction(async (tx) => {
        const r = await appliquer(tx, op, maintenant());
        await tx.insert(operations).values({ opId: op.opId, resultat: r, le: maintenant() }).onConflictDoNothing();
        return r;
      }));
    }
  }

  const curseur = reinitialiser ? 0 : d.curseur;
  const lignes = await base.select().from(fiches).where(gt(fiches.rev, curseur)).orderBy(asc(fiches.rev)).limit(FICHES_PAR_PAGE + 1);
  const page = lignes.slice(0, FICHES_PAR_PAGE);
  return {
    epoque: etat.epoque,
    reinitialiser,
    curseur: page.at(-1)?.rev ?? curseur,
    suite: lignes.length > FICHES_PAR_PAGE,
    resultats,
    fiches: page.map(versAppareil),
  };
}

function versAppareil(f: typeof fiches.$inferSelect): FicheServeur {
  return { id: f.id, type: f.type as TypeFiche, champs: f.champs, versions: f.versions, rev: f.rev, supprimeLe: f.supprimeLe?.toISOString() ?? null, purgee: f.purgee };
}

/** Entretien quotidien : vide la corbeille après 30 jours et efface les traces techniques périmées. */
export async function entretenir(base: Base, maintenant: Date) {
  const limite = new Date(maintenant.getTime() - JOURS_CORBEILLE * JOUR);
  await base.transaction(async (tx) => {
    const videes = await tx.select({ id: fiches.id }).from(fiches)
      .where(and(eq(fiches.purgee, false), isNotNull(fiches.supprimeLe), lt(fiches.supprimeLe, limite)))
      .limit(PURGE_PAR_PASSAGE);
    // Un numéro distinct par fiche : la lecture par pages ne peut alors en oublier aucune.
    for (const { id } of videes) {
      await tx.update(fiches).set({ champs: {}, versions: {}, purgee: true, rev: await prochaineRev(tx) }).where(eq(fiches.id, id));
    }
    if (videes.length) await noter(tx, maintenant, 'corbeille.videe', `${videes.length} fiche(s)`);
    await tx.delete(operations).where(lt(operations.le, limite));
    await tx.delete(sessions).where(lt(sessions.expireLe, maintenant));
    await tx.delete(defisUtilises).where(lt(defisUtilises.expireLe, maintenant));
    await tx.delete(journal).where(lt(journal.le, new Date(maintenant.getTime() - 730 * JOUR)));
  });
}
