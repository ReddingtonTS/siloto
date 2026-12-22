import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ErreurReseau, lire } from './api.ts';
import { lireMeta, local } from './base-locale.ts';
import { Accueil } from './ecrans/Accueil.tsx';
import { Finances } from './ecrans/Finances.tsx';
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
  { page: 'finances', nom: 'Finances', icone: 'finances', second: true },
  { page: 'idees', nom: 'Idées', icone: 'idee', second: true },
  { page: 'reglages', nom: 'Réglages', icone: 'reglages', second: true },
];

function Plus() {
  return (
    <main className="page">
      <div className="tete"><h1>Plus</h1></div>
      <div className="grille">{MENU.filter((m) => m.second).map((m) => <a key={m.page} className="carte lien" href={`#/${m.page}`}><span className="tuile"><Icone nom={m.icone} /></span><strong>{m.nom}</strong></a>)}</div>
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
  return (
    <div className="cadre">
      {page === 'salat' ? <Salat /> : page === 'sport' ? <Sport /> : page === 'finances' ? <Finances key={detail} saisieRapide={detail === 'depense'} /> : page === 'plus' ? <Plus /> : page === 'idees' ? <Idees /> : page === 'noter' ? <Noter /> : page === 'reglages' ? (SANS_COMPTE ? <ReglagesSansCompte efface={efface} /> : <Reglages deconnecte={deconnecte} />) : <Accueil nom={nom} />}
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
