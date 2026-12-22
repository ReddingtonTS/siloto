import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ErreurReseau, lire } from './api.ts';
import { lireMeta, local } from './base-locale.ts';
import { Accueil } from './ecrans/Accueil.tsx';
import { Finances } from './ecrans/Finances.tsx';
import { Bilans } from './ecrans/Bilans.tsx';
import { Calendrier } from './ecrans/Calendrier.tsx';
import { Corps } from './ecrans/Corps.tsx';
import { Documents } from './ecrans/Documents.tsx';
import { Famille } from './ecrans/Famille.tsx';
import { Objectifs } from './ecrans/Objectifs.tsx';
import { Projets } from './ecrans/Projets.tsx';
import { Recherche } from './ecrans/Recherche.tsx';
import { Religion } from './ecrans/Religion.tsx';
import { Idees, Noter } from './ecrans/Idees.tsx';
import { Reglages } from './ecrans/Reglages.tsx';
import { Salat } from './ecrans/Salat.tsx';
import { Sport } from './ecrans/Sport.tsx';
import { Seuil } from './ecrans/Seuil.tsx';
import { SANS_COMPTE, useSynchroAutomatique } from './etat.ts';
import { Bienvenue } from './sans-compte/Bienvenue.tsx';
import { ReglagesSansCompte } from './sans-compte/ReglagesSansCompte.tsx';
import { Icone, Logo, type NomIcone } from './icones.tsx';

type Phase = 'chargement' | 'indisponible' | 'installation' | 'connexion' | 'ouvert';

export function Application() {
  const [phase, setPhase] = useState<Phase>('chargement');
  const [nom, setNom] = useState('');

  const verifier = useCallback(async () => {
    if (SANS_COMPTE) {
      const prenom = await lireMeta<string>(local, 'nom');
      setNom(prenom ?? '');
      return setPhase(prenom === undefined ? 'installation' : 'ouvert');
    }
    try {
      const e = await lire<{ installe: boolean; connecte: boolean; nom?: string }>('/etat');
      if (e.connecte) {
        await local.meta.put({ cle: 'nom', valeur: e.nom });
        setNom(e.nom ?? '');
      }
      setPhase(e.connecte ? 'ouvert' : e.installe ? 'connexion' : 'installation');
    } catch (e) {
      // Sans réseau, un appareil déjà connecté garde l'accès à sa copie locale.
      const connu = await lireMeta<string>(local, 'nom');
      if (connu !== undefined && e instanceof ErreurReseau) {
        setNom(connu);
        setPhase('ouvert');
      } else setPhase('indisponible');
    }
  }, []);
  useEffect(() => void verifier(), [verifier]);
  const deconnecte = useCallback(() => setPhase('connexion'), []);

  if (phase === 'chargement') return null;
  if (phase === 'ouvert') return <Ouverte nom={nom} deconnecte={deconnecte} efface={() => void verifier()} />;
  if (SANS_COMPTE) return <Bienvenue suite={() => void verifier()} />;
  return <Seuil phase={phase} suite={() => void verifier()} />;
}

const surAdresse = (f: () => void) => (addEventListener('hashchange', f), () => removeEventListener('hashchange', f));

/** `second` : regroupé sous « Plus » sur téléphone, toujours visible sur ordinateur. */
const MENU: { page: string; nom: string; icone: NomIcone; second?: true }[] = [
  { page: '', nom: 'Accueil', icone: 'accueil' },
  { page: 'salat', nom: 'Salat', icone: 'salat' },
  { page: 'noter', nom: 'Noter vite', icone: 'plus' },
  { page: 'sport', nom: 'Sport', icone: 'sport' },
  { page: 'calendrier', nom: 'Calendrier', icone: 'calendrier', second: true },
  { page: 'finances', nom: 'Finances', icone: 'finances', second: true },
  { page: 'religion', nom: 'Religion', icone: 'livre', second: true },
  { page: 'famille', nom: 'Famille', icone: 'famille', second: true },
  { page: 'projets', nom: 'Projets', icone: 'projet', second: true },
  { page: 'objectifs', nom: 'Objectifs', icone: 'objectif', second: true },
  { page: 'corps', nom: 'Corps', icone: 'corps', second: true },
  // Le coffre-fort vit sur l'appareil : la version avec comptes n'envoie pas encore de fichiers.
  ...(SANS_COMPTE ? [{ page: 'documents', nom: 'Documents', icone: 'document', second: true } as const] : []),
  { page: 'idees', nom: 'Idées', icone: 'idee', second: true },
  { page: 'bilans', nom: 'Bilans', icone: 'bilan', second: true },
  { page: 'recherche', nom: 'Recherche', icone: 'recherche', second: true },
  { page: 'reglages', nom: 'Réglages', icone: 'reglages', second: true },
];

function Plus() {
  return (
    <main className="page">
      <div className="tete"><h1>Plus</h1></div>
      <div className="grille tuiles">{MENU.filter((m) => m.second).map((m) => <a key={m.page} className="carte lien" href={`#/${m.page}`}><span className="tuile"><Icone nom={m.icone} /></span><strong>{m.nom}</strong></a>)}</div>
    </main>
  );
}

function Ouverte({ nom, deconnecte, efface }: { nom: string; deconnecte: () => void; efface: () => void }) {
  useSynchroAutomatique(deconnecte);
  const [page = '', detail] = useSyncExternalStore(surAdresse, () => location.hash.replace(/^#\/?/, '')).split('/');
  useEffect(() => {
    // Accolades nécessaires : scrollTo renvoie une promesse dans les navigateurs récents.
    scrollTo(0, 0);
  }, [page]);
  const ecran = () => {
    switch (page) {
      case 'salat': return <Salat />;
      case 'sport': return <Sport />;
      case 'corps': return <Corps />;
      case 'finances': return <Finances key={detail} saisieRapide={detail === 'depense'} />;
      case 'calendrier': return <Calendrier moment={detail === 'moment'} />;
      case 'religion': return <Religion partie={detail} />;
      case 'famille': return <Famille />;
      case 'projets': return <Projets />;
      case 'objectifs': return <Objectifs />;
      case 'documents': return SANS_COMPTE ? <Documents key={detail} parentId={detail} /> : <Accueil nom={nom} />;
      case 'idees': return <Idees />;
      case 'bilans': return <Bilans />;
      case 'recherche': return <Recherche />;
      case 'plus': return <Plus />;
      case 'noter': return <Noter />;
      case 'reglages': return SANS_COMPTE ? <ReglagesSansCompte efface={efface} /> : <Reglages deconnecte={deconnecte} />;
      default: return <Accueil nom={nom} />;
    }
  };
  return (
    <div className="cadre">
      {ecran()}
      <nav aria-label="Navigation principale">
        <div className="enseigne"><Logo taille={34} />Siloto</div>
        {MENU.map((m) => (
          <a key={m.page} href={`#/${m.page}`} className={m.page === 'noter' ? 'ajouter' : m.second && 'second'} aria-current={page === m.page ? 'page' : undefined} aria-label={m.nom}>
            <Icone nom={m.icone} taille={24} /><span>{m.nom}</span>
          </a>
        ))}
        <a href="#/plus" className="plus" aria-current={page === 'plus' || MENU.some((m) => m.second && m.page === page) ? 'page' : undefined}><Icone nom="menu" taille={24} /><span>Plus</span></a>
      </nav>
    </div>
  );
}
