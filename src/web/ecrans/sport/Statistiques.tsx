import { useState } from 'react';
import { joursEntre } from '../../../partage/agenda.ts';
import { decalerMois } from '../../../partage/finances.ts';
import { dateDe, decaler, jourDe, lundi } from '../../../partage/salat.ts';
import { periode, statistiques, total, type NomPeriode, type Total } from '../../../partage/sport.ts';
import { Vide } from '../../decor.tsx';
import { Barres } from '../../graphiques.tsx';
import { Icone, type NomIcone } from '../../icones.tsx';
import { duree, km, pluriel, type Donnees } from './commun.tsx';
import { EvolutionPoids } from './Poids.tsx';

const PERIODES: [NomPeriode | 'libre', string][] = [['mois', 'Ce mois-ci'], ['moisPrecedent', 'Mois précédent'], ['annee', 'Cette année'], ['anneePrecedente', 'Année précédente'], ['libre', 'Période choisie']];
const seances = (n: number) => pluriel(n, 'séance');
/** Une somme partielle dit ce qui lui manque : une valeur inconnue n'est pas un zéro. */
const manque = (n: number, quoi: string) => (n ? `dont ${n} sans ${quoi}` : '');

function Case({ icone, nom, valeur, notes }: { icone: NomIcone; nom: string; valeur: string; notes: (string | false | null)[] }) {
  return <li aria-label={nom}><Icone nom={icone} taille={34} /><strong>{valeur}</strong><span>{nom}</span>{notes.filter(Boolean).map((n) => <small key={String(n)}>{n}</small>)}</li>;
}
const notesTemps = (t: Total) => [t.dureeS !== null && `${duree(t.dureeS)} au total`, t.dureeS !== null && manque(t.sansDuree, 'durée')];

/** Le mois en quelques cases, pour l'accueil de Sport. */
export function MoisSport({ d }: { d: Donnees }) {
  const ici = jourDe(new Date()).slice(0, 7), mois = [...new Set([ici, ...d.activites.map((a) => a.champs.jour.slice(0, 7))])].sort().reverse(), [choisi, setChoisi] = useState(ici);
  const s = statistiques(d.activites, `${choisi}-01`, `${choisi}-31`);
  return (
    <section className="panneau" aria-label="Statistiques du mois">
      <div className="titre-s"><Icone nom="barres" taille={26} /><h2>Statistiques du mois</h2><select aria-label="Mois" value={choisi} onChange={(e) => setChoisi(e.target.value)}>{mois.map((m) => <option key={m} value={m}>{dateDe(`${m}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</option>)}</select></div>
      {!s.tout.nombre ? <p className="discret rien-s">Aucune activité notée ce mois-là.</p> : <ul className="cases-s">
        {s.velo.nombre > 0 && <Case icone="sport" nom="Vélo" valeur={s.velo.distanceM !== null ? km(s.velo.distanceM) : pluriel(s.velo.nombre, 'sortie')} notes={[s.velo.distanceM !== null && pluriel(s.velo.nombre, 'sortie'), s.velo.distanceM !== null && manque(s.velo.sansDistance, 'distance')]} />}
        {s.renforcement.nombre > 0 && <Case icone="renforcement" nom="Renforcement" valeur={seances(s.renforcement.nombre)} notes={notesTemps(s.renforcement)} />}
        {s.football.nombre > 0 && <Case icone="football" nom="Football" valeur={seances(s.football.nombre)} notes={notesTemps(s.football)} />}
        {s.autres.map((a) => <Case key={a.nom} icone="course" nom={a.nom} valeur={seances(a.nombre)} notes={[a.distanceM !== null && km(a.distanceM), ...notesTemps(a)]} />)}
      </ul>}
      <a className="lien-suite" href="#/sport/statistiques">Toutes les statistiques<Icone nom="apres" taille={18} /></a>
    </section>
  );
}

export function PageStatistiques({ d }: { d: Donnees }) {
  const aujourdhui = jourDe(new Date()), [quoi, setQuoi] = useState<NomPeriode | 'libre'>('mois'), [debutL, setDebutL] = useState(decalerMois(aujourdhui, -3)), [finL, setFinL] = useState(aujourdhui);
  const p = quoi === 'libre' ? { debut: debutL, fin: finL } : periode(quoi, aujourdhui), valable = !!p.debut && !!p.fin && p.debut <= p.fin;
  const s = statistiques(d.activites, p.debut, p.fin), poids = d.mesures.filter((m) => m.champs.jour >= p.debut && m.champs.jour <= p.fin);
  const jour = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');

  // Par semaine sur une courte période, par mois au-delà. Une période sans distance connue n'a pas de barre.
  const barres = () => {
    const parMois = joursEntre(p.debut, p.fin) > 70, fin = p.fin < aujourdhui ? p.fin : aujourdhui, l: { nom: string; valeur: number | null }[] = [];
    for (let j = parMois ? `${p.debut.slice(0, 7)}-01` : lundi(p.debut); j <= fin && l.length < 60; j = parMois ? decalerMois(j, 1) : decaler(j, 7)) {
      const bout = parMois ? decaler(decalerMois(j, 1), -1) : decaler(j, 6);
      l.push({ nom: parMois ? dateDe(j).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }) : `${Number(j.slice(8))}/${j.slice(5, 7)}`, valeur: total(d.activites.filter((a) => a.champs.jour >= j && a.champs.jour <= bout && a.champs.jour >= p.debut && a.champs.jour <= p.fin)).distanceM });
    }
    return { l, titre: parMois ? 'Distance par mois' : 'Distance par semaine' };
  };
  const b = valable && s.tout.distanceM !== null ? barres() : null;
  const veloSeul = (t: Total) => [t.distanceM !== null && pluriel(t.nombre, 'sortie'), t.distanceM !== null && manque(t.sansDistance, 'distance'), ...notesTemps(t)];
  return (
    <>
      <div className="filtres" role="group" aria-label="Période">{PERIODES.map(([k, n]) => <button key={k} type="button" className="bouton" aria-pressed={quoi === k} onClick={() => setQuoi(k)}>{n}</button>)}</div>
      {quoi === 'libre' && <div className="deux panneau"><label>Du<input type="date" value={debutL} onChange={(e) => setDebutL(e.target.value)} /></label><label>Au<input type="date" value={finL} onChange={(e) => setFinL(e.target.value)} /></label></div>}
      {!valable ? <p className="alerte" role="alert">La fin de la période doit venir après son début.</p> : <>
        <section className="panneau" aria-label="Activités de la période">
          <div className="titre-s"><Icone nom="barres" taille={26} /><h2>Du {jour(p.debut)} au {jour(p.fin)}</h2></div>
          {!s.tout.nombre ? <Vide>Aucune activité notée sur cette période.</Vide> : <ul className="cases-s larges">
            {s.tout.distanceM !== null && <Case icone="lieu" nom="Distance totale" valeur={km(s.tout.distanceM)} notes={[]} />}
            {s.tout.dureeS !== null && <Case icone="minuteur" nom="Durée totale" valeur={duree(s.tout.dureeS)} notes={[manque(s.tout.sansDuree, 'durée') && `${manque(s.tout.sansDuree, 'durée')} renseignée`]} />}
            {s.velo.nombre > 0 && <Case icone="sport" nom="Sorties à vélo" valeur={pluriel(s.velo.nombre, 'sortie')} notes={notesTemps(s.velo)} />}
            {s.vtt.nombre > 0 && <Case icone="vtt" nom="VTT" valeur={s.vtt.distanceM !== null ? km(s.vtt.distanceM) : pluriel(s.vtt.nombre, 'sortie')} notes={veloSeul(s.vtt)} />}
            {s.veloRoute.nombre > 0 && <Case icone="veloRoute" nom="Vélo de route" valeur={s.veloRoute.distanceM !== null ? km(s.veloRoute.distanceM) : pluriel(s.veloRoute.nombre, 'sortie')} notes={veloSeul(s.veloRoute)} />}
            {s.renforcement.nombre > 0 && <Case icone="renforcement" nom="Renforcement" valeur={seances(s.renforcement.nombre)} notes={notesTemps(s.renforcement)} />}
            {s.football.nombre > 0 && <Case icone="football" nom="Football" valeur={seances(s.football.nombre)} notes={notesTemps(s.football)} />}
            {s.autres.map((a) => <Case key={a.nom} icone="course" nom={a.nom} valeur={seances(a.nombre)} notes={[a.distanceM !== null && km(a.distanceM), ...notesTemps(a)]} />)}
          </ul>}
        </section>
        <div className="colonnes moities">
          {b && <section className="panneau"><Barres titre={b.titre} points={b.l} dire={km} court={(n) => n.replace(/\s\d+$/, '')} /></section>}
          {poids.length > 0 && <EvolutionPoids mesures={poids} pret titre="Poids sur la période" />}
        </div>
      </>}
    </>
  );
}
