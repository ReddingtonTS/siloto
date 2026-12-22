import { useState } from 'react';
import { dateDe, dateHegirienne, decaler, idJour, jourDe } from '../../../partage/salat.ts';
import type { Jeune } from '../../../partage/types-fiches.ts';
import { visibles } from '../../composants.tsx';
import { changer, useFiches } from '../../etat.ts';
import { jourLong, Vide } from '../../formulaire.tsx';
import { Icone } from '../../icones.tsx';

export const GENRES_JEUNE = [['ramadan', 'Ramadan'], ['rattrapage', 'Rattrapage'], ['volontaire', 'Volontaire']] as const;

export function Jeunes() {
  const jeunes = visibles<Jeune>(useFiches('jeune')).filter((j) => j.champs.genre).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour));
  const aujourdhui = jourDe(new Date());
  const [jour, setJour] = useState(aujourdhui);
  const actuel = jeunes.find((j) => j.champs.jour === jour)?.champs.genre;
  const annee = jour.slice(0, 4), siens = jeunes.filter((j) => j.champs.jour.startsWith(annee));
  return (
    <>
      <section className="carte" aria-label="Jeûne du jour">
        <div className="ligne jour">
          <div><h2>{jour === aujourdhui ? "Aujourd'hui" : dateDe(jour).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><p className="discret">{dateHegirienne(jour)}, date calculée</p></div>
          <button type="button" className="rond" aria-label="Jour précédent" onClick={() => setJour(decaler(jour, -1))}><Icone nom="avant" /></button>
          <button type="button" className="rond" aria-label="Jour suivant" disabled={jour >= aujourdhui} onClick={() => setJour(decaler(jour, 1))}><Icone nom="apres" /></button>
        </div>
        <div className="choix" role="group" aria-label="Jeûne">{GENRES_JEUNE.map(([k, n]) => (
          <button type="button" key={k} aria-pressed={actuel === k} onClick={() => void changer('jeune', idJour(jour, 3), (a) => ({ jour, genre: a.genre === k ? null : k }))}>{n}</button>
        ))}</div>
        <p className="discret">Un jour sans indication reste non renseigné.</p>
      </section>
      <dl className="chiffres">{GENRES_JEUNE.map(([k, n]) => { const c = siens.filter((j) => j.champs.genre === k).length; return <div className="carte" key={k}><dt>{n}</dt><dd className="chiffre">{c ? `${c} jour${c > 1 ? 's' : ''}` : 'Rien de noté'}</dd><dd className="discret">En {annee}</dd></div>; })}</dl>
      <section className="section" aria-label="Jeûnes notés"><h2>Jeûnes notés</h2>{!jeunes.length ? <Vide>Vos jeûnes notés apparaîtront ici.</Vide> : <ul className="carte">{jeunes.slice(0, 40).map((j) => <li key={j.id}>{jourLong(j.champs.jour)}<span className="discret sous">{GENRES_JEUNE.find(([k]) => k === j.champs.genre)![1]}</span></li>)}</ul>}</section>
    </>
  );
}
