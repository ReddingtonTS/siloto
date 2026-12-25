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
/** Prière accomplie à la mosquée. `validation` : l'icône a aussi validé la prière ; `lieu` : la prière était déjà notée. Absent : rien n'est dit du lieu. */
const mosquee = z.enum(['validation', 'lieu']).nullable().optional();

/** Une fiche par jour. Une prière absente est « non renseignée », jamais « manquée ». */
const priere = z.strictObject({
  jour: z.iso.date(),
  fajr: statutPriere, dhuhr: statutPriere, asr: statutPriere, maghrib: statutPriere, isha: statutPriere,
  fajrMosquee: mosquee, dhuhrMosquee: mosquee, asrMosquee: mosquee, maghribMosquee: mosquee, ishaMosquee: mosquee,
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
/** Une activité notée peut aussi être « autre » : son nom est alors dans `titre`. Le planning garde la liste `SPORTS`. */
export const DISCIPLINES = [...SPORTS, 'autre'] as const;
const entier = (max: number) => z.number().int().nonnegative().max(max).nullable().optional();
const activite = z.strictObject({
  sport: z.enum(DISCIPLINES),
  jour: z.iso.date(),
  heure: z.iso.time({ precision: -1 }).nullable().optional(),
  titre: z.string().max(200).nullable().optional(),
  distanceM: entier(2_000_000),
  dureeS: entier(1_000_000),
  deniveleM: entier(50_000),
  veloId: z.uuid().nullable().optional(),
  note: z.string().max(20000).nullable().optional(),
  /** Départ enregistré par l'appareil de sport : sert à reconnaître un fichier déjà importé. */
  debutLe: z.iso.datetime().nullable().optional(),
  /** SHA-256 du fichier GPX ou FIT importé, et rang de la sortie s'il en contient plusieurs. */
  empreinte: z.string().regex(/^[0-9a-f]{64}(-\d{1,4})?$/).nullable().optional(),
  /** Nom et poids du fichier gardé. Son contenu, compressé, est dans la table `livres`, sous l'identifiant de l'activité. */
  fichierNom: z.string().min(1).max(300).nullable().optional(), fichierOctets: entier(40_000_000),
  creeLe: z.iso.datetime(),
});

const velo = z.strictObject({
  nom: z.string().trim().min(1).max(100),
  /** Kilométrage avant Siloto. */
  departM: entier(1_000_000_000),
  /** Sorties que ce vélo peut recevoir. Absent sur les fiches anciennes : il est alors demandé, jamais deviné pour compter des kilomètres. */
  genre: z.enum(['vtt', 'veloRoute']).nullable().optional(),
  marque: z.string().max(100).nullable().optional(), modele: z.string().max(100).nullable().optional(),
  acheteLe: z.iso.date().nullable().optional(), utiliseLe: z.iso.date().nullable().optional(),
  /** Petite image JPEG, réduite sur l'appareil. */
  photo: z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(200_000).nullable().optional(),
  creeLe: z.iso.datetime(),
});

const entretien = z.strictObject({
  veloId: z.uuid(),
  jour: z.iso.date(),
  quoi: z.string().trim().min(1).max(200),
  coutCentimes: entier(10_000_000),
  /** Type d'entretien suivi. Absent : une intervention notée à part, qui ne change aucune échéance. */
  planId: z.uuid().nullable().optional(),
  /** Kilométrage du vélo ce jour-là, tel qu'il a été renseigné. */
  compteurM: entier(1_000_000_000),
  creeLe: z.iso.datetime(),
});

/** Un entretien à refaire tous les tant de kilomètres. L'échéance n'est pas enregistrée : elle se calcule (`sport.ts`). */
const planEntretien = z.strictObject({
  veloId: z.uuid(), nom: z.string().trim().min(1).max(100), intervalleM: z.number().int().min(1_000).max(100_000_000),
  /** Kilométrage du vélo au dernier entretien fait avant Siloto. Absent : compté depuis le kilomètre zéro. */
  departM: entier(1_000_000_000),
  creeLe: z.iso.datetime(),
});

const reglageSport = z.strictObject({ objectifPoidsG: z.number().int().min(1_000).max(500_000).nullable().optional() });

/** Montants en centimes entiers, toujours positifs : c'est le sens du mouvement qui dit s'il entre ou sort. */
const montant = z.number().int().positive().max(100_000_000_00);
const nomCourt = z.string().trim().min(1).max(100);

/**
 * Sens d'une opération. Seuls `depense` et l'ancien `remboursement` (d'une dette) sont des dépenses, seul `revenu` est un revenu.
 * `pret` et `rendu` : argent prêté, puis récupéré. `avoir` : achat ou frais remboursé. `virementSortant` et `virementEntrant` : entre ses propres comptes.
 */
export const SENS_MOUVEMENT = ['depense', 'revenu', 'epargne', 'retrait', 'remboursement', 'pret', 'rendu', 'avoir', 'virementSortant', 'virementEntrant'] as const;
/** Ce que la banque a écrit. Ne change jamais, même si l'opération est corrigée : c'est ce qui permet de la reconnaître dans un autre relevé. */
const ligneBanque = z.strictObject({
  importId: z.uuid(),
  compte: z.string().trim().min(1).max(60),
  jour: z.iso.date(),
  jourValeur: z.iso.date().nullable().optional(),
  libelle: z.string().max(500),
  /** Signé : négatif pour un débit. */
  montantCentimes: z.number().int().min(-100_000_000_00).max(100_000_000_00),
  reference: z.string().max(200).nullable().optional(),
});

const mouvement = z.strictObject({
  sens: z.enum(SENS_MOUVEMENT),
  montantCentimes: montant,
  jour: z.iso.date(),
  libelle: z.string().max(200).nullable().optional(),
  enveloppeId: z.uuid().nullable().optional(),
  /** Épargne ou dette concernée. */
  coffreId: z.uuid().nullable().optional(),
  /** Échéance réglée par ce mouvement. */
  recurrentId: z.uuid().nullable().optional(),
  echeance: z.iso.date().nullable().optional(),
  don: z.enum(['zakat', 'sadaqa', 'autre']).nullable().optional(),
  /** Nom libre. Absent : rien n'est deviné, l'opération reste « à classer ». */
  categorie: nomCourt.nullable().optional(),
  commentaire: z.string().max(2000).nullable().optional(),
  /** Opération d'un autre compte que celui dont le solde est relevé. */
  horsSolde: z.boolean().nullable().optional(),
  banque: ligneBanque.nullable().optional(),
  /** Somme notée d'un coup dans un budget, par exemple les courses de la semaine. C'est une dépense comme une autre, comptée une fois ; ce champ dit seulement qu'elle peut réunir plusieurs achats. */
  consommation: z.boolean().nullable().optional(),
  /** Pour un `avoir` : l'achat remboursé. Absent : remboursement sans achat précis, qui ne réduit aucune dépense. */
  rembourseId: z.uuid().nullable().optional(),
  /** Pour un `avoir` : la personne a confirmé avoir reçu plus que le montant de l'achat. */
  auDela: z.boolean().nullable().optional(),
  creeLe: z.iso.datetime(),
});

/** Ce qu'une correction a changé dans une opération. Jamais modifiée ensuite. */
const correction = z.strictObject({
  mouvementId: z.uuid(),
  changements: z.array(z.strictObject({ champ: z.string().max(40), avant: z.union([z.string().max(2000), z.number(), z.boolean()]).nullable(), apres: z.union([z.string().max(2000), z.number(), z.boolean()]).nullable() })).min(1).max(20),
  creeLe: z.iso.datetime(),
});

/** Bilan d'un relevé importé. Les lignes que Siloto n'a pas su lire y restent, telles quelles. */
const importBancaire = z.strictObject({
  nomFichier: z.string().max(300),
  compte: z.string().trim().min(1).max(60),
  debut: z.iso.date().nullable().optional(),
  fin: z.iso.date().nullable().optional(),
  lues: z.number().int().nonnegative(),
  ajoutees: z.number().int().nonnegative(),
  reliees: z.number().int().nonnegative(),
  dejaLa: z.number().int().nonnegative(),
  nonRetenues: z.array(z.strictObject({ texte: z.string().max(1000), raison: z.string().max(200) })).max(5000),
  creeLe: z.iso.datetime(),
});

const recurrent = z.strictObject({
  nom: nomCourt,
  genre: z.enum(['charge', 'abonnement', 'facture', 'revenu']),
  /** Vide quand le montant n'est pas encore connu. */
  montantCentimes: montant.nullable().optional(),
  debut: z.iso.date(),
  frequence: z.enum(['unique', 'hebdomadaire', 'mensuel', 'bimestriel', 'trimestriel', 'semestriel', 'annuel']),
  /** Dernier jour où une échéance peut tomber. */
  fin: z.iso.date().nullable().optional(),
  categorie: nomCourt.nullable().optional(),
  /** Nombre de jours avant l'échéance. Absent : aucun rappel. */
  rappelJours: z.number().int().min(0).max(60).nullable().optional(),
  /** Suspensions successives, bornes comprises. Sans fin : toujours suspendue. */
  pauses: z.array(z.strictObject({ debut: z.iso.date(), fin: z.iso.date().nullable() })).max(200).nullable().optional(),
  creeLe: z.iso.datetime(),
});

export const PERIODES_BUDGET = ['mensuel', 'hebdomadaire', 'personnalise'] as const;
/** `periode` absente : chaque mois. `debut` et `fin` ne servent qu'à une période personnalisée. */
const reglageBudget = {
  budgetCentimes: montant.nullable().optional(),
  periode: z.enum(PERIODES_BUDGET).nullable().optional(),
  debut: z.iso.date().nullable().optional(),
  fin: z.iso.date().nullable().optional(),
  /** Période personnalisée qui recommence d'elle-même le lendemain de sa fin. Absent : elle ne sert qu'une fois. */
  renouvele: z.boolean().nullable().optional(),
};
const enveloppe = z.strictObject({ nom: nomCourt, ...reglageBudget, description: z.string().max(200).nullable().optional(), icone: z.string().max(40).nullable().optional(), creeLe: z.iso.datetime() });
/**
 * Un changement de budget. La fiche `enveloppe` porte le budget actuel ; les ajustements permettent de retrouver celui des périodes passées.
 * `exceptionnel` : seulement pour la période qui contient `jour`, le budget habituel ne change pas.
 */
const ajustement = z.strictObject({
  enveloppeId: z.uuid(), jour: z.iso.date(), avant: z.strictObject(reglageBudget), apres: z.strictObject(reglageBudget),
  exceptionnel: z.boolean().optional(), motif: z.string().max(300).nullable().optional(), creeLe: z.iso.datetime(),
});

/** Solde relevé sur le compte, à un jour donné. Peut être négatif. */
const solde = z.strictObject({ montantCentimes: z.number().int().min(-100_000_000_00).max(100_000_000_00), jour: z.iso.date(), creeLe: z.iso.datetime() });

const coffre = z.strictObject({
  /** Pour un prêt, la personne concernée. */
  nom: nomCourt,
  /** `pret` : argent à récupérer. Son montant et ses remboursements sont des mouvements. `dette` : première version, conservée. */
  genre: z.enum(['epargne', 'dette', 'pret']),
  /** Déjà épargné, ou restant dû, au moment de la création. */
  departCentimes: z.number().int().nonnegative().max(100_000_000_00).nullable().optional(),
  objectifCentimes: montant.nullable().optional(),
  commentaire: z.string().max(2000).nullable().optional(),
  creeLe: z.iso.datetime(),
});

const cree = z.iso.datetime();
const jour = z.iso.date();
const jourLibre = jour.nullable().optional();
const long = z.string().max(20000).nullable().optional();
const court = z.string().max(200).nullable().optional();
const titre = z.string().trim().min(1).max(200);
const reference = z.uuid().nullable().optional();

export const UNITES = ['km', 'minutes', 'heures', 'séances', 'répétitions', 'pages', 'versets', 'sourates', 'fois'] as const;

// Famille et foyer
const proche = z.strictObject({ nom: titre, lien: court, frequenceJours: z.number().int().min(1).max(730).nullable().optional(), anniversaire: jourLibre, note: long, creeLe: cree });
/** Un contact noté. `genreNom` : ce qui a été fait, en toutes lettres, pour un type choisi librement. `evenementId` et `prevuLe` : le rappel, et la date prévue, d'où vient ce contact. */
export const CONTACTS = ['appel', 'message', 'visite', 'autre'] as const;
const echange = z.strictObject({ procheId: z.uuid(), jour, genre: z.enum(CONTACTS), genreNom: z.string().max(100).nullable().optional(), note: long, evenementId: reference, prevuLe: jourLibre, creeLe: cree });
const evenement = z.strictObject({
  titre, jour, heure: z.iso.time({ precision: -1 }).nullable().optional(),
  /** Absente : la durée n'est pas connue. Avant `heure` : l'événement se termine le lendemain. Sans `heure`, elle est ignorée. */
  heureFin: z.iso.time({ precision: -1 }).nullable().optional(),
  genre: z.enum(['personnel', 'rendezVous', 'famille', 'couple', 'foyer', 'sport', 'coran', 'priere']),
  repetition: z.enum(['jamais', 'jour', 'semaine', 'mois', 'an']), lieu: court, note: long, rappelMinutes: z.number().int().min(0).max(40320).nullable().optional(), creeLe: cree,
  /** Ce qui est visé ce jour-là, dans l'unité choisie. Absent : l'activité est faite ou ne l'est pas. */
  quantite: z.number().positive().max(100_000).nullable().optional(), unite: z.enum(UNITES).nullable().optional(),
  sport: z.enum(SPORTS).nullable().optional(), objectifId: reference,
  /** Intervalle entre deux dates, dans l'unité de `repetition` : 15 avec `jour` veut dire tous les quinze jours. Absent : 1. */
  tousLes: z.number().int().min(1).max(365).nullable().optional(),
  /** Dates d'une répétition reportées une par une. Le reste de la répétition ne bouge pas. */
  reports: z.array(z.strictObject({ jour, vers: jour })).max(500).nullable().optional(),
  /** Rappel désactivé : il reste enregistré, sans date ni notification. */
  pause: z.boolean().nullable().optional(),
  /** Famille : les personnes concernées, choisies parmi les proches. */
  procheIds: z.array(z.uuid()).max(100).nullable().optional(),
  /** Famille : rappel de prise de nouvelles. `contactNom` et `contactFait` : type personnalisé, et ce qui sera noté une fois fait. */
  contact: z.enum(CONTACTS).nullable().optional(), contactNom: z.string().max(100).nullable().optional(), contactFait: z.string().max(100).nullable().optional(),
});
/** Avancée d'une activité prévue, un jour donné. Le sport et la lecture n'en ont pas : ils se déduisent de ce qui est noté dans leur espace. */
const suivi = z.strictObject({ evenementId: z.uuid(), jour, quantite: z.number().min(0).max(100_000).nullable().optional(), fait: z.boolean().optional() });
const tache = z.strictObject({ titre, faite: z.boolean().optional(), jour: jourLibre, note: long, creeLe: cree });

// Projets et objectifs
const rang = z.number().int().min(0).max(1_000_000).nullable().optional();
const projet = z.strictObject({
  nom: titre, description: long, objectif: long, /** `pause` : première version, conservée. */ statut: z.enum(['actif', 'avenir', 'termine', 'pause']), debut: jourLibre, fin: jourLibre, budgetCentimes: montant.nullable().optional(), lien: lienWeb.nullable().optional(),
  categorie: z.string().max(60).nullable().optional(), priorite: z.enum(['haute', 'normale', 'basse']).nullable().optional(), note: long, archive: z.boolean().optional(),
  /** Place choisie par la personne. Absente : après les projets placés. */
  rang,
  /** Photo de couverture : une fiche `photoProjet`, et ses octets dans la table `livres`. */
  photoId: reference,
  /** Suivi du budget. Absent : une première version, suivie dès qu'un montant est noté. Désactivé, le montant reste gardé. */
  budgetSuivi: z.boolean().optional(),
  /** Somme mise de côté et notée à la main, seulement pour un projet sans épargne de Finances. Ce n'est pas une opération. */
  misDeCoteCentimes: montant.nullable().optional(),
  /** Chaque changement du budget cible, du plus ancien au plus récent. `null` : aucun montant. */
  budgetHistorique: z.array(z.strictObject({ le: z.iso.datetime(), avant: montant.nullable(), apres: montant.nullable() })).max(200).nullable().optional(),
  /** Épargne et dépenses de Finances, lues là-bas et jamais recopiées ici. */
  coffreId: reference, mouvementIds: z.array(z.uuid()).max(2_000).nullable().optional(),
  /** Ce que la personne compare entre plusieurs véhicules. */
  criteres: z.array(nomCourt).max(20).nullable().optional(), creeLe: cree,
});
const etape = z.strictObject({ parentId: z.uuid(), titre, description: long, faite: z.boolean().optional(), jour: jourLibre, rang, sousTaches: z.array(z.strictObject({ titre, faite: z.boolean().optional() })).max(100).nullable().optional(), creeLe: cree });
/** Une photo ne change jamais : la remplacer crée une autre fiche. */
const photoProjet = z.strictObject({ projetId: z.uuid(), creeLe: cree });
/** Un véhicule envisagé, un véhicule à vendre, ou un scénario qui les réunit. Des estimations, hors de Finances. */
const optionProjet = z.strictObject({ parentId: z.uuid(), genre: z.enum(['achat', 'vente', 'scenario']), nom: titre, prixCentimes: montant.nullable().optional(), lien: lienWeb.nullable().optional(), note: long, criteres: z.record(z.string().max(100), z.string().max(500)).nullable().optional(), achatId: reference, venteIds: z.array(z.uuid()).max(20).nullable().optional(), creeLe: cree });
const objectif = z.strictObject({
  nom: titre, horizon: z.enum(['3', '6', '12', 'libre']), debut: jour, fin: jourLibre, cible: z.number().positive().max(1e9).nullable().optional(), unite: z.string().max(30).nullable().optional(),
  statut: z.enum(['actif', 'pause', 'atteint', 'clos']), note: long, creeLe: cree,
});
const avancee = z.strictObject({ objectifId: z.uuid(), jour, valeur: z.number().min(0).max(1e9), creeLe: cree });
const habitude = z.strictObject({
  nom: titre, rythme: z.enum(['jour', 'semaine']),
  /** Avec le rythme `jour` : nombre de jours visés dans la semaine, au choix de la personne. Absent : chaque jour. */
  foisParSemaine: z.number().int().min(1).max(7).nullable().optional(),
  pause: z.boolean().optional(), creeLe: cree,
});
const pointage = z.strictObject({ habitudeId: z.uuid(), jour, fait: z.boolean() });

// Corps. Les anciennes fiches sont une par jour ; une pesée notée dans Sport a la sienne, avec `noteLe`.
const mesure = z.strictObject({
  jour, poidsG: entier(500_000), tailleMm: entier(5_000), hanchesMm: entier(5_000), poitrineMm: entier(5_000), brasMm: entier(5_000), cuisseMm: entier(5_000),
  notePoids: z.string().max(2_000).nullable().optional(), /** Moment de la saisie : départage deux pesées du même jour. */ noteLe: z.iso.datetime().optional(),
  sommeilMin: entier(1_440), recuperation: z.enum(['1', '2', '3', '4', '5']).nullable().optional(), note: long,
});

// Religion
const lecture = z.strictObject({ jour, sourate: z.number().int().min(1).max(114), verset: z.number().int().min(1).max(286), creeLe: cree });
const sourate = z.strictObject({ numero: z.number().int().min(1).max(114), etat: z.enum(['enCours', 'memorisee', 'aRevoir']).nullable().optional(), versets: z.number().int().min(0).max(286).nullable().optional(), revueLe: jourLibre });
/** État d'un verset, confirmé par la personne : une fiche par verset, donc jamais compté deux fois. Sans fiche ou sans état : non renseigné. */
export const ETATS_VERSET = ['memorise', 'enCours', 'aReviser'] as const;
const versetMemo = z.strictObject({
  sourate: z.number().int().min(1).max(114), verset: z.number().int().min(1).max(286), etat: z.enum(ETATS_VERSET).nullable(),
  /** Jour de la dernière confirmation. */
  le: jour,
  /** Jour où le verset a été confirmé mémorisé. Absent quand ce jour est inconnu, par exemple pour une sourate sue avant ce suivi. */
  memoriseLe: jourLibre,
});
export const REPETITIONS = [1, 2, 3, 5, 10, 0] as const;
export const MODES_REPETITION = ['verset', 'plage'] as const;
/** Préférences d'écoute. `repetitions` : 0 veut dire sans fin. `recitateur` : clé du catalogue, ignorée si elle n'y est plus. */
const reglageMemo = z.strictObject({
  recitateur: z.string().min(1).max(60).nullable().optional(), repetitions: z.literal(REPETITIONS).nullable().optional(), mode: z.enum(MODES_REPETITION).nullable().optional(),
  continuer: z.boolean().optional(), volume: z.number().int().min(0).max(100).nullable().optional(),
  /** Dernière sélection. */
  sourate: z.number().int().min(1).max(114).nullable().optional(), de: z.number().int().min(1).max(286).nullable().optional(), a: z.number().int().min(1).max(286).nullable().optional(),
  objectifSeance: z.number().int().min(1).max(286).nullable().optional(),
});
/** Pages du Mushaf affichées un jour donné : une fiche par page et par jour, donc jamais comptée deux fois. */
const pageCoran = z.strictObject({
  jour, page: z.number().int().min(1).max(604),
  /** Restée affichée assez longtemps pour être proposée à la confirmation. Siloto ne sait pas si elle a été lue. */
  parcourue: z.boolean().optional(),
  /** Réponse de la personne, et d'elle seule : lue, ou pas lue. Absente : pas de réponse. */
  lue: z.boolean().optional(),
  creeLe: cree,
});
const signetCoran = z.strictObject({ page: z.number().int().min(1).max(604), creeLe: cree });
export const PAPIERS = ['ivoire', 'blanc', 'sepia', 'nuit'] as const;
export const TRADUCTIONS = ['french_rashid', 'french_hameedullah'] as const;
const pagesVisees = z.number().int().min(1).max(604).nullable().optional();
/** Réglages du lecteur. `page` et `pageLe` : dernière page confirmée comme lue (dernière page ouverte dans les premières versions, voir `pageReprise`). */
const reglageCoran = z.strictObject({
  page: z.number().int().min(1).max(604).nullable().optional(), pageLe: cree.nullable().optional(),
  papier: z.enum(PAPIERS).nullable().optional(), zoom: z.number().int().min(100).max(300).nullable().optional(), luminosite: z.number().int().min(40).max(100).nullable().optional(),
  traduction: z.enum(TRADUCTIONS).nullable().optional(),
  objectifJour: pagesVisees, objectifSemaine: pagesVisees, objectifMois: pagesVisees,
});
/** `ramadan` et `rattrapage` viennent de la première version : conservés, plus proposés, en attendant l'espace Ramadan. */
const jeune = z.strictObject({ jour, genre: z.enum(['ramadan', 'rattrapage', 'volontaire']).nullable() });
/** Suggestions facultatives, le soir. Sans réglage, aucune n'est active ; sans heure, c'est 22 h. */
const heureRappel = z.iso.time({ precision: -1 }).nullable().optional();
/** Rappel pour un jour de jeûne choisi, la veille au soir. Une fiche par jour ; `heure` à `null` : rappel supprimé. Indépendant de `reglageJeune` et du carnet. */
const rappelJeune = z.strictObject({ jour, heure: z.iso.time({ precision: -1 }).nullable() });
const reglageJeune = z.strictObject({ dimanche: z.boolean().optional(), mercredi: z.boolean().optional(), dimancheHeure: heureRappel, mercrediHeure: heureRappel, pause: z.boolean().optional() });
/** Carnet de dons, à part des dépenses. Un don compté comme une dépense est un `mouvement` avec un champ `don`, ou une fiche `don` dont `mouvementId` désigne la dépense. Voir `dons.ts`. */
const don = z.strictObject({ jour: jourLibre, montantCentimes: montant.nullable().optional(), genre: z.enum(['zakat', 'sadaqa', 'autre']).nullable().optional(), beneficiaire: court, commentaire: long, mouvementId: z.uuid().nullable().optional(), creeLe: cree });
/** `mois` : durée sans don avant le rappel, 0 ou absent pour aucun. `repousseLe` : jour où le rappel a été mis de côté. */
export const MOIS_SANS_DON = [0, 1, 2, 3, 6, 12] as const;
const reglageDon = z.strictObject({ mois: z.literal(MOIS_SANS_DON).nullable().optional(), repousseLe: jourLibre });
/** Ce qui a été saisi. Le seuil et la part se recalculent (`zakat.ts`). */
const calculZakat = z.strictObject({ jour, metal: z.enum(['or', 'argent']), prixGramme: z.number().positive().max(1_000_000), biensCentimes: z.number().int().nonnegative().max(100_000_000_000_00), creeLe: cree });
/** La rubrique Adhkar est retirée. Les invocations ajoutées et les comptes restent dans la base, les copies et l'archive des Réglages. */
const dhikr = z.strictObject({ nom: titre, texte: long, compte: z.number().int().min(1).max(10_000), source: titre, creeLe: cree });
const dhikrJour = z.strictObject({ dhikr: z.string().min(1).max(60), jour, compte: z.number().int().min(0).max(100_000) });
/** Un cours de la bibliothèque personnelle, avec ses propres notes. La source est obligatoire. */
const cours = z.strictObject({ titre, texte: long, source: titre, lien: lienWeb.nullable().optional(), creeLe: cree });
/** Carte de révision écrite par la personne. La source est obligatoire. */
const carte = z.strictObject({ matiere: z.enum(['tajwid', 'sciences', 'coran', 'arabe', 'autre']), question: z.string().trim().min(1).max(2000), reponse: z.string().trim().min(1).max(5000), source: titre, /** Cours lié, facultatif : les cartes d'avant « Mes cours » restent valables. */ coursId: reference, boite: z.number().int().min(0).max(5), prochaine: jour, creeLe: cree });

/** Le fichier lui-même est chiffré à part. Ces informations restent lisibles, pour les rappels et la recherche. */
const document = z.strictObject({
  nom: titre, categorie: z.enum(['personnel', 'contrat', 'facture', 'justificatif', 'abonnement', 'administratif', 'photo', 'autre']), echeance: jourLibre, parentId: reference, note: long,
  fichierNom: z.string().max(300), mime: z.string().max(150), taille: z.number().int().nonnegative(), creeLe: cree,
});
const bilan = z.strictObject({ periode: z.enum(['jour', 'semaine', 'mois', 'an']), debut: jour, texte: long });

/** « Vue d'ensemble » est retirée. Son réglage n'est plus lu ni écrit, mais reste valable dans la base et dans les copies. */
const BLOCS = ['jour', 'habitudes', 'salat', 'finances', 'coran', 'sport', 'objectifs', 'projets', 'proches', 'semaine', 'corps', 'idees'] as const;
const TAILLES = ['petit', 'moyen', 'grand'] as const;
/** `adhkar` n'est plus proposé, mais reste lisible dans un réglage déjà enregistré. */
const RACCOURCIS = ['idee', 'depense', 'activite', 'evenement', 'lecture', 'adhkar', 'mesure', 'echange', 'document', 'bilan'] as const;
const reglageAccueil = z.strictObject({
  blocs: z.array(z.enum(BLOCS)).max(BLOCS.length),
  /** Blocs proposés au moment du choix : un bloc ajouté plus tard apparaît, un bloc retiré reste retiré. */
  connus: z.array(z.enum(BLOCS)).optional(),
  tailles: z.partialRecord(z.enum(BLOCS), z.enum(TAILLES)).optional(),
  raccourcis: z.array(z.enum(RACCOURCIS)).max(RACCOURCIS.length).optional(),
});

/** Où la lecture d'un ouvrage s'est arrêtée. `haut` : hauteur dans la page, de 0 à 1. */
const lectureOuvrage = z.strictObject({ ouvrage: z.string().regex(/^[a-z0-9-]{1,60}$/), page: z.number().int().min(1).max(5_000), haut: z.number().min(0).max(1), luLe: cree });

/** Révisions d'un ouvrage. Les questions n'en font pas partie : elles viennent du livre ou du carnet gardé avec lui (`revisions.ts`). */
export const GENRES_QUESTION = ['qcm', 'courte', 'ouverte', 'definition', 'comparaison', 'reflexion', 'synthese'] as const;
export const MODES_REVISION = ['tout', 'seance', 'theme', 'definitions', 'ratees', 'travaillees', 'cote', 'reprise'] as const;
export const RESULTATS = ['reussie', 'partielle', 'aRevoir'] as const;
const cleOuvrage = z.string().regex(/^[a-z0-9-]{1,60}$/), cleQuestion = z.string().min(1).max(120), niveauQuestion = z.number().int().min(1).max(3);
/** `cible` : numéro de séance ou nom de thème. `place` : question affichée. Sans `finieLe`, la session peut être reprise. */
const sessionRevision = z.strictObject({
  ouvrage: cleOuvrage, mode: z.enum(MODES_REVISION), cible: z.string().max(200).nullable().optional(), niveau: niveauQuestion.nullable().optional(),
  questions: z.array(cleQuestion).min(1).max(1_000), place: z.number().int().min(0).max(1_000), finieLe: cree.nullable().optional(), creeLe: cree,
});
/** Une réponse donnée. L'énoncé est gardé : l'historique reste lisible si le carnet change. `reponse` vide : « Je ne sais pas ». `resultat` vide : correction vue, pas encore évaluée. */
const reponseRevision = z.strictObject({
  sessionId: z.uuid(), ouvrage: cleOuvrage, question: cleQuestion, enonce: z.string().max(2_000), genre: z.enum(GENRES_QUESTION), niveau: niveauQuestion, notions: z.array(z.string().max(200)).max(20), seances: z.array(z.number().int().min(1)).max(50),
  reponse: z.string().max(10_000).nullable(), choix: z.array(z.number().int().min(0).max(20)).max(20).nullable().optional(), resultat: z.enum(RESULTATS).nullable(), creeLe: cree,
});
const questionDeCote = z.strictObject({ ouvrage: cleOuvrage, question: cleQuestion, creeLe: cree });

/** Ce que la personne note sur un point à vérifier de son cours, comme la réponse de son professeur. `point` : identifiant dans l'inventaire du livre. */
const reponseCours = z.strictObject({ ouvrage: cleOuvrage, point: z.string().regex(/^[a-z0-9-]{1,60}$/), sujet: z.string().min(1).max(300), texte: z.string().trim().min(1).max(5_000), creeLe: cree });

export const CATEGORIES_LIVRE = ['hadith', 'sira', 'prophetes', 'autre'] as const;
/**
 * Un ouvrage de « Ma bibliothèque ». Le PDF n'est pas dans la fiche : il reste à part, sur l'appareil, et `empreinte` le reconnaît.
 * La position de lecture est une fiche `lectureOuvrage`.
 */
const livre = z.strictObject({
  titre, auteur: titre, categorie: z.enum(CATEGORIES_LIVRE), traducteur: court, redacteur: court, reviseur: court, editeur: court, edition: court, note: long,
  pages: z.number().int().min(1).max(5_000), octets: z.number().int().positive(), nomFichier: z.string().min(1).max(300), empreinte: z.string().regex(/^[0-9a-f]{64}$/), creeLe: cree,
});

export const SCHEMAS = { idee, priere, reglagePriere, activite, velo, entretien, planEntretien, reglageSport, mouvement, correction, importBancaire, recurrent, enveloppe, ajustement, solde, coffre, don, reglageDon, calculZakat,
  proche, echange, evenement, suivi, tache, projet, etape, photoProjet, optionProjet, objectif, avancee, habitude, pointage, mesure, lecture, sourate, versetMemo, reglageMemo, pageCoran, signetCoran, reglageCoran, jeune, reglageJeune, rappelJeune, dhikr, dhikrJour, cours, livre, lectureOuvrage, sessionRevision, reponseRevision, questionDeCote, reponseCours, carte, document, bilan, reglageAccueil,
} as const;

export type TypeFiche = keyof typeof SCHEMAS;
export type Idee = z.infer<typeof idee>;
export type NomPriere = (typeof PRIERES)[number];
export type Priere = z.infer<typeof priere>;
export type ReglagePriere = z.infer<typeof reglagePriere>;
export type Sport = (typeof SPORTS)[number];
export type Discipline = (typeof DISCIPLINES)[number];
export type Activite = z.infer<typeof activite>;
export type Velo = z.infer<typeof velo>;
export type Entretien = z.infer<typeof entretien>;
export type PlanEntretien = z.infer<typeof planEntretien>;
export type ReglageSport = z.infer<typeof reglageSport>;
export type Mouvement = z.infer<typeof mouvement>;
export type Recurrent = z.infer<typeof recurrent>;
export type Enveloppe = z.infer<typeof enveloppe>;
export type Ajustement = z.infer<typeof ajustement>;
export type ReglageBudget = Ajustement['avant'];
export type LigneBanque = z.infer<typeof ligneBanque>;
export type Correction = z.infer<typeof correction>;
export type ImportBancaire = z.infer<typeof importBancaire>;
export type Don = z.infer<typeof don>;
export type ReglageDon = z.infer<typeof reglageDon>;
export type CalculZakat = z.infer<typeof calculZakat>;
export type Solde = z.infer<typeof solde>;
export type Coffre = z.infer<typeof coffre>;
export type Proche = z.infer<typeof proche>;
export type Echange = z.infer<typeof echange>;
export type Evenement = z.infer<typeof evenement>;
export type Suivi = z.infer<typeof suivi>;
export type Unite = (typeof UNITES)[number];
export type Tache = z.infer<typeof tache>;
export type Projet = z.infer<typeof projet>;
export type Etape = z.infer<typeof etape>;
export type PhotoProjet = z.infer<typeof photoProjet>;
export type OptionProjet = z.infer<typeof optionProjet>;
export type Objectif = z.infer<typeof objectif>;
export type Avancee = z.infer<typeof avancee>;
export type Habitude = z.infer<typeof habitude>;
export type Pointage = z.infer<typeof pointage>;
export type Mesure = z.infer<typeof mesure>;
export type Lecture = z.infer<typeof lecture>;
export type Sourate = z.infer<typeof sourate>;
export type VersetMemo = z.infer<typeof versetMemo>;
export type EtatVerset = (typeof ETATS_VERSET)[number];
export type ReglageMemo = z.infer<typeof reglageMemo>;
export type PageCoran = z.infer<typeof pageCoran>;
export type SignetCoran = z.infer<typeof signetCoran>;
export type ReglageCoran = z.infer<typeof reglageCoran>;
export type Papier = (typeof PAPIERS)[number];
export type Traduction = (typeof TRADUCTIONS)[number];
export type Jeune = z.infer<typeof jeune>;
export type RappelJeune = z.infer<typeof rappelJeune>;
export type ReglageJeune = z.infer<typeof reglageJeune>;
export type Dhikr = z.infer<typeof dhikr>;
export type DhikrJour = z.infer<typeof dhikrJour>;
export type Cours = z.infer<typeof cours>;
export type Livre = z.infer<typeof livre>;
export type CategorieLivre = (typeof CATEGORIES_LIVRE)[number];
export type LectureOuvrage = z.infer<typeof lectureOuvrage>;
export type SessionRevision = z.infer<typeof sessionRevision>;
export type ReponseRevision = z.infer<typeof reponseRevision>;
export type QuestionDeCote = z.infer<typeof questionDeCote>;
export type ReponseCours = z.infer<typeof reponseCours>;
export type Resultat = (typeof RESULTATS)[number];
export type ModeRevision = (typeof MODES_REVISION)[number];
export type Carte = z.infer<typeof carte>;
export type DocumentFiche = z.infer<typeof document>;
export type Bilan = z.infer<typeof bilan>;
export type Champs = Record<string, unknown>;

export const TYPES_FICHES = Object.keys(SCHEMAS) as [TypeFiche, ...TypeFiche[]];

/** Vérifie une fiche entière, après application d'une modification. */
export function verifierFiche(type: TypeFiche, champs: Champs): { ok: true } | { ok: false; raison: string } {
  const r = SCHEMAS[type].safeParse(champs);
  if (r.success) return { ok: true };
  const p = r.error.issues[0];
  return { ok: false, raison: `${p?.path.join('.') || 'fiche'} : ${p?.message ?? 'valeur invalide'}` };
}
