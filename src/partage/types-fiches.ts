import { z } from 'zod';

// La politique de contenu interdit le code généré à la volée, que zod essaie sinon d'utiliser.
z.config({ jitless: true });

/**
 * Registre des types de fiches. Un nouveau module ajoute ici son schéma :
 * la synchronisation, l'export et la corbeille fonctionnent alors sans autre changement.
 *
 * Règle commune : un champ absent ou `null` signifie « non renseigné ».
 * Il ne doit jamais être remplacé par zéro ou par une valeur inventée.
 */
const lienWeb = z
  .string()
  .max(2000)
  .refine((v) => /^https?:\/\//i.test(v) && URL.canParse(v), 'Lien web invalide');

const idee = z.strictObject({
  texte: z.string().trim().min(1).max(5000),
  note: z.string().max(20000).nullable().optional(),
  lien: lienWeb.nullable().optional(),
  epinglee: z.boolean().optional(),
  creeLe: z.iso.datetime(),
});

export const SCHEMAS = { idee } as const;

export type TypeFiche = keyof typeof SCHEMAS;
export type Idee = z.infer<typeof idee>;
export type Champs = Record<string, unknown>;

export const TYPES_FICHES = Object.keys(SCHEMAS) as [TypeFiche, ...TypeFiche[]];

/** Vérifie une fiche entière, après application d'une modification. */
export function verifierFiche(type: TypeFiche, champs: Champs): { ok: true } | { ok: false; raison: string } {
  const r = SCHEMAS[type].safeParse(champs);
  if (r.success) return { ok: true };
  const p = r.error.issues[0];
  return { ok: false, raison: `${p?.path.join('.') || 'fiche'} : ${p?.message ?? 'valeur invalide'}` };
}
