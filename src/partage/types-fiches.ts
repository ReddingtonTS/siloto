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

export const PRIERES = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
const statutPriere = z.enum(['faite', 'rattrapee']).nullable().optional();

/** Une fiche par jour. Une prière absente est « non renseignée », jamais « manquée ». */
const priere = z.strictObject({
  jour: z.iso.date(),
  fajr: statutPriere, dhuhr: statutPriere, asr: statutPriere, maghrib: statutPriere, isha: statutPriere,
});

const minutes = z.number().int().min(-60).max(60);
const reglagePriere = z.strictObject({
  lieu: z.string().trim().min(1).max(80),
  latitude: z.number().min(-65).max(65),
  longitude: z.number().min(-180).max(180),
  methode: z.enum(['france12', 'angle15', 'angle18', 'ligue', 'egypte', 'turquie']),
  asr: z.enum(['standard', 'hanafite']),
  ete: z.enum(['proportion', 'milieu', 'septieme']),
  ajustements: z.strictObject({ fajr: minutes, dhuhr: minutes, asr: minutes, maghrib: minutes, isha: minutes }),
});

export const SPORTS = ['veloRoute', 'vtt', 'marche', 'football', 'renforcement'] as const;
const entier = (max: number) => z.number().int().nonnegative().max(max).nullable().optional();
const activite = z.strictObject({
  sport: z.enum(SPORTS),
  jour: z.iso.date(),
  titre: z.string().max(200).nullable().optional(),
  distanceM: entier(2_000_000),
  dureeS: entier(1_000_000),
  deniveleM: entier(50_000),
  veloId: z.uuid().nullable().optional(),
  note: z.string().max(20000).nullable().optional(),
  /** Départ enregistré par l'appareil de sport : sert à reconnaître un fichier déjà importé. */
  debutLe: z.iso.datetime().nullable().optional(),
  creeLe: z.iso.datetime(),
});

const velo = z.strictObject({
  nom: z.string().trim().min(1).max(100),
  /** Kilométrage avant Siloto. */
  departM: entier(1_000_000_000),
  creeLe: z.iso.datetime(),
});

const entretien = z.strictObject({
  veloId: z.uuid(),
  jour: z.iso.date(),
  quoi: z.string().trim().min(1).max(200),
  coutCentimes: entier(10_000_000),
  creeLe: z.iso.datetime(),
});

/** Montants en centimes entiers, toujours positifs : c'est le sens du mouvement qui dit s'il entre ou sort. */
const montant = z.number().int().positive().max(100_000_000_00);
const nomCourt = z.string().trim().min(1).max(100);

const mouvement = z.strictObject({
  sens: z.enum(['depense', 'revenu', 'epargne', 'retrait', 'remboursement']),
  montantCentimes: montant,
  jour: z.iso.date(),
  libelle: z.string().max(200).nullable().optional(),
  enveloppeId: z.uuid().nullable().optional(),
  /** Épargne ou dette concernée. */
  coffreId: z.uuid().nullable().optional(),
  /** Échéance réglée par ce mouvement. */
  recurrentId: z.uuid().nullable().optional(),
  echeance: z.iso.date().nullable().optional(),
  creeLe: z.iso.datetime(),
});

const recurrent = z.strictObject({
  nom: nomCourt,
  genre: z.enum(['charge', 'abonnement', 'facture', 'revenu']),
  /** Vide quand le montant n'est pas encore connu. */
  montantCentimes: montant.nullable().optional(),
  debut: z.iso.date(),
  frequence: z.enum(['unique', 'mensuel', 'trimestriel', 'annuel']),
  /** Dernier jour où une échéance peut tomber. */
  fin: z.iso.date().nullable().optional(),
  creeLe: z.iso.datetime(),
});

const enveloppe = z.strictObject({ nom: nomCourt, budgetCentimes: montant.nullable().optional(), creeLe: z.iso.datetime() });

/** Solde relevé sur le compte, à un jour donné. Peut être négatif. */
const solde = z.strictObject({ montantCentimes: z.number().int().min(-100_000_000_00).max(100_000_000_00), jour: z.iso.date(), creeLe: z.iso.datetime() });

const coffre = z.strictObject({
  nom: nomCourt,
  genre: z.enum(['epargne', 'dette']),
  /** Déjà épargné, ou restant dû, au moment de la création. */
  departCentimes: z.number().int().nonnegative().max(100_000_000_00).nullable().optional(),
  objectifCentimes: montant.nullable().optional(),
  creeLe: z.iso.datetime(),
});

export const SCHEMAS = { idee, priere, reglagePriere, activite, velo, entretien, mouvement, recurrent, enveloppe, solde, coffre } as const;

export type TypeFiche = keyof typeof SCHEMAS;
export type Idee = z.infer<typeof idee>;
export type NomPriere = (typeof PRIERES)[number];
export type Priere = z.infer<typeof priere>;
export type ReglagePriere = z.infer<typeof reglagePriere>;
export type Sport = (typeof SPORTS)[number];
export type Activite = z.infer<typeof activite>;
export type Velo = z.infer<typeof velo>;
export type Entretien = z.infer<typeof entretien>;
export type Mouvement = z.infer<typeof mouvement>;
export type Recurrent = z.infer<typeof recurrent>;
export type Enveloppe = z.infer<typeof enveloppe>;
export type Solde = z.infer<typeof solde>;
export type Coffre = z.infer<typeof coffre>;
export type Champs = Record<string, unknown>;

export const TYPES_FICHES = Object.keys(SCHEMAS) as [TypeFiche, ...TypeFiche[]];

/** Vérifie une fiche entière, après application d'une modification. */
export function verifierFiche(type: TypeFiche, champs: Champs): { ok: true } | { ok: false; raison: string } {
  const r = SCHEMAS[type].safeParse(champs);
  if (r.success) return { ok: true };
  const p = r.error.issues[0];
  return { ok: false, raison: `${p?.path.join('.') || 'fiche'} : ${p?.message ?? 'valeur invalide'}` };
}
