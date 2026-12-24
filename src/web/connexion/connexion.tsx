import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import '@fontsource/amiri/latin-700.css';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Entree } from './Entree.tsx';
import { lireEtat } from './motdepasse.ts';
import '../style/jetons.css';
import '../style/base.css';
import '../style/cadre.css';
import '../style/composants.css';
import '../style/accueil.css';

/** Seule page servie sans connexion. Elle ne contient ni les écrans de l'application ni aucune donnée. Elle ouvre aussi les données de l'appareil, pour que le mot de passe ne soit saisi qu'une fois. */
function Connexion() {
  const [phase, setPhase] = useState<'chargement' | 'indisponible' | 'installation' | 'connexion'>('chargement');
  const verifier = useCallback(async () => {
    try {
      const e = await lireEtat();
      if (e.connecte) return location.replace('/');
      setPhase(e.installe ? 'connexion' : 'installation');
    } catch { setPhase('indisponible'); }
  }, []);
  useEffect(() => void verifier(), [verifier]);
  return phase === 'chargement' ? null : <Entree phase={phase} suite={() => void verifier()} />;
}

const theme = localStorage.getItem('siloto-theme');
if (theme) document.documentElement.dataset.theme = theme;
createRoot(document.getElementById('racine')!).render(<StrictMode><Connexion /></StrictMode>);
