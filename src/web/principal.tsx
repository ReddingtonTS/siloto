import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/figtree';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Application } from './Application.tsx';
import { FiletErreur } from './FiletErreur.tsx';
import './style.css';

registerSW({ immediate: true });
createRoot(document.getElementById('racine')!).render(<StrictMode><FiletErreur><Application /></FiletErreur></StrictMode>);
