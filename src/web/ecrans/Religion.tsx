import { useState } from 'react';
import { Boite } from '../composants.tsx';
import { Entete } from '../decor.tsx';
import { SANS_COMPTE } from '../etat.ts';
import { Icone, type NomIcone } from '../icones.tsx';
import { useEtroit } from '../panneaux.tsx';
import { useVue } from './cours/vues.ts';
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

/** Sur téléphone, une seule ligne : le nom de la rubrique ouvre les six. La place gagnée va au contenu. */
function TeteCompacte({ ici }: { ici: string }) {
  const [ouvert, setOuvert] = useState(false), [, nom, , icone] = PARTIES.find(([k]) => k === ici)!;
  return (
    <header className="entete tete-r">
      <DecorMemo />
      <h1><button type="button" aria-haspopup="dialog" title="Changer de rubrique" onClick={() => setOuvert(true)}><Icone nom={icone} taille={22} />{nom}<Icone nom="bas" taille={20} /></button></h1>
      {ouvert && <Boite titre="Religion" fermer={() => setOuvert(false)}><div onClick={(e) => { if ((e.target as Element).closest('a')) setOuvert(false); }}><Onglets ici={ici} /></div></Boite>}
    </header>
  );
}

export function Religion({ partie }: { partie: string | undefined }) {
  const [ici, , Ecran] = PARTIES.find(([k]) => k === partie) ?? PARTIES[0]!;
  const etroit = useEtroit(), vue = useVue();
  useBarreDuBas();
  // Une vue ouverte du livre de cours est une lecture : elle défile, sans l'en-tête.
  const tient = ici === 'cours' && vue ? '' : ' tient-r';
  const tete = (grande: React.ReactNode) => (etroit ? <TeteCompacte key={ici} ici={ici} /> : grande);
  if (ici === 'jeunes') return <main className="page religion page-vert page-jeunes tient-r">{tete(<Tete ici={ici} icone="calendrier" titre="Jeûnes" mot="Suivi de mes jeûnes volontaires, à mon rythme." />)}<Jeunes /></main>;
  if (ici === 'bibliotheque') return <MaBibliotheque>{tete(<Tete ici={ici} icone="bibliotheque" titre="Ma bibliothèque" mot="Vos ouvrages religieux, pour lire et consulter librement." />)}</MaBibliotheque>;
  return (
    <main className={`page religion page-vert${ici === 'memorisation' ? ' page-memo' : ici === 'cours' ? ' page-cours' : ici === 'revisions' && SANS_COMPTE ? ' page-cours page-revisions' : ''}${tient}`}>
      {tete(<Tete ici={ici} />)}
      <Ecran />
    </main>
  );
}
