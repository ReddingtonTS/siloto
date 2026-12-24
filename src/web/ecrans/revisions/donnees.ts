import { useMemo } from 'react';
import { pluriel } from '../../../partage/bilans.ts';
import { estExtraite, questionsDeDefinition, schemaCarnet, verifierCarnet, type Question } from '../../../partage/revisions.ts';
import type { ModeRevision, QuestionDeCote, ReponseRevision, Resultat, SessionRevision } from '../../../partage/types-fiches.ts';
import { local } from '../../base-locale.ts';
import { marquer } from '../../compte/suivi.ts';
import { visibles, type F } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { ErreurOuvrage, reglesDe, useCles, useOuvrage, type OuvragePret } from '../cours/ouvrages.ts';

export const GENRES: Record<Question['genre'], string> = { qcm: 'Choix multiples', courte: 'Réponse courte', ouverte: 'Question ouverte', definition: 'Définition', comparaison: 'Comparaison', reflexion: 'Réflexion', synthese: 'Synthèse' };
export const NIVEAUX = ['Facile', 'Intermédiaire', 'Difficile'] as const;
export const NOMS_RESULTATS: Record<Resultat, string> = { reussie: 'Réussie', partielle: 'En partie', aRevoir: 'À retravailler' };

export function nomDeSession(s: Pick<SessionRevision, 'mode' | 'cible' | 'niveau'>): string {
  const noms: Record<ModeRevision, string> = { tout: 'Toutes les séances', seance: `Séance ${s.cible ?? ''}`, theme: s.cible ?? 'Un thème', definitions: 'Définitions', ratees: s.cible ? `Reprise : ${s.cible}` : 'Questions à retravailler', travaillees: s.cible ?? 'Notions déjà travaillées', cote: 'Questions mises de côté', reprise: s.cible ? `Reprise : ${s.cible}` : 'Reprise des erreurs' };
  return `${noms[s.mode]}${s.niveau ? `, niveau ${NIVEAUX[s.niveau - 1]!.toLowerCase()}` : ''}`;
}

/** Les questions d'un livre. Les extraits du carnet sont contrôlés à chaque ouverture : une question non vérifiée n'est jamais posée. */
export function useQuestions(ouvrage: OuvragePret | null | undefined) {
  return useMemo(() => {
    if (!ouvrage) return null;
    const { index, carnet, cle } = ouvrage, ecrites = carnet ? verifierCarnet(index, carnet) : { questions: [], refusees: [] };
    const questions = [...ecrites.questions, ...questionsDeDefinition(index, reglesDe(cle), carnet?.avis)];
    return { questions, refusees: ecrites.refusees, parId: new Map(questions.map((q) => [q.id, q])) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvrage?.empreinte, ouvrage?.index.version, ouvrage?.carnet?.edition, ouvrage?.carnet?.ajouteLe]);
}

/** Le premier livre de la bibliothèque et tout ce qui s'y rattache. `ouvrage` à `null` : aucun livre. */
export function useRevisions(cle?: string) {
  const cles = useCles(), choisie = cle ?? cles?.[0] ?? '', { ouvrage, altere } = useOuvrage(choisie), q = useQuestions(ouvrage);
  const s = useFiches('sessionRevision'), r = useFiches('reponseRevision'), c = useFiches('questionDeCote');
  const sessions = useMemo(() => s && visibles<SessionRevision>(s).filter((x) => x.champs.ouvrage === choisie).sort((a, b) => b.champs.creeLe.localeCompare(a.champs.creeLe)), [s, choisie]);
  const reponses = useMemo(() => r && visibles<ReponseRevision>(r).filter((x) => x.champs.ouvrage === choisie).sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe)), [r, choisie]);
  const cotes = useMemo(() => c && visibles<QuestionDeCote>(c).filter((x) => x.champs.ouvrage === choisie), [c, choisie]);
  return { cle: choisie, ouvrage: cles && !cles.length ? null : ouvrage, altere, q, sessions, reponses, cotes, pret: !!q && !!sessions && !!reponses && !!cotes };
}
export type Revisions = ReturnType<typeof useRevisions>;

/** Enregistre la session puis l'ouvre. */
export async function commencer(ouvrage: string, mode: ModeRevision, questions: Question[], plus: { cible?: string | null; niveau?: number | null } = {}) {
  const id = crypto.randomUUID();
  await saisir('sessionRevision', id, 'modifier', { ouvrage, mode, cible: plus.cible ?? null, niveau: plus.niveau ?? null, questions: questions.map((q) => q.id), place: 0, finieLe: null, creeLe: new Date().toISOString() });
  location.hash = `#/religion/revisions/session/${id}`;
}

/** Contrôle le carnet choisi et chacun de ses extraits, puis le range avec le livre. En cas de doute, rien n'est enregistré. */
export async function importerCarnet(fichier: File, ouvrage: OuvragePret): Promise<number> {
  let brut: unknown;
  try { brut = JSON.parse(await fichier.text()); } catch { throw new ErreurOuvrage("Ce fichier n'est pas un carnet de questions de Siloto. Rien n'a été enregistré."); }
  const c = schemaCarnet.safeParse(brut);
  if (!c.success) throw new ErreurOuvrage("Ce fichier n'est pas un carnet de questions de Siloto, ou il est incomplet. Rien n'a été enregistré.");
  if (c.data.empreinte !== ouvrage.empreinte) throw new ErreurOuvrage("Ce carnet a été écrit pour un autre livre. Rien n'a été enregistré.");
  const { questions, refusees } = verifierCarnet(ouvrage.index, c.data);
  if (refusees.length) throw new ErreurOuvrage(`${pluriel(refusees.length, 'question cite', 'questions citent')} un passage introuvable dans votre livre. Rien n'a été enregistré.`);
  await local.ouvrages.update(ouvrage.cle, { carnet: { ...c.data, ajouteLe: new Date().toISOString() } });
  await marquer(local, [`carnet:${ouvrage.cle}`]);
  return questions.length;
}

/** À l'affichage seulement : un signe double ou un guillemet ne passe pas seul à la ligne. */
export const insecable = (t: string) => t.replace(/ (?=[:;?!»%])/g, '\u00a0').replace(/« /g, '«\u00a0');
export const jour = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
export const heure = (d: string) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const ACCUEIL = '#/religion/revisions', adresseHistorique = (session: string, place?: number) => `${ACCUEIL}/historique/${session}${place === undefined || place < 0 ? '' : `/${place}`}`;
export const nomOrigine = (q: Pick<Question, 'genre'>) => (estExtraite(q) ? 'Définition du cours' : 'Question rédigée');
/** Les réponses d'une session, une seule par question : la dernière. */
export const reponsesDe = (session: string, reponses: F<ReponseRevision>[]) => [...new Map(reponses.filter((x) => x.champs.sessionId === session).map((x) => [x.champs.question, x])).values()];
export const compter = (l: F<ReponseRevision>[]) => { const n = (r: Resultat) => l.filter((x) => x.champs.resultat === r).length; return { reussie: n('reussie'), partielle: n('partielle'), aRevoir: n('aRevoir') }; };
/** Une session sans fin notée, avec au moins une question sans réponse évaluée. */
export const enCours = (s: { id: string; champs: SessionRevision }, reponses: F<ReponseRevision>[]) => !s.champs.finieLe && reponsesDe(s.id, reponses).filter((x) => x.champs.resultat).length < s.champs.questions.length;
