import { idFixe } from './salat.ts';
import type { Avancee, Dhikr, DhikrJour, DocumentFiche, Etape, Idee, Mesure, Objectif, Projet } from './types-fiches.ts';

interface Gardee<T> { id: string; champs: T; supprimee: boolean }
export interface Anciennes { idee: Gardee<Idee>[]; objectif: Gardee<Objectif>[]; avancee: Gardee<Avancee>[]; etape: Gardee<Etape>[]; document: Gardee<DocumentFiche>[]; projet: Gardee<Projet>[]; mesure: Gardee<Mesure>[]; dhikr: Gardee<Dhikr>[]; dhikrJour: Gardee<DhikrJour>[] }

const SITUATIONS: Record<Objectif['statut'], string> = { actif: 'En cours', pause: 'En pause', atteint: 'Atteint', clos: 'Clos' };
const HORIZONS: Record<Objectif['horizon'], string> = { 3: '3 mois', 6: '6 mois', 12: '12 mois', libre: 'Libre' };
const date = (j: string | null | undefined) => (j ? j.slice(0, 10).split('-').reverse().join('/') : null);
const ligne = (nom: string, v: string | null | undefined) => (v ? [`${nom} : ${v}`] : []);
const corbeille = (f: { supprimee: boolean }) => (f.supprimee ? ' (dans la corbeille)' : '');

const cm = (mm: number | null | undefined) => (mm == null ? null : `${(mm / 10).toLocaleString('fr-FR')} cm`);
/** Ce qu'une fiche `mesure` contient en dehors du poids, qui reste suivi dans Sport. */
export const autresMesures = (m: Mesure): string[] => [
  ...ligne('Sommeil', m.sommeilMin == null ? null : `${Math.floor(m.sommeilMin / 60)} h ${String(m.sommeilMin % 60).padStart(2, '0')}`), ...ligne('Récupération', m.recuperation && `${m.recuperation} sur 5`),
  ...ligne('Tour de taille', cm(m.tailleMm)), ...ligne('Hanches', cm(m.hanchesMm)), ...ligne('Poitrine', cm(m.poitrineMm)), ...ligne('Bras', cm(m.brasMm)), ...ligne('Cuisse', cm(m.cuisseMm)), ...ligne('Note', m.note),
];

/** Invocations que l'ancienne rubrique Adhkar proposait : leurs comptes ne gardent que l'identifiant. Nom et source, pour les nommer. */
const PROPOSEES = new Map(([['Subḥāna Llāh', 'Sahih Muslim 597'], ['Al-ḥamdu li-Llāh', 'Sahih Muslim 597'], ['Allāhu akbar', 'Sahih Muslim 597'], ['Subḥāna Llāhi wa bi-ḥamdih', 'Sahih al-Bukhari 6405'], ['Sayyid al-istighfār', 'Sahih al-Bukhari 6306']] as const).map(([nom, source], i) => [idFixe(2, i + 1), { nom, source }]));

/** Idées, objectifs, documents, invocations, sommeil et mensurations des rubriques retirées, dans un texte lisible partout. Le contenu des fichiers chiffrés n'y est pas. */
function invocations(t: Anciennes): string[][] {
  const comptes = (id: string) => t.dhikrJour.filter((c) => c.champs.dhikr === id && c.champs.compte > 0).sort((a, b) => a.champs.jour.localeCompare(b.champs.jour)).map((c) => `  Compté le ${date(c.champs.jour)} : ${c.champs.compte}${corbeille(c)}`);
  const perso = [...t.dhikr].sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe)).map((d) => [`- ${d.champs.nom}${corbeille(d)}`, ...ligne('Texte', d.champs.texte), `Nombre de fois : ${d.champs.compte}`, `Source : ${d.champs.source}`, ...comptes(d.id)]);
  // Un compte dont l'invocation n'existe plus reste dans l'archive, sans nom.
  const autres = [...new Set(t.dhikrJour.map((c) => c.champs.dhikr))].filter((id) => !t.dhikr.some((d) => d.id === id) && comptes(id).length);
  return [...perso, ...autres.map((id) => { const p = PROPOSEES.get(id); return [`- ${p?.nom ?? 'Invocation non renseignée'}`, ...ligne('Source', p?.source), ...comptes(id)]; })];
}

export function archiver(t: Anciennes): string {
  const bloc = (nom: string, l: string[][]) => (l.length ? [`${nom} (${l.length})`, '', ...l.flatMap((x) => [...x, ''])] : []);
  const parDate = <T extends { creeLe: string }>(l: Gardee<T>[]) => [...l].sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe));
  return ['Siloto : archive des anciennes rubriques', '',
    ...bloc('IDÉES', parDate(t.idee).map((i) => [`- ${i.champs.texte}${corbeille(i)}`, ...ligne('Note', i.champs.note), ...ligne('Lien', i.champs.lien), ...(i.champs.epinglee ? ['Épinglée'] : []), ...ligne('Notée le', date(i.champs.creeLe))])),
    ...bloc('OBJECTIFS', parDate(t.objectif).map((o) => {
      const c = o.champs, unite = c.unite ? ` ${c.unite}` : '';
      return [`- ${c.nom}${corbeille(o)}`, `Situation : ${SITUATIONS[c.statut]}`, `Horizon : ${HORIZONS[c.horizon]}`, ...ligne('Début', date(c.debut)), ...ligne('Fin', date(c.fin)), ...ligne('Cible', c.cible == null ? null : `${c.cible.toLocaleString('fr-FR')}${unite}`), ...ligne('Note', c.note),
        ...t.avancee.filter((a) => a.champs.objectifId === o.id).sort((a, b) => a.champs.jour.localeCompare(b.champs.jour)).map((a) => `  Avancée du ${date(a.champs.jour)} : ${a.champs.valeur.toLocaleString('fr-FR')}${unite}${corbeille(a)}`),
        ...parDate(t.etape).filter((e) => e.champs.parentId === o.id).map((e) => `  Étape : ${e.champs.titre}, ${e.champs.faite ? 'faite' : 'à faire'}${e.champs.jour ? `, ${date(e.champs.jour)}` : ''}${corbeille(e)}`)];
    })),
    ...bloc('DOCUMENTS', parDate(t.document).map((d) => [`- ${d.champs.nom}${corbeille(d)}`, `Fichier : ${d.champs.fichierNom}`, `Catégorie : ${d.champs.categorie}`, ...ligne('Échéance', date(d.champs.echeance)), ...ligne('Projet', t.projet.find((p) => p.id === d.champs.parentId)?.champs.nom), ...ligne('Note', d.champs.note)])),
    ...bloc('INVOCATIONS', invocations(t)),
    ...bloc('SOMMEIL ET MENSURATIONS', t.mesure.map((m) => ({ jour: m.champs.jour, l: autresMesures(m.champs) })).filter((m) => m.l.length).sort((x, y) => x.jour.localeCompare(y.jour)).map((m) => [`- ${date(m.jour)}`, ...m.l])),
  ].join('\r\n');
}
