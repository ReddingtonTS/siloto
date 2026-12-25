import { joursEntre, tombe } from './agenda.ts';
import { idReglement } from './finances.ts';
import { dateDe, decaler } from './salat.ts';
import type { Echange, Evenement, Proche, Suivi } from './types-fiches.ts';

type A<T> = { id: string; champs: T };
export type Contact = Echange['genre'];

export const NOMS_CONTACT: Record<Contact, string> = { appel: 'Appel', message: 'Message', visite: 'Visite', autre: 'Autre' };
const FAITS: Record<Contact, string> = { appel: 'Appelé', message: 'Message envoyé', visite: 'Visite effectuée', autre: 'C’est fait' };
/** Ce que la personne indique après un contact. */
export const motFait = (e: Pick<Evenement, 'contact' | 'contactFait'>) => (e.contact === 'autre' && e.contactFait) || FAITS[e.contact ?? 'autre'];
export const nomEchange = (e: Pick<Echange, 'genre' | 'genreNom'>) => e.genreNom || (e.genre === 'autre' ? 'Contact' : FAITS[e.genre]);
/** Titre proposé pour un rappel. La personne peut le changer. */
export const titreContact = (contact: Contact, nom: string, personnalise?: string | null) => (contact === 'autre' && personnalise ? `${personnalise}, ${nom}` : { appel: `Appeler ${nom}`, message: `Écrire à ${nom}`, visite: `Rendre visite à ${nom}`, autre: `Prendre des nouvelles de ${nom}` }[contact]);

/** Ce que Famille organise : les moments et les prises de nouvelles. Ce sont des événements du Planning, sans copie. */
export const estFamille = (e: Evenement) => !!e.contact || e.genre === 'famille' || e.genre === 'couple';

/** Le contact noté depuis un rappel : un seul par date prévue. Il ne partage pas l'identifiant du suivi, d'où le « 8 ». */
export const idContact = (evenementId: string, prevuLe: string) => { const i = idReglement(evenementId, prevuLe); return `${i.slice(0, 14)}8${i.slice(15)}`; };

const UNITES = { jour: ['jour', 'jours'], semaine: ['semaine', 'semaines'], mois: ['mois', 'mois'], an: ['an', 'ans'] } as const;
export function direRepetition(e: Pick<Evenement, 'repetition' | 'tousLes'>): string {
  if (e.repetition === 'jamais') return 'Une seule fois';
  const n = e.tousLes ?? 1;
  return n > 1 ? `Tous les ${n} ${UNITES[e.repetition][1]}` : { jour: 'Chaque jour', semaine: 'Chaque semaine', mois: 'Chaque mois', an: 'Chaque année' }[e.repetition];
}

/** La première date à partir d'un jour donné. Trois ans suffisent à trouver un anniversaire ou une visite annuelle. */
export function prochaineDate(e: Evenement, des: string): string | null {
  if (e.pause) return null;
  if (e.repetition === 'jamais') return e.jour >= des ? e.jour : null;
  for (let j = des < e.jour && !e.reports?.length ? e.jour : des, fin = decaler(j, 1100); j <= fin; j = decaler(j, 1)) if (tombe(e, j)) return j;
  return null;
}

/** Une date passée et pas encore notée reste proposée un moment, le temps de répondre ou de reporter. Ensuite, elle s'efface d'elle-même. */
const SOUVENIR = { jamais: 30, repete: 3 };
/** La date à montrer pour un événement : une date récente encore ouverte, sinon la prochaine qui n'est pas déjà faite. */
export function aMontrer(e: Evenement, faits: Set<string>, aujourdhui: string): string | null {
  if (e.pause) return null;
  for (let j = aujourdhui, fin = decaler(aujourdhui, -(e.repetition === 'jamais' ? SOUVENIR.jamais : SOUVENIR.repete)); j >= fin; j = decaler(j, -1)) if (tombe(e, j)) { if (!faits.has(j)) return j; break; }
  for (let j = prochaineDate(e, decaler(aujourdhui, 1)); j; j = prochaineDate(e, decaler(j, 1))) if (!faits.has(j)) return j;
  return null;
}
export const faitsDe = (id: string, suivis: A<Suivi>[]) => new Set(suivis.filter((s) => s.champs.evenementId === id && s.champs.fait).map((s) => s.champs.jour));

export interface Vue { id: string; e: Evenement; jour: string }
/** Les moments ou les rappels à montrer, du plus proche au plus lointain. */
export const aVenir = (l: A<Evenement>[], suivis: A<Suivi>[], aujourdhui: string): Vue[] => l.flatMap(({ id, champs: e }) => { const jour = aMontrer(e, faitsDe(id, suivis), aujourdhui); return jour ? [{ id, e, jour }] : []; })
  .sort((a, b) => a.jour.localeCompare(b.jour) || (a.e.heure ?? '').localeCompare(b.e.heure ?? '') || a.e.titre.localeCompare(b.e.titre, 'fr'));

/** Reporte une seule date. Une répétition garde son rythme : seule cette date se déplace. */
export function reporter(e: Evenement, jour: string, vers: string): Pick<Evenement, 'jour'> | Pick<Evenement, 'reports'> {
  if (e.repetition === 'jamais') return { jour: vers };
  const deja = (e.reports ?? []).find((r) => r.vers === jour), autres = (e.reports ?? []).filter((r) => r !== deja), origine = deja?.jour ?? jour;
  return { reports: origine === vers ? autres : [...autres, { jour: origine, vers }] };
}

export const dernierContact = (id: string, echanges: A<Echange>[]) => echanges.filter((e) => e.champs.procheId === id).map((e) => e.champs.jour).sort().at(-1) ?? null;
/** « il y a 7 jours ». */
export function ilYA(jour: string, aujourdhui: string): string {
  const n = joursEntre(jour, aujourdhui);
  return n <= 0 ? 'aujourd’hui' : n === 1 ? 'hier' : `il y a ${n} jours`;
}
export const dans = (jour: string, aujourdhui: string): string => {
  const n = joursEntre(aujourdhui, jour);
  return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : n > 1 ? `Dans ${n} jours` : `Prévu le ${dateDe(jour).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
};

export type Statut = { genre: 'rappel'; vue: Vue; texte: string } | { genre: 'nouvelles' | 'aJour'; texte: string } | null;
/** Ce qui s'affiche à côté d'un proche : son rappel, sinon le délai qu'elle ou il a. Rien si la personne n'a rien demandé. */
export function statut({ id, champs: p }: A<Proche>, evenements: A<Evenement>[], suivis: A<Suivi>[], echanges: A<Echange>[], aujourdhui: string): Statut {
  const [vue] = aVenir(evenements.filter((e) => e.champs.contact && e.champs.procheIds?.includes(id)), suivis, aujourdhui);
  if (vue) return { genre: 'rappel', vue, texte: `${dans(vue.jour, aujourdhui)} : ${vue.e.titre[0]!.toLowerCase()}${vue.e.titre.slice(1)}` };
  if (!p.frequenceJours) return null;
  return decaler(dernierContact(id, echanges) ?? p.creeLe.slice(0, 10), p.frequenceJours) <= aujourdhui ? { genre: 'nouvelles', texte: 'Peut-être prendre des nouvelles' } : { genre: 'aJour', texte: 'Contact à jour' };
}

/** Sans heure choisie, un rappel est compté depuis 9 h. */
export const HEURE_DEFAUT = '09:00';
export interface Alerte { cle: string; texte: string }
/** Un rappel par date, heure et délai : les changer permet d'être prévenu de nouveau. */
export const cleAlerte = (id: string, e: Evenement, j: string) => `${id} ${j} ${e.heure ?? ''} ${e.rappelMinutes}`;
export const texteAlerte = (e: Evenement, j: string, aujourdhui: string) => `${e.titre}, ${dans(j, aujourdhui).toLowerCase()}${e.heure ? ` à ${e.heure.replace(':', ' h ')}` : ''}`;
/** Les rappels à proposer maintenant : de l'heure choisie jusqu'à deux heures après le début, ou jusqu'au soir sans heure. */
export function alertes(l: A<Evenement>[], suivis: A<Suivi>[], maintenant: Date, aujourdhui: string): Alerte[] {
  return l.flatMap(({ id, champs: e }) => {
    if (!estFamille(e) || e.pause || e.rappelMinutes == null) return [];
    const faits = faitsDe(id, suivis), r: Alerte[] = [];
    for (let j = aujourdhui, fin = decaler(aujourdhui, Math.ceil(e.rappelMinutes / 1440) + 1); j <= fin; j = decaler(j, 1)) {
      if (!tombe(e, j) || faits.has(j)) continue;
      const debut = new Date(`${j}T${e.heure ?? HEURE_DEFAUT}:00`).getTime(), t = maintenant.getTime(), limite = e.heure ? debut + 7_200_000 : new Date(`${j}T21:00:00`).getTime();
      if (t >= debut - e.rappelMinutes * 60_000 && t <= limite) r.push({ cle: cleAlerte(id, e, j), texte: texteAlerte(e, j, aujourdhui) });
    }
    return r;
  });
}
