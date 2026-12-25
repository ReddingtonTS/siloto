import { Entete } from '../decor.tsx';
import { SANS_COMPTE } from '../etat.ts';
import { Icone, type NomIcone } from '../icones.tsx';
import { useBarreDuBas } from './sport/commun.tsx';
import { LectureCoran } from './religion/Coran.tsx';
import { Cours } from './religion/Cours.tsx';
import { Jeunes } from './religion/Jeunes.tsx';
import { MaBibliotheque } from './religion/MaBibliotheque.tsx';
import { DecorMemo } from './religion/DecorMemo.tsx';
import { Memorisation } from './religion/Memorisation.tsx';
import { Revisions } from './religion/Revisions.tsx';

const PARTIES: readonly (readonly [string, string, () => React.ReactNode, NomIcone])[] = [['coran', 'Lecture', LectureCoran, 'livre'], ['memorisation', 'Mémorisation', Memorisation, 'menu'], ['jeunes', 'Jeûnes', Jeunes, 'lever'], ['cours', 'Mes cours', Cours, 'etude'], ['revisions', 'Révisions', Revisions, 'repeter'],
  // Les livres restent sur l'appareil : la rubrique n'existe que dans la version sans compte.
  ...(SANS_COMPTE ? [['bibliotheque', 'Ma bibliothèque', () => null, 'bibliotheque'] as const] : [])];

const Onglets = ({ ici }: { ici: string }) => <div className="onglets parties-r" role="group" aria-label="Parties de Religion">{PARTIES.map(([k, n, , i]) => <a key={k} href={`#/religion/${k}`} aria-current={k === ici ? 'page' : undefined}><Icone nom={i} taille={18} />{n}</a>)}</div>;

/** Le même en-tête sur toutes les parties : seuls le titre, la phrase et l'icône changent. */
const Tete = ({ ici, titre = 'Religion', mot = 'Un temps pour lire, réciter et apprendre', icone = 'livre' }: { ici: string; titre?: string; mot?: string; icone?: NomIcone }) => <Entete teinte="religion" icone={icone} titre={titre} mot={mot}><Onglets ici={ici} /><DecorMemo /></Entete>;

export function Religion({ partie }: { partie: string | undefined }) {
  const [ici, , Ecran] = PARTIES.find(([k]) => k === partie) ?? PARTIES[0]!;
  useBarreDuBas();
  if (ici === 'jeunes') return <main className="page religion page-vert page-jeunes"><Tete ici={ici} icone="calendrier" titre="Jeûnes" mot="Suivi de mes jeûnes volontaires, à mon rythme." /><Jeunes /></main>;
  if (ici === 'bibliotheque') return <MaBibliotheque><Tete ici={ici} icone="bibliotheque" titre="Ma bibliothèque" mot="Vos ouvrages religieux, pour lire et consulter librement." /></MaBibliotheque>;
  return (
    <main className={`page religion page-vert${ici === 'memorisation' ? ' page-memo' : ici === 'cours' ? ' page-cours' : ici === 'revisions' && SANS_COMPTE ? ' page-cours page-revisions' : ''}`}>
      <Tete ici={ici} />
      <Ecran />
    </main>
  );
}
