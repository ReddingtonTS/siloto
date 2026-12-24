import { randomUUID } from 'node:crypto';
import { SCHEMAS, verifierFiche, type Champs, type TypeFiche } from '../src/partage/types-fiches.ts';

interface Def { type: string; innerType?: Noeud; in?: Noeud; element?: Noeud; options?: Noeud[]; shape?: Record<string, Noeud>; entries?: Record<string, unknown>; values?: unknown[] }
interface Noeud { _zod: { def: Def }; safeParse(v: unknown): { success: boolean } }

const PRECIS: Record<string, unknown> = { lien: 'https://exemple.test/x', empreinte: 'ab'.repeat(32) };
const TEXTES = (k: string) => [`Fictif « é » ${k}`, `fictif-${k.toLowerCase()}`, 'fictif', '2026-12-05', '2026-12-05T10:00:00.000Z', randomUUID(), '09:30'];

/** Une valeur acceptée par ce schéma, sans connaître le module : un type ajouté demain est couvert sans toucher à ce fichier. */
function valeur(s: Noeud, k: string): unknown {
  const d = s._zod.def, premiere = (l: unknown[]) => l.find((v) => s.safeParse(v).success) ?? null;
  if (k in PRECIS && s.safeParse(PRECIS[k]).success) return PRECIS[k];
  switch (d.type) {
    case 'optional': case 'nullable': return valeur(d.innerType!, k);
    case 'pipe': return valeur(d.in!, k);
    case 'object': return Object.fromEntries(Object.entries(d.shape!).map(([c, v]) => [c, valeur(v, c)]));
    case 'array': return [valeur(d.element!, k)];
    case 'union': return valeur(d.options![0]!, k);
    case 'enum': return Object.values(d.entries!)[0];
    case 'literal': return d.values![0];
    case 'record': return {};
    case 'boolean': return true;
    case 'number': return premiere([12, 1, 0.5, 0, 48, 250, 500_000]);
    default: return premiere(TEXTES(k));
  }
}

export interface Exemple { id: string; type: TypeFiche; champs: Champs; supprimeLe: string | null; modifieLe: string }

/** Deux fiches fictives par type : l'une avec tous ses champs, l'autre avec le strict nécessaire, donc des champs non renseignés. */
export function exemples(): Exemple[] {
  return (Object.entries(SCHEMAS) as unknown as [TypeFiche, Noeud][]).flatMap(([type, s]) => {
    const pleine = valeur(s, '') as Champs, shape = s._zod.def.shape;
    const variantes = [pleine, ...(shape ? [Object.fromEntries(Object.keys(shape).filter((k) => shape[k]!._zod.def.type !== 'optional').map((k) => [k, pleine[k]]))] : [])];
    return variantes.filter((c) => verifierFiche(type, c).ok).map((champs, i) => ({ id: randomUUID(), type, champs, supprimeLe: i && type === 'projet' ? '2026-12-11T10:00:00.000Z' : null, modifieLe: '2026-12-10T10:00:00.000Z' }));
  });
}
