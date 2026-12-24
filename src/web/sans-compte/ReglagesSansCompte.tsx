import { lazy, Suspense, useState } from 'react';
import type { TypeFiche } from '../../partage/types-fiches.ts';
import { local, viderAppareil } from '../base-locale.ts';
import { envoyer, messageErreur } from '../api.ts';
import { AccesCompte } from '../ecrans/AccesCompte.tsx';
import { Theme } from '../ecrans/Apparence.tsx';
import { CodesSecours } from '../ecrans/Seuil.tsx';
import { Entete } from '../decor.tsx';
import { PROTEGEE } from '../mode.ts';
import { donnerCle } from '../verrou/chiffrement.ts';
import { allerConnexion } from '../verrou/session.ts';
import { verrouiller as verrouillerSiloto } from '../verrou/rafraichir.ts';
import { oublierConfiance } from '../verrou/confiance.ts';
import { ChangerMotDePasse, ResterOuvert } from '../verrou/Verrou.tsx';
import { verrouiller } from './coffre.ts';
import { HorsLigne } from '../coran/HorsLigne.tsx';
import { AnciennesRubriques } from './AnciennesRubriques.tsx';
import { FaireCopie, ReprendreCopie } from './Copie.tsx';
import { remettre, tableau, tableauDons, tableauFinances } from './sauvegarde.ts';

const SourcesCoran = lazy(() => import('../ecrans/religion/SourcesCoran.tsx'));

const TABLEAUX: [TypeFiche, string, string[]?][] = [['activite', 'Activités'], ['entretien', 'Entretiens'], ['priere', 'Prières'], ['mouvement', 'Finances'], ['don', 'Dons'], ['mesure', 'Poids', ['jour', 'poidsG']], ['evenement', 'Planning'], ['projet', 'Projets'], ['proche', 'Proches'], ['cours', 'Cours'], ['carte', 'Révisions']];

/** Version protégée : qui peut ouvrir Siloto, en ligne et sur cet appareil. */
function Protection({ surCodes }: { surCodes: (codes: string[]) => void }) {
  const [erreur, setErreur] = useState('');
  return (
    <>
      <section className="section"><h2>Verrou de cet appareil</h2><div className="carte">
        <ResterOuvert />
        <div className="actions"><button type="button" className="bouton" onClick={() => void oublierConfiance(local).then(verrouillerSiloto)}>Verrouiller maintenant</button></div>
        <p className="discret">Verrouiller redemande le mot de passe, une fois.</p>
        <details><summary>Changer le mot de passe</summary><ChangerMotDePasse /></details>
      </div></section>
      <AccesCompte surCodes={surCodes} />
      <section className="section"><h2>Connexion de cet appareil</h2><div className="carte">
        <p>Se déconnecter ferme l'accès en ligne. Vos données restent ici, chiffrées. Le mot de passe sera redemandé.</p>
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        <div className="actions"><button type="button" className="bouton" onClick={() => void envoyer('/deconnexion').then(allerConnexion, (e) => setErreur(messageErreur(e)))}>Se déconnecter</button></div>
      </div></section>
    </>
  );
}

export function ReglagesSansCompte({ efface }: { efface: () => void }) {
  const [confirmer, setConfirmer] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  if (codes) return <main className="page"><CodesSecours codes={codes} suite={() => setCodes(null)} /></main>;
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
      <section className="section"><h2>Hors ligne</h2><div className="carte">
        <p>Après la première ouverture, Siloto fonctionne sans réseau. Seules les pages du Coran, plus lourdes, se gardent à part. L'écoute des récitations demande toujours du réseau.</p>
        <HorsLigne />
      </div></section>
      {PROTEGEE && <Protection surCodes={setCodes} />}
      <section className="section" id="coran"><h2>Sources et références coraniques</h2><Suspense fallback={null}><SourcesCoran /></Suspense></section>
      <AnciennesRubriques />
      <section className="section"><h2>Confidentialité</h2><div className="carte creuse">
        {PROTEGEE
          ? <p>Vos données restent dans le navigateur de cet appareil, chiffrées. Le serveur ne reçoit jamais votre mot de passe. Il ne connaît ni votre prénom ni vos fiches. Il garde une empreinte pour reconnaître votre mot de passe, vos clés d'accès, le type de vos appareils et la date de vos connexions, le temps nécessaire pour vous reconnaître. Effacer les données du navigateur efface aussi Siloto.</p>
          : <p>Vos données restent dans le navigateur de cet appareil. Une personne qui déverrouille l'appareil peut les lire, sauf le contenu des documents conservés, qui reste chiffré. Effacer les données du navigateur efface aussi Siloto.</p>}
        {confirmer && <p className="alerte">Tout sera effacé de cet appareil, définitivement. Seule une copie permettra de retrouver vos données.</p>}
        <div className="actions">
          <button type="button" className="bouton" onClick={() => (confirmer ? void viderAppareil(local, true).then(() => { verrouiller(); donnerCle(null); location.hash = '#/'; efface(); }) : setConfirmer(true))}>{confirmer ? 'Confirmer et tout effacer' : 'Effacer Siloto de cet appareil'}</button>
          {confirmer && <button type="button" className="bouton" onClick={() => setConfirmer(false)}>Annuler</button>}
        </div>
      </div></section>
    </main>
  );
}
