import { asc, eq } from 'drizzle-orm';
import type { Contexte } from '../base.ts';
import { noter } from '../journal.ts';
import { compte, fiches, journal } from '../schema.ts';
import type { TypeFiche } from '../../partage/types-fiches.ts';

/** Export complet et lisible. Les clés d'accès, sessions et codes de secours n'en font pas partie. */
export async function exporterJson(c: Contexte) {
  await noter(c.base, c.maintenant(), 'export', 'JSON');
  const [moi] = await c.base.select({ nom: compte.nom, creeLe: compte.creeLe }).from(compte);
  const lignes = await c.base.select().from(fiches).where(eq(fiches.purgee, false)).orderBy(asc(fiches.rev));
  return {
    format: 'siloto-export', version: 1, exporteLe: c.maintenant().toISOString(), compte: moi,
    fiches: lignes.map((f) => ({ id: f.id, type: f.type, dansLaCorbeille: !!f.supprimeLe, ...f.champs })),
    journal: await c.base.select({ action: journal.action, detail: journal.detail, le: journal.le }).from(journal).orderBy(asc(journal.le)),
  };
}

function cellule(v: unknown): string {
  if (v === null || v === undefined) return '';
  let t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  // Un tableur exécuterait un texte commençant ainsi comme une formule.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}

export async function exporterCsv(c: Contexte, type: TypeFiche) {
  await noter(c.base, c.maintenant(), 'export', `CSV ${type}`);
  const lignes = await c.base.select().from(fiches).where(eq(fiches.type, type)).orderBy(asc(fiches.rev));
  const gardees = lignes.filter((f) => !f.purgee);
  const colonnes = [...new Set(gardees.flatMap((f) => Object.keys(f.champs)))].sort();
  const texte = [['id', 'dansLaCorbeille', ...colonnes].map(cellule), ...gardees.map((f) => [f.id, !!f.supprimeLe, ...colonnes.map((k) => f.champs[k])].map(cellule))];
  return '\uFEFF' + texte.map((l) => l.join(';')).join('\r\n');
}
