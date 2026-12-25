import { lazy, Suspense, useState } from 'react';
import type { TypeFiche } from '../../partage/types-fiches.ts';
import { local, viderAppareil } from '../base-locale.ts';
import { envoyer, messageErreur } from '../api.ts';
import { useAccesCompte } from '../ecrans/AccesCompte.tsx';
import { Theme } from '../ecrans/Apparence.tsx';
import { PliCorbeille } from '../ecrans/Corbeille.tsx';
import { CodesSecours } from '../ecrans/Seuil.tsx';
import { Entete } from '../decor.tsx';
import { AVerifier } from '../compte/AVerifier.tsx';
import { EtatRappelsFermes, RappelsFermes } from '../compte/RappelsFermes.tsx';
import { arreterRappels } from '../rappels-fermes.ts';
import { EtatSynchro } from '../ecrans/Notifications.tsx';
import { lancerSynchro, useEnAttente } from '../etat.ts';
import { PROTEGEE } from '../mode.ts';
import { Groupe, Pli, PliVise } from '../pli.tsx';
import { donnerCle } from '../verrou/chiffrement.ts';
import { allerConnexion } from '../verrou/session.ts';
import { verrouiller as verrouillerSiloto } from '../verrou/rafraichir.ts';
import { oublierConfiance } from '../verrou/confiance.ts';
import { ChangerMotDePasse, ResterOuvert } from '../verrou/Verrou.tsx';
import { verrouiller } from './coffre.ts';
import { HorsLigne } from '../coran/HorsLigne.tsx';
import { AnciennesRubriques } from './AnciennesRubriques.tsx';
import { DerniereCopie, FaireCopie, ReprendreCopie } from './Copie.tsx';
import { remettre, tableau, tableauDons, tableauFinances } from './sauvegarde.ts';

const SourcesCoran = lazy(() => import('../ecrans/religion/SourcesCoran.tsx'));

const TABLEAUX: [TypeFiche, string, string[]?][] = [['activite', 'Activités'], ['entretien', 'Entretiens'], ['priere', 'Prières'], ['mouvement', 'Finances'], ['don', 'Dons'], ['mesure', 'Poids', ['jour', 'poidsG']], ['evenement', 'Planning'], ['projet', 'Projets'], ['proche', 'Proches'], ['cours', 'Cours'], ['carte', 'Révisions']];

/** Version protégée : ferme l'accès en ligne, sans rien effacer. */
function Deconnexion() {
  const [erreur, setErreur] = useState(''), attente = useEnAttente();
  return (
    <>
      <p>Se déconnecter ferme l'accès en ligne. Vos données restent dans votre compte et, chiffrées, sur cet appareil. Le mot de passe sera redemandé.</p>
      {!!attente && <p className="discret">{attente > 1 ? `${attente} saisies ne sont pas encore parties. Elles restent sur cet appareil et partiront` : "Une saisie n'est pas encore partie. Elle reste sur cet appareil et partira"} à la prochaine connexion.</p>}
      {erreur && <p role="alert" className="alerte">{erreur}</p>}
      <div className="actions"><button type="button" className="bouton" onClick={() => void Promise.race([lancerSynchro(), new Promise((r) => setTimeout(r, 5_000))]).then(() => envoyer('/deconnexion')).then(allerConnexion, (e) => setErreur(messageErreur(e)))}>Se déconnecter</button></div>
    </>
  );
}

function Effacement({ efface }: { efface: () => void }) {
  const [confirmer, setConfirmer] = useState(false), attente = useEnAttente();
  return (
    <>
      <p>{PROTEGEE ? 'Vos données disparaissent de cet appareil seulement. Elles restent dans votre compte, et vos autres appareils les gardent.' : 'Vos données disparaissent de cet appareil, le seul endroit où elles se trouvent. Faites une copie avant.'}</p>
      {confirmer && <p className="alerte">{PROTEGEE ? (attente ? `Attention : ${attente > 1 ? `${attente} saisies ne sont pas encore parties` : "une saisie n'est pas encore partie"} vers votre compte et seront perdues.` : 'Tout sera effacé de cet appareil. Vos données restent dans votre compte et sur vos autres appareils.') : 'Tout sera effacé de cet appareil, définitivement. Seule une copie permettra de retrouver vos données.'}</p>}
      <div className="actions">
        <button type="button" className="bouton" onClick={() => (confirmer ? void (PROTEGEE ? arreterRappels().catch(() => {}) : Promise.resolve()).then(() => viderAppareil(local, true)).then(() => { verrouiller(); donnerCle(null); location.hash = '#/'; efface(); }) : setConfirmer(true))}>{confirmer ? 'Confirmer et tout effacer' : 'Effacer Siloto de cet appareil'}</button>
        {confirmer && <button type="button" className="bouton" onClick={() => setConfirmer(false)}>Annuler</button>}
      </div>
    </>
  );
}

/** Des groupes toujours lisibles, et leurs détails repliés. L'état de la synchronisation et le thème restent visibles. */
export function ReglagesSansCompte({ efface, partie }: { efface: () => void; partie: string | undefined }) {
  const [codes, setCodes] = useState<string[] | null>(null), acces = useAccesCompte(setCodes, PROTEGEE);
  if (codes) return <main className="page"><CodesSecours codes={codes} suite={() => setCodes(null)} /></main>;
  return (
    <PliVise value={partie}><main className="page reglages">
      <Entete teinte="siloto" icone="reglages" titre="Réglages" mot={PROTEGEE ? 'Les mêmes données sur tous vos appareils' : 'Tout reste sur cet appareil'} />
      {PROTEGEE && <AVerifier />}
      {PROTEGEE && acces.confirmation}
      <div className="colonnes-r">
        <div>
          <section className="section" aria-label="Apparence"><h2>Apparence</h2><Theme /></section>
          <Groupe titre="Données et sauvegardes">
            {PROTEGEE && <div className="synchro-r"><div className="ligne"><div><h3>Synchronisation</h3><EtatSynchro /></div><button type="button" className="bouton" onClick={() => void lancerSynchro()}>Actualiser</button></div>
              <p className="discret">Automatique : vos saisies partent chiffrées vers votre compte, puis arrivent sur vos autres appareils. Hors ligne, elles attendent le retour du réseau.</p></div>}
            <Pli cle="copie" titre="Faire une copie" icone="telecharger" mot={<DerniereCopie />}><FaireCopie /></Pli>
            <Pli cle="reprendre" titre="Reprendre une copie" icone="importer" mot="Vérifier ou retrouver une sauvegarde"><ReprendreCopie /></Pli>
            <Pli cle="excel" titre="Tableau pour Excel" icone="papier" mot="Un fichier par rubrique, non chiffré">
              <p>Ce fichier n'est pas chiffré et ne remplace pas une copie. Rangez-le dans un endroit sûr.</p>
              <div className="actions">{TABLEAUX.map(([type, nom, seulement]) => (
                <button key={type} type="button" className="bouton" onClick={() => void (type === 'mouvement' ? tableauFinances(local) : type === 'don' ? tableauDons(local) : tableau(local, type, seulement)).then((t) => remettre(`siloto-${nom.toLowerCase()}-${new Date().toLocaleDateString('sv')}.csv`, t, 'text/csv')).catch(() => {})}>{nom}</button>
              ))}</div>
            </Pli>
            <PliCorbeille />
            <AnciennesRubriques />
          </Groupe>
        </div>
        <div>
          {PROTEGEE && <Groupe titre="Sécurité et accès">
            <Pli cle="verrou" titre="Verrou de cet appareil" icone="cadenas" mot="Ouverture directe ou mot de passe">
              <ResterOuvert />
              <div className="actions"><button type="button" className="bouton" onClick={() => void oublierConfiance(local).then(verrouillerSiloto)}>Verrouiller maintenant</button></div>
              <p className="discret">Verrouiller redemande le mot de passe, une fois.</p>
            </Pli>
            <Pli cle="mot-de-passe" titre="Changer le mot de passe" icone="modifier" mot="Le même pour tous vos appareils"><ChangerMotDePasse /></Pli>
            {acces.securite}
          </Groupe>}
          {PROTEGEE && <Groupe titre="Appareils et comptes">
            {acces.appareils}
            <Pli cle="deconnexion" titre="Connexion de cet appareil" icone="personne" mot="Se déconnecter sans rien effacer"><Deconnexion /></Pli>
          </Groupe>}
          <Groupe titre="Fonctionnement">
            {PROTEGEE && <Pli cle="rappels" titre="Rappels, même Siloto fermé" icone="cloche" mot={<EtatRappelsFermes />}><RappelsFermes /></Pli>}
            <Pli cle="hors-ligne" titre="Hors ligne" icone="internet" mot="Siloto sans réseau et pages du Coran gardées">
              <p>Après la première ouverture, Siloto fonctionne sans réseau. Seules les pages du Coran, plus lourdes, se gardent à part. L'écoute des récitations demande toujours du réseau.</p>
              <HorsLigne />
            </Pli>
          </Groupe>
          <Groupe titre="Sources et licences">
            <Pli cle="coran" titre="Sources et références coraniques" icone="livre" mot="Éditions, traductions, licences et empreintes" paresseux><Suspense fallback={null}><SourcesCoran /></Suspense></Pli>
          </Groupe>
          <Groupe titre="Confidentialité">
            <Pli cle="confidentialite" titre="Où vont vos données" icone="info" mot={PROTEGEE ? 'Chiffrées avant de quitter vos appareils' : 'Elles ne quittent pas cet appareil'}>
              {PROTEGEE
                ? <><p>Vos données sont chiffrées sur vos appareils avant d'être envoyées à votre compte en ligne. Le serveur ne reçoit jamais votre mot de passe et ne peut lire ni votre prénom, ni vos fiches, ni vos livres. Il voit seulement le nombre d'éléments, leur taille et le moment des envois.</p>
                  <p>Pour vous reconnaître, il garde une empreinte de votre mot de passe, vos clés d'accès, le type de vos appareils et la date de vos connexions.</p>
                  <p>Si vous activez les rappels Siloto fermé, il connaît aussi l'heure des rappels des deux prochains mois, jamais leur texte. Le service de notification du navigateur (Google, Apple, Microsoft ou Mozilla) voit seulement qu'un rappel arrive.</p></>
                : <p>Vos données restent dans le navigateur de cet appareil. Une personne qui déverrouille l'appareil peut les lire, sauf le contenu des documents conservés, qui reste chiffré. Effacer les données du navigateur efface aussi Siloto.</p>}
            </Pli>
            <Pli cle="effacer" titre="Effacer cet appareil" icone="corbeille" mot={PROTEGEE ? 'Votre compte garde tout' : 'Une copie est nécessaire avant'}><Effacement efface={efface} /></Pli>
          </Groupe>
        </div>
      </div>
    </main></PliVise>
  );
}
