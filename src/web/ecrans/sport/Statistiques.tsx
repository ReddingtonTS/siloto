import { useState, type ReactElement } from 'react';
import { joursEntre } from '../../../partage/agenda.ts';
import { decalerMois } from '../../../partage/finances.ts';
import { dateDe, decaler, jourDe, lundi } from '../../../partage/salat.ts';
import { periode, statistiques, total, type NomPeriode, type Total } from '../../../partage/sport.ts';
import { Vide } from '../../decor.tsx';
import { useFeuillets } from '../../feuillets.tsx';
import { Barres } from '../../graphiques.tsx';
import { Icone, type NomIcone } from '../../icones.tsx';
import { useHaut } from '../../panneaux.tsx';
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

/** Les cases qui entrent dans la place disponible ; les suivantes sont à un appui. */
function Cases({ l }: { l: ReactElement[] }) {
  const f = useFeuillets(l.length, 'Chiffres précédents', 'Chiffres suivants');
  return <><ul ref={f.liste} className="cases-s larges">{f.vues(l)}</ul>{f.commande}</>;
}

export function PageStatistiques({ d }: { d: Donnees }) {
  const aujourdhui = jourDe(new Date()), [quoi, setQuoi] = useState<NomPeriode | 'libre'>('mois'), [debutL, setDebutL] = useState(`${decalerMois(aujourdhui, -3)}-01`), [finL, setFinL] = useState(aujourdhui);
  const p = quoi === 'libre' ? { debut: debutL, fin: finL } : periode(quoi, aujourdhui), valable = !!p.debut && !!p.fin && p.debut <= p.fin;
  const s = statistiques(d.activites, p.debut, p.fin), poids = d.mesures.filter((m) => m.champs.jour >= p.debut && m.champs.jour <= p.fin);
  const haut = useHaut(), [graphique, setGraphique] = useState<'distance' | 'poids'>('distance');
  const jour = (j: string, court = 0) => dateDe(j).toLocaleDateString('fr-FR', { day: 'numeric', ...(court < 2 ? { month: 'long' } : {}), ...(court < 1 ? { year: 'numeric' } : {}) }).replace(/^1(?= |$)/, '1er');
  // « Du 1er au 31 décembre 2026 » : le mois et l'année ne se répètent pas.
  const memes = p.debut.slice(0, 7) === p.fin.slice(0, 7) ? 2 : p.debut.slice(0, 4) === p.fin.slice(0, 4) ? 1 : 0;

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
  const cases = [
    s.tout.distanceM !== null && <Case key="distance" icone="lieu" nom="Distance totale" valeur={km(s.tout.distanceM)} notes={[]} />,
    s.tout.dureeS !== null && <Case key="duree" icone="minuteur" nom="Durée totale" valeur={duree(s.tout.dureeS)} notes={[manque(s.tout.sansDuree, 'durée')]} />,
    s.velo.nombre > 0 && <Case key="velo" icone="sport" nom="Sorties à vélo" valeur={pluriel(s.velo.nombre, 'sortie')} notes={notesTemps(s.velo)} />,
    s.vtt.nombre > 0 && <Case key="vtt" icone="vtt" nom="VTT" valeur={s.vtt.distanceM !== null ? km(s.vtt.distanceM) : pluriel(s.vtt.nombre, 'sortie')} notes={veloSeul(s.vtt)} />,
    s.veloRoute.nombre > 0 && <Case key="route" icone="veloRoute" nom="Vélo de route" valeur={s.veloRoute.distanceM !== null ? km(s.veloRoute.distanceM) : pluriel(s.veloRoute.nombre, 'sortie')} notes={veloSeul(s.veloRoute)} />,
    s.renforcement.nombre > 0 && <Case key="renforcement" icone="renforcement" nom="Renforcement" valeur={seances(s.renforcement.nombre)} notes={notesTemps(s.renforcement)} />,
    s.football.nombre > 0 && <Case key="football" icone="football" nom="Football" valeur={seances(s.football.nombre)} notes={notesTemps(s.football)} />,
    ...s.autres.map((a) => <Case key={`autre-${a.nom}`} icone="course" nom={a.nom} valeur={seances(a.nombre)} notes={[a.distanceM !== null && km(a.distanceM), ...notesTemps(a)]} />),
  ].filter((c) => c !== false);
  // Deux graphiques ne tiennent ensemble que sur un écran haut. Ailleurs, on passe de l'un à l'autre d'un appui.
  const choix = !!b && poids.length > 0 && !haut, vu = (g: 'distance' | 'poids') => !choix || graphique === g;
  return (
    <>
      <div className="filtres periodes-s" role="group" aria-label="Période">{PERIODES.map(([k, n]) => <button key={k} type="button" className="bouton" aria-pressed={quoi === k} onClick={() => setQuoi(k)}>{k === 'mois' ? <span>Ce <span className="entier-s">mois-ci</span></span> : n}</button>)}</div>
      {quoi === 'libre' && <div className="deux dates-s"><label>Du<input type="date" value={debutL} onChange={(e) => setDebutL(e.target.value)} /></label><label>Au<input type="date" value={finL} onChange={(e) => setFinL(e.target.value)} /></label></div>}
      {!valable ? <p className="alerte" role="alert">La fin de la période doit venir après son début.</p> : <div className="corps-t stats-t">
        <section className="panneau liste-t" aria-label="Activités de la période">
          <div className="titre-s"><Icone nom="barres" taille={26} /><h2>Du {jour(p.debut, memes)} au {jour(p.fin)}</h2></div>
          {!s.tout.nombre ? <Vide>Aucune activité notée sur cette période.</Vide> : <Cases key={`${p.debut} ${p.fin}`} l={cases} />}
        </section>
        {(b || poids.length > 0) && <div className="graphiques-t">
          {choix && <div className="filtres" role="group" aria-label="Graphique">{([['distance', 'Distance'], ['poids', 'Poids']] as const).map(([k, n]) => <button key={k} type="button" className="bouton" aria-pressed={graphique === k} onClick={() => setGraphique(k)}>{n}</button>)}</div>}
          {b && vu('distance') && <section className="panneau"><Barres titre={b.titre} points={b.l} dire={km} court={(n) => n.replace(/\s\d+$/, '')} ajuste /></section>}
          {poids.length > 0 && vu('poids') && <EvolutionPoids mesures={poids} pret titre="Poids sur la période" ajuste />}
        </div>}
      </div>}
    </>
  );
}
