import { useMemo, useRef, useState, type ReactNode } from 'react';
import { jourDe } from '../../partage/salat.ts';
import { ID_REGLAGE_SPORT, pesees, statistiques } from '../../partage/sport.ts';
import type { Activite, Entretien, Mesure, PlanEntretien, ReglageSport, Velo } from '../../partage/types-fiches.ts';
import { useMaintenant, visibles, type F } from '../composants.tsx';
import { momentDe, Paysage, Vide } from '../decor.tsx';
import { useFiches, useToutes } from '../etat.ts';
import { Icone, type NomIcone } from '../icones.tsx';
import { Groupe, Panneaux, useEtroit } from '../panneaux.tsx';
import { Notifications } from './Notifications.tsx';
import { useReglagePriere } from './Salat.tsx';
import { EffacerActivite, Historique, LigneActivite, SaisieActivite } from './sport/Activites.tsx';
import { duree, km, pluriel, recentes, useBarreDuBas, useEffacer, type Donnees, type Ouvert, type Ouvrir } from './sport/commun.tsx';
import { Import } from './sport/Import.tsx';
import { CartePoids, EvolutionPoids, PagePoids, retirerPesee, SaisieObjectif, SaisiePesee } from './sport/Poids.tsx';
import { MoisSport, PageStatistiques } from './sport/Statistiques.tsx';
import { FicheVelo, ListeVelos, SaisieEntretien, SaisiePlan, SaisieVelo } from './sport/Velos.tsx';

export { ICONES_SPORT, km, NOMS_SPORT } from './sport/commun.tsx';

function useDonnees(): Donnees {
  const activite = useFiches('activite'), velo = useFiches('velo'), entretien = useFiches('entretien'), plan = useFiches('planEntretien'), mesure = useFiches('mesure'), reglage = useFiches('reglageSport');
  return useMemo(() => ({
    activites: recentes(visibles<Activite>(activite)), velos: visibles<Velo>(velo).sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe)), entretiens: visibles<Entretien>(entretien), plans: visibles<PlanEntretien>(plan),
    mesures: pesees(visibles<Mesure>(mesure)), objectifG: visibles<ReglageSport>(reglage).find((r) => r.id === ID_REGLAGE_SPORT)?.champs.objectifPoidsG ?? null,
    pret: !!(activite && velo && entretien && plan && mesure && reglage),
  }), [activite, velo, entretien, plan, mesure, reglage]);
}

const PARTIES: [partie: string, nom: string, icone: NomIcone][] = [['', 'Mes activités', 'accueil'], ['velos', 'Mes vélos', 'sport'], ['poids', 'Mon poids', 'poids'], ['statistiques', 'Mes statistiques', 'barres']];

function Carte({ nom, icone, valeur, notes, vers }: { nom: string; icone: NomIcone; valeur: string; notes: ReactNode; vers: string }) {
  return <a className="carte-s" href={vers} aria-label={nom}><Icone nom={icone} taille={38} /><span><span>{nom}</span><strong className="valeur-s">{valeur}</strong><small>{notes}</small></span><Icone nom="apres" taille={20} /></a>;
}

function Ajouts({ ouvrir, importer }: { ouvrir: Ouvrir; importer: () => void }) {
  return (
    <div className="actions-s">
      <button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'activite' })}><Icone nom="plus" />Ajouter une séance</button>
      <button type="button" className="bouton" onClick={importer}><Icone nom="importer" />Importer GPX ou FIT</button>
    </div>
  );
}

/** L'accueil de Sport, d'après la maquette validée : ces blocs, dans cet ordre. L'ensemble des activités est sur sa propre page. */
function VueEnsemble({ d, ouvrir, importer, supprimer }: { d: Donnees; ouvrir: Ouvrir; importer: () => void; supprimer: (a: F<Activite>) => void }) {
  // Sur téléphone, l'ajout se fait dès le premier panneau.
  const etroit = useEtroit(), ajouts = <Ajouts ouvrir={ouvrir} importer={importer} />, mois = jourDe(new Date()).slice(0, 7), { velo, renforcement } = statistiques(d.activites, `${mois}-01`, `${mois}-31`);
  return (
    <Panneaux page="sport">
      <Groupe>
      <div className="cartes-s">
        <Carte nom="Vélo" icone="sport" vers="#/sport/statistiques" valeur={velo.distanceM !== null ? km(velo.distanceM) : velo.nombre ? pluriel(velo.nombre, 'sortie') : 'Rien de noté'} notes={velo.nombre ? `${pluriel(velo.nombre, 'sortie')} ce mois${velo.sansDistance ? `, dont ${velo.sansDistance} sans distance` : ''}` : 'Ce mois-ci'} />
        <Carte nom="Renforcement" icone="renforcement" vers="#/sport/statistiques" valeur={renforcement.nombre ? pluriel(renforcement.nombre, 'séance') : 'Rien de noté'} notes={renforcement.dureeS !== null ? `${duree(renforcement.dureeS)} ce mois${renforcement.sansDuree ? `, dont ${renforcement.sansDuree} sans durée` : ''}` : 'Ce mois-ci'} />
        <CartePoids d={d} ouvrir={ouvrir} />
      </div>
      {etroit && ajouts}
      </Groupe>
      <div className="colonnes moities accueil-s">
        <ListeVelos d={d} ouvrir={ouvrir} />
        <section className="panneau" aria-label="Activités récentes">
          <div className="titre-s"><Icone nom="heure" taille={26} /><h2>Activités récentes</h2>{d.activites.length > 0 && <a className="lien-suite tout-s" href="#/sport/activites">Voir tout<Icone nom="apres" taille={18} /></a>}</div>
          {d.pret && !d.activites.length ? <Vide>Vos activités apparaîtront ici.</Vide> : <ul>{d.activites.slice(0, 3).map((a) => <LigneActivite key={a.id} a={a} ouvrir={ouvrir} supprimer={supprimer} />)}</ul>}
          {!etroit && ajouts}
        </section>
        <EvolutionPoids mesures={d.mesures} pret={d.pret} detail />
        <MoisSport d={d} />
      </div>
    </Panneaux>
  );
}

export function Sport({ adresse }: { adresse: string }) {
  const [, partie = '', detail = ''] = adresse.split('/'), d = useDonnees(), t = useToutes(), maintenant = useMaintenant(), { reglage } = useReglagePriere();
  const [ouvert, setOuvert] = useState<Ouvert | null>(partie === 'ajouter' ? { quoi: 'activite' } : null), [message, setMessage] = useState(''), fichier = useRef<HTMLInputElement>(null), effacement = useEffacer();
  const fermer = () => { setOuvert(null); if (partie === 'ajouter') history.replaceState(null, '', '#/sport'); };
  const ouvrir = (o: Ouvert) => { setMessage(''); setOuvert(o); };
  const supprimer = (type: 'activite' | 'velo' | 'entretien' | 'planEntretien', texte: string) => (id: string) => { fermer(); void effacement.effacer(type, id, texte); };
  const choisirFichiers = () => fichier.current?.click();
  const page = partie === 'ajouter' ? '' : partie, supprimerActivite = (a: F<Activite>) => ouvrir({ quoi: 'effacer', fiche: a });
  useBarreDuBas();
  return (
    <main className={`page page-sport${page === 'poids' || page === 'statistiques' ? ' tient-s' : ''}`}>
      {page === 'activites' ? <header className="entete-h"><a href="#/sport" aria-label="Revenir à Sport"><Icone nom="avant" taille={26} /></a><h1>Historique des activités</h1></header> : <><header className="entete-s">
        <Paysage moment={momentDe(maintenant, reglage)} />
        <div className="nom-s"><span className="rond-s"><Icone nom="sport" taille={30} /></span><h1>Sport</h1>{page === '' && <span className="vue-s">Vue d’ensemble</span>}</div>
        {t && <Notifications t={t} aujourdhui={jourDe(maintenant)} />}
        <p>Suivre mes activités, mes vélos, mon poids et ma progression.</p>
      </header>
      <section className="onglets-s" aria-label="Rubriques de Sport">{PARTIES.map(([p, nom, icone]) => <a key={p} href={`#/sport${p ? `/${p}` : ''}`} aria-label={nom} aria-current={page === p ? 'page' : undefined}><Icone nom={icone} taille={24} /><span><span className="possessif-s">{nom.slice(0, 4)}</span>{nom.slice(4)}</span></a>)}</section></>}
      <input ref={fichier} type="file" multiple accept=".gpx,.fit,application/gpx+xml,application/octet-stream" aria-label="Fichiers GPX ou FIT" hidden onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) ouvrir({ quoi: 'import', fichiers: l }); }} />
      {page === 'velos' && <Ajouts ouvrir={ouvrir} importer={choisirFichiers} />}
      {message && <p role="status" className="message-s"><Icone nom="valide" />{message}</p>}
      {page === 'activites' ? <Historique d={d} ouvrir={ouvrir} supprimer={supprimerActivite} /> : page === 'velos' ? (detail ? <FicheVelo key={detail} id={detail} d={d} ouvrir={ouvrir} /> : <ListeVelos d={d} ouvrir={ouvrir} />) : page === 'poids' ? <PagePoids d={d} ouvrir={ouvrir} /> : page === 'statistiques' ? <PageStatistiques d={d} /> : <VueEnsemble d={d} ouvrir={ouvrir} importer={choisirFichiers} supprimer={supprimerActivite} />}

      {ouvert?.quoi === 'activite' && (ouvert.fiche || d.pret) && <SaisieActivite fiche={ouvert.fiche} d={d} fermer={fermer} importer={choisirFichiers} supprimer={supprimerActivite} />}
      {ouvert?.quoi === 'effacer' && <EffacerActivite key="effacer" a={ouvert.fiche} d={d} fermer={fermer} confirmer={() => supprimer('activite', 'Activité supprimée')(ouvert.fiche.id)} />}
      {ouvert?.quoi === 'import' && <Import fichiers={ouvert.fichiers} d={d} fermer={fermer} fini={(m) => { fermer(); setMessage(m); }} />}
      {ouvert?.quoi === 'velo' && <SaisieVelo fiche={ouvert.fiche} fermer={fermer} supprimer={supprimer('velo', 'Vélo supprimé')} />}
      {ouvert?.quoi === 'plan' && <SaisiePlan velo={ouvert.velo} fiche={ouvert.fiche} d={d} fermer={fermer} supprimer={supprimer('planEntretien', 'Entretien retiré du suivi')} />}
      {ouvert?.quoi === 'entretien' && <SaisieEntretien velo={ouvert.velo} fiche={ouvert.fiche} planId={ouvert.planId} d={d} fermer={fermer} supprimer={supprimer('entretien', 'Entretien supprimé')} />}
      {ouvert?.quoi === 'pesee' && <SaisiePesee fiche={ouvert.fiche} d={d} fermer={fermer} supprimer={(m) => { fermer(); void retirerPesee(m, effacement); }} />}
      {ouvert?.quoi === 'objectif' && <SaisieObjectif objectifG={d.objectifG} fermer={fermer} />}
      {effacement.message}
    </main>
  );
}
