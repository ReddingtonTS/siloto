import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import '@fontsource/amiri/latin-700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Application } from './Application.tsx';
import { FiletErreur } from './FiletErreur.tsx';
import './style/jetons.css';
import './style/base.css';
import './style/cadre.css';
import './style/composants.css';
import './style/accueil.css';
import './style/modules.css';
import './style/salat.css';
import './style/memorisation.css';

registerSW({ immediate: true });
createRoot(document.getElementById('racine')!).render(<StrictMode><FiletErreur><Application /></FiletErreur></StrictMode>);
