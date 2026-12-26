import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import '@fontsource/amiri/latin-700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Application } from './Application.tsx';
import { PROTEGEE } from './mode.ts';
import { FiletErreur } from './FiletErreur.tsx';
import './style/jetons.css';
import './style/base.css';
import './style/cadre.css';
import './style/composants.css';
import './style/accueil.css';
import './style/modules.css';
import './style/salat.css';
import './style/religion.css';
import './style/memorisation.css';
import './style/jeunes.css';
import './style/cours.css';
import './style/revisions.css';
import './style/bibliotheque.css';
import './style/finances.css';
import './style/sport.css';
import './style/planning.css';
import './style/famille.css';
import './style/projets.css';
import './style/bilans.css';
import './style/religion-telephone.css';

/** Une mise à jour recharge la page, mais jamais pendant une saisie. */
const recharger = () => {
  if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) setTimeout(recharger, 1_000);
  else location.reload();
};
registerSW({ immediate: true, ...(PROTEGEE ? { onNeedReload: recharger } : {}) });
createRoot(document.getElementById('racine')!).render(<StrictMode><FiletErreur><Application /></FiletErreur></StrictMode>);
