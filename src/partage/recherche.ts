import { de, type Toutes } from './agenda.ts';
import { nomSourate } from './coran.ts';
import type { Champs, TypeFiche } from './types-fiches.ts';

export interface Trouvaille { id: string; type: TypeFiche; module: string; titre: string; texte: string; page: string; jour: string | null }

const t = (v: unknown) => (typeof v === 'string' ? v : '');
type Lecture = [module: string, page: string, titre: (c: Champs, nom: (id: unknown) => string) => string, champs: string[]];

/** Ce qui se cherche. Les types absents sont des réglages ou de simples coches. */
const QUOI: Partial<Record<TypeFiche, Lecture>> = {
  idee: ['Idées', 'idees', (c) => t(c.texte), ['note', 'lien']],
  activite: ['Sport', 'sport', (c) => t(c.titre) || 'Activité sportive', ['note']],
  velo: ['Sport', 'sport', (c) => t(c.nom), []],
  entretien: ['Sport', 'sport', (c, nom) => [t(c.quoi), nom(c.veloId)].filter(Boolean).join(', '), []],
  mouvement: ['Finances', 'finances', (c, nom) => t(c.libelle) || nom(c.recurrentId) || nom(c.coffreId) || nom(c.enveloppeId) || 'Mouvement', []],
  recurrent: ['Finances', 'finances', (c) => t(c.nom), []],
  enveloppe: ['Finances', 'finances', (c) => t(c.nom), []],
  coffre: ['Finances', 'finances', (c) => t(c.nom), []],
  proche: ['Famille', 'famille', (c) => t(c.nom), ['lien', 'note']],
  echange: ['Famille', 'famille', (c, nom) => `Échange avec ${nom(c.procheId) || 'un proche'}`, ['note']],
  tache: ['Famille', 'famille', (c) => t(c.titre), []],
  evenement: ['Planning', 'calendrier', (c) => t(c.titre), ['lieu', 'note']],
  projet: ['Projets', 'projets', (c) => t(c.nom), ['description', 'objectif', 'lien']],
  objectif: ['Objectifs', 'objectifs', (c) => t(c.nom), ['note']],
  habitude: ['Objectifs', 'objectifs', (c) => t(c.nom), []],
  etape: ['Étapes', 'projets', (c, nom) => [t(c.titre), nom(c.parentId)].filter(Boolean).join(', '), []],
  mesure: ['Corps', 'corps', () => 'Mesures', ['note']],
  lecture: ['Religion', 'religion/coran', (c) => `Lecture, ${nomSourate(Number(c.sourate))}`, []],
  don: ['Religion', 'religion/dons', (c) => t(c.beneficiaire) || 'Don', ['commentaire']],
  calculZakat: ['Religion', 'religion/dons', () => 'Calcul de zakat', []],
  dhikr: ['Religion', 'religion/adhkar', (c) => t(c.nom), ['texte', 'source']],
  carte: ['Religion', 'religion/revisions', (c) => t(c.question), ['reponse', 'source']],
  document: ['Documents', 'documents', (c) => t(c.nom), ['note', 'fichierNom']],
  bilan: ['Bilans', 'bilans', () => 'Bilan', ['texte']],
};

const plat = (x: string) => x.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function lister(toutes: Toutes, noms: Toutes = toutes): Trouvaille[] {
  const connus = new Map<string, string>();
  for (const type of ['velo', 'recurrent', 'enveloppe', 'coffre', 'proche', 'projet', 'objectif'] as const) for (const f of de<{ nom: string }>(noms, type)) connus.set(f.id, f.champs.nom);
  const objectifs = new Set((noms.objectif ?? []).map((o) => o.id));
  return (Object.keys(QUOI) as TypeFiche[]).flatMap((type) => {
    const [module, page, titre, champs] = QUOI[type]!;
    return (toutes[type] ?? []).map(({ id, champs: c }) => ({
      id, type, module, page: type === 'etape' && objectifs.has(String(c.parentId)) ? 'objectifs' : page, titre: titre(c, (x) => connus.get(String(x)) ?? ''),
      texte: champs.map((k) => t(c[k])).filter(Boolean).join(' '), jour: t(c.jour) || t(c.creeLe).slice(0, 10) || t(c.debut) || null,
    }));
  });
}

/** Tous les mots doivent être présents, sans tenir compte des accents. Les titres passent avant les notes. */
export function chercher(liste: Trouvaille[], demande: string): Trouvaille[] {
  const mots = plat(demande).split(/\s+/).filter(Boolean);
  if (!mots.length) return [];
  return liste.map((x) => ({ x, titre: plat(x.titre), tout: plat(`${x.titre} ${x.texte} ${x.module}`) })).filter((r) => mots.every((m) => r.tout.includes(m)))
    .sort((a, b) => Number(mots.every((m) => b.titre.includes(m))) - Number(mots.every((m) => a.titre.includes(m))) || (b.x.jour ?? '').localeCompare(a.x.jour ?? '')).map((r) => r.x);
}
