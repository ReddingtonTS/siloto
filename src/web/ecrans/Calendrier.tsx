import { useEffect, useState } from 'react';
import { agenda, NOMS_EVENEMENT, versIcs, type Ligne } from '../../partage/agenda.ts';
import { decalerMois } from '../../partage/finances.ts';
import { dateDe, dateHegirienne, decaler, jourDe } from '../../partage/salat.ts';
import type { Evenement } from '../../partage/types-fiches.ts';
import { visibles, type F } from '../composants.tsx';
import { useFiches, useToutes } from '../etat.ts';
import { jourLong, Titre, useEditeur, Vide, type Champ, type Edition } from '../formulaire.tsx';
import { Icone } from '../icones.tsx';
import { remettre } from '../sans-compte/sauvegarde.ts';
import { lundi } from './Objectifs.tsx';

const champs = (jour: string, genre?: string): Champ[] => [
  { cle: 'titre', nom: 'Titre', genre: 'texte', requis: true }, { cle: 'jour', nom: 'Date', genre: 'date', requis: true, defaut: jour }, { cle: 'heure', nom: 'Heure', genre: 'heure' },
  { cle: 'genre', nom: 'Type', genre: 'choix', choix: Object.entries(NOMS_EVENEMENT), requis: true, defaut: genre ?? 'personnel' }, { cle: 'repetition', nom: 'Répétition', genre: 'choix', choix: [['jamais', 'Une seule fois'], ['semaine', 'Chaque semaine'], ['mois', 'Chaque mois'], ['an', 'Chaque année']], requis: true },
  { cle: 'lieu', nom: 'Lieu', genre: 'texte' }, { cle: 'rappelMinutes', nom: 'Rappel', genre: 'choix', choix: [['0', "À l'heure dite"], ['15', '15 minutes avant'], ['60', 'Une heure avant'], ['1440', 'La veille'], ['10080', 'Une semaine avant']], entier: true, aide: 'Pour être prévenu quand Siloto est fermé, ajoutez ensuite l’événement à l’agenda du téléphone.' }, { cle: 'note', nom: 'Note', genre: 'long' },
];

export function LigneAgenda({ l, ouvrir }: { l: Ligne; ouvrir?: (() => void) | undefined }) {
  const contenu = <span><strong>{l.titre}</strong><span className="discret">{l.heure ? `${l.heure.replace(':', ' h ')}, ` : ''}{l.detail}</span></span>;
  return <li>{ouvrir ? <button type="button" className="fiche" onClick={ouvrir}>{contenu}</button> : <a className="fiche lien" href={`#/${l.page}`}>{contenu}</a>}</li>;
}

export function Calendrier({ moment }: { moment: boolean }) {
  const toutes = useToutes();
  const evenements = visibles<Evenement>(useFiches('evenement'));
  const aujourdhui = jourDe(new Date());
  const [jour, setJour] = useState(aujourdhui), [mois, setMois] = useState(aujourdhui.slice(0, 7));
  const { rendu, ouvrir } = useEditeur();
  useEffect(() => {
    if (!moment) return;
    history.replaceState(null, '', '#/calendrier');
    ouvrir({ type: 'evenement', titre: 'Prévoir un moment', champs: champs(jourDe(new Date()), 'famille') });
  }, [moment, ouvrir]);
  if (!toutes) return null;

  const debut = lundi(`${mois}-01`), jours = Array.from({ length: decaler(debut, 35).startsWith(mois) ? 42 : 35 }, (_, i) => decaler(debut, i));
  const lignes = agenda(toutes, jours[0]!, jours.at(-1)!), suite = agenda(toutes, decaler(aujourdhui, 1), decaler(aujourdhui, 30));
  const modifier = (e: F<Evenement>): Edition => ({ type: 'evenement', titre: e.champs.titre, champs: champs(e.champs.jour), fiche: e, avant: <><button type="button" className="bouton" onClick={() => void remettre('rappel-siloto.ics', versIcs(e.id, e.champs, new Date()), 'text/calendar').catch(() => {})}><Icone nom="calendrier" />Ajouter à l'agenda du téléphone</button><p className="discret">Le fichier reprend la dernière version enregistrée. Ouvert par votre agenda, il y ajoute l'événement et son rappel.</p></> });
  const ouverture = (l: Ligne) => { const e = l.type === 'evenement' && evenements.find((x) => x.id === l.id); return e ? () => ouvrir(modifier(e)) : undefined; };
  const nomMois = dateDe(`${mois}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), duJour = lignes.filter((l) => l.jour === jour);
  const allerAu = (m: string) => { setMois(m); setJour(m === aujourdhui.slice(0, 7) ? aujourdhui : `${m}-01`); };
  return (
    <main className="page">
      <div className="tete"><h1>Calendrier</h1></div>
      <section className="carte" aria-label="Mois">
        <div className="ligne jour"><h2>{nomMois[0]!.toUpperCase() + nomMois.slice(1)}</h2>
          <button type="button" className="rond" aria-label="Mois précédent" onClick={() => allerAu(decalerMois(mois, -1))}><Icone nom="avant" /></button><button type="button" className="rond" aria-label="Mois suivant" onClick={() => allerAu(decalerMois(mois, 1))}><Icone nom="apres" /></button></div>
        <div className="mois">{jours.slice(0, 7).map((j) => <span key={j} className="discret" aria-hidden="true">{dateDe(j).toLocaleDateString('fr-FR', { weekday: 'narrow' })}</span>)}
          {jours.map((j) => { const n = lignes.filter((l) => l.jour === j).length; return <button type="button" key={j} className={j.startsWith(mois) ? '' : 'autre'} aria-pressed={j === jour} aria-current={j === aujourdhui ? 'date' : undefined} aria-label={`${jourLong(j)}${n ? `, ${n} élément${n > 1 ? 's' : ''}` : ''}`} onClick={() => setJour(j)}>{Number(j.slice(8))}<i className={n ? 'point' : ''} /></button>; })}</div>
      </section>
      <section className="section" aria-label="Jour choisi">
        <Titre nom={jour === aujourdhui ? "Aujourd'hui" : jourLong(jour)} action="Ajouter">{() => ouvrir({ type: 'evenement', titre: 'Nouvel événement', champs: champs(jour) })}</Titre>
        <p className="discret">{dateHegirienne(jour)}, date calculée</p>
        {!duJour.length ? <Vide>Rien de prévu ce jour.</Vide> : <ul className="carte">{duJour.map((l) => <LigneAgenda key={l.type + l.id} l={l} ouvrir={ouverture(l)} />)}</ul>}
      </section>
      <section className="section" aria-label="À venir"><h2>Dans les 30 jours</h2>
        {!suite.length ? <Vide>Rien à venir. Les échéances de vos autres espaces apparaîtront aussi ici.</Vide> : <ul className="carte">{suite.map((l) => <LigneAgenda key={l.type + l.id + l.jour} l={{ ...l, detail: `${jourLong(l.jour)}, ${l.detail}` }} ouvrir={ouverture(l)} />)}</ul>}
      </section>
      {rendu}
    </main>
  );
}
