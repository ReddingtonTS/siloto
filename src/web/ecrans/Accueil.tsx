import { situation } from '../../partage/finances.ts';
import { jourDe, prochaine } from '../../partage/salat.ts';
import type { Activite, Idee } from '../../partage/types-fiches.ts';
import { euros, useMaintenant, visibles as presentes } from '../composants.tsx';
import { SANS_COMPTE, useConflits, useEnAttente, useFiches, useSituation } from '../etat.ts';
import { Icone, Logo, Paysage } from '../icones.tsx';
import { InviteCopie } from '../sans-compte/Copie.tsx';
import { useFinances } from './Finances.tsx';
import { CarteIdee, trier } from './Idees.tsx';
import { delai, heure, NOMS, useReglagePriere } from './Salat.tsx';
import { km } from './Sport.tsx';

function EnBref() {
  const maintenant = useMaintenant();
  const { pret, reglage } = useReglagePriere();
  const activites = useFiches('activite');
  const finances = useFinances();
  if (!pret || !activites || !finances) return null;
  const argent = situation(finances, jourDe(maintenant).slice(0, 7));
  const p = reglage && prochaine(reglage, maintenant);
  const mois = presentes<Activite>(activites).filter((a) => a.champs.jour.startsWith(jourDe(maintenant).slice(0, 7)));
  const connues = mois.filter((a) => a.champs.distanceM != null);
  return (
    <div className="grille">
      <a className="carte lien" href="#/salat"><span className="tuile"><Icone nom="salat" /></span>
        <span>{p ? <><strong>{NOMS[p.nom]} à {heure(p.le)}</strong><span className="discret">{delai(p.le, maintenant)}</span></> : <><strong>Salat</strong><span className="discret">Horaires à régler</span></>}</span></a>
      <a className="carte lien" href="#/sport"><span className="tuile"><Icone nom="sport" /></span>
        <span><strong>{connues.length ? `${km(connues.reduce((t, a) => t + a.champs.distanceM!, 0))} ce mois-ci` : 'Sport'}</strong><span className="discret">{mois.length > 1 ? `${mois.length} activités` : mois.length ? 'Une activité' : 'Aucune activité notée ce mois-ci'}{connues.length && connues.length < mois.length ? `, dont ${mois.length - connues.length} sans distance` : ''}</span></span></a>
      <a className="carte lien" href="#/finances"><span className="tuile"><Icone nom="finances" /></span>
        <span><strong>{argent.disponible === null ? 'Finances' : `${euros(argent.disponible)} disponibles`}</strong><span className="discret">{argent.prevu.nombre ? `${argent.prevu.nombre > 1 ? `${argent.prevu.nombre} échéances` : 'Une échéance'} à payer ce mois-ci` : argent.disponible === null ? 'Disponible non renseigné' : 'Aucune échéance à payer'}</span></span></a>
    </div>
  );
}

export function EtatSynchro() {
  const situation = useSituation();
  const attente = useEnAttente();
  const saisies = attente > 1 ? `${attente} saisies en attente` : 'une saisie en attente';
  const texte = situation === 'hors_ligne' ? (attente ? `Hors ligne, ${saisies}` : 'Hors ligne, dernières données connues')
    : situation === 'erreur' ? `Synchronisation interrompue${attente ? `, ${saisies}` : ''}`
    : attente || situation === 'en_cours' ? 'Synchronisation en cours' : 'Tout est synchronisé';
  return <p className="etat" role="status"><Icone nom={situation === 'a_jour' && !attente ? 'coche' : 'nuage'} taille={18} />{texte}</p>;
}

export function Accueil({ nom }: { nom: string }) {
  const idees = useFiches('idee');
  const conflits = useConflits();
  const visibles = trier((idees ?? []).filter((i) => !i.supprimee)).slice(0, 6);
  const jour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <>
      <header className="hero">
        <Paysage />
        <div>
          <div className="enseigne"><Logo clair />Siloto</div>
          <h1>Bonjour {nom}</h1>
          <p>{jour[0]!.toUpperCase() + jour.slice(1)}</p>
        </div>
      </header>
      <main className="page">
        {conflits.length > 0 && (
          <section className="carte">
            <h2>{conflits.length > 1 ? `${conflits.length} saisies à vérifier` : 'Une saisie à vérifier'}</h2>
            <p>Deux de vos appareils ont changé la même information. Rien n'a été perdu.</p>
            <a className="bouton principal" href="#/reglages">Choisir la bonne version</a>
          </section>
        )}
        <EnBref />
        <section className="section">
          <div className="ligne"><h2>Vos idées</h2>{visibles.length > 0 && <a className="bouton" href="#/idees">Tout voir</a>}</div>
          {idees && !visibles.length && (
            <div className="carte vide">
              <span className="tuile"><Icone nom="idee" /></span>
              <p>Une envie, un projet, une chose à ne pas oublier ?</p>
              <a className="bouton principal" href="#/noter">Noter une première idée</a>
            </div>
          )}
          <div className="grille">{visibles.map((i) => <CarteIdee key={i.id} id={i.id} idee={i.champs as Idee} enAttente={i.enAttente} />)}</div>
        </section>
        {SANS_COMPTE ? <InviteCopie /> : <EtatSynchro />}
      </main>
    </>
  );
}
