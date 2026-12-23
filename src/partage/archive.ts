import type { Avancee, DocumentFiche, Etape, Idee, Objectif, Projet } from './types-fiches.ts';

interface Gardee<T> { id: string; champs: T; supprimee: boolean }
export interface Anciennes { idee: Gardee<Idee>[]; objectif: Gardee<Objectif>[]; avancee: Gardee<Avancee>[]; etape: Gardee<Etape>[]; document: Gardee<DocumentFiche>[]; projet: Gardee<Projet>[] }

const SITUATIONS: Record<Objectif['statut'], string> = { actif: 'En cours', pause: 'En pause', atteint: 'Atteint', clos: 'Clos' };
const HORIZONS: Record<Objectif['horizon'], string> = { 3: '3 mois', 6: '6 mois', 12: '12 mois', libre: 'Libre' };
const date = (j: string | null | undefined) => (j ? j.slice(0, 10).split('-').reverse().join('/') : null);
const ligne = (nom: string, v: string | null | undefined) => (v ? [`${nom} : ${v}`] : []);
const corbeille = (f: { supprimee: boolean }) => (f.supprimee ? ' (dans la corbeille)' : '');

/** Idées, objectifs et documents des rubriques retirées, dans un texte lisible partout. Le contenu des fichiers chiffrés n'y est pas. */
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
  ].join('\r\n');
}
