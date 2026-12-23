import { lazy, Suspense, useState } from 'react';
import type { TypeFiche } from '../../partage/types-fiches.ts';
import { local, viderAppareil } from '../base-locale.ts';
import { Theme } from '../ecrans/Apparence.tsx';
import { Entete } from '../decor.tsx';
import { verrouiller } from './coffre.ts';
import { AnciennesRubriques } from './AnciennesRubriques.tsx';
import { FaireCopie, ReprendreCopie } from './Copie.tsx';
import { remettre, tableau, tableauDons, tableauFinances } from './sauvegarde.ts';

const SourcesCoran = lazy(() => import('../ecrans/religion/SourcesCoran.tsx'));

const TABLEAUX: [TypeFiche, string, string[]?][] = [['activite', 'Activités'], ['entretien', 'Entretiens'], ['priere', 'Prières'], ['mouvement', 'Finances'], ['don', 'Dons'], ['mesure', 'Poids', ['jour', 'poidsG']], ['evenement', 'Planning'], ['projet', 'Projets'], ['proche', 'Proches'], ['cours', 'Cours'], ['carte', 'Révisions']];

export function ReglagesSansCompte({ efface }: { efface: () => void }) {
  const [confirmer, setConfirmer] = useState(false);
  return (
    <main className="page reglages">
      <Entete teinte="siloto" icone="reglages" titre="Réglages" mot="Tout reste sur cet appareil" />
      <section className="section"><h2>Apparence</h2><Theme /></section>
      <div className="colonnes moities">
      <section className="section"><h2>Faire une copie</h2><FaireCopie /></section>
      <section className="section"><h2>Reprendre une copie</h2><ReprendreCopie /></section>
      </div>
      <section className="section"><h2>Tableau pour Excel</h2><div className="carte">
        <p>Ce fichier n'est pas chiffré et ne remplace pas une copie. Rangez-le dans un endroit sûr.</p>
        <div className="actions">{TABLEAUX.map(([type, nom, seulement]) => (
          <button key={type} type="button" className="bouton" onClick={() => void (type === 'mouvement' ? tableauFinances(local) : type === 'don' ? tableauDons(local) : tableau(local, type, seulement)).then((t) => remettre(`siloto-${nom.toLowerCase()}-${new Date().toLocaleDateString('sv')}.csv`, t, 'text/csv')).catch(() => {})}>{nom}</button>
        ))}</div>
      </div></section>
      <section className="section" id="coran"><h2>Sources et références coraniques</h2><Suspense fallback={null}><SourcesCoran /></Suspense></section>
      <AnciennesRubriques />
      <section className="section"><h2>Confidentialité</h2><div className="carte creuse">
        <p>Vos données restent dans le navigateur de cet appareil. Une personne qui déverrouille l'appareil peut les lire, sauf le contenu des documents conservés, qui reste chiffré. Effacer les données du navigateur efface aussi Siloto.</p>
        {confirmer && <p className="alerte">Tout sera effacé de cet appareil, définitivement. Seule une copie permettra de retrouver vos données.</p>}
        <div className="actions">
          <button type="button" className="bouton" onClick={() => (confirmer ? void viderAppareil(local, true).then(() => { verrouiller(); location.hash = '#/'; efface(); }) : setConfirmer(true))}>{confirmer ? 'Confirmer et tout effacer' : 'Effacer Siloto de cet appareil'}</button>
          {confirmer && <button type="button" className="bouton" onClick={() => setConfirmer(false)}>Annuler</button>}
        </div>
      </div></section>
    </main>
  );
}
