import type { LectureOuvrage } from '../../../partage/types-fiches.ts';
import { local } from '../../base-locale.ts';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';

/** Session quittée un instant pour lire un passage, et endroit où en était la lecture du livre. */
let depart: { session: string; lecture: { id: string; champs: LectureOuvrage } | null } | null = null;

export async function partirLire(session: string, ouvrage: string) {
  depart = { session, lecture: null };
  const f = (await local.fiches.where('type').equals('lectureOuvrage').toArray()).filter((x) => !x.supprimeLe && x.champs.ouvrage === ouvrage).sort((a, b) => String(b.champs.luLe).localeCompare(String(a.champs.luLe)))[0];
  if (f && depart) depart.lecture = { id: f.id, champs: f.champs as unknown as LectureOuvrage };
}
/** De retour dans la session : consulter un passage ne doit pas déplacer la lecture en cours. */
export function revenir() {
  const l = depart?.lecture;
  depart = null;
  if (l) void saisir('lectureOuvrage', l.id, 'modifier', l.champs);
}

/** Posé par-dessus le lecteur, qui n'est pas modifié. */
export function RetourRevision() {
  return depart && <a className="retour-revision" href={`#/religion/revisions/session/${depart.session}`}><Icone nom="avant" taille={18} />Retour à la révision</a>;
}
