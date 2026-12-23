import { useEffect, useState } from 'react';
import { agenda, NOMS_EVENEMENT, versIcs, type Ligne } from '../../partage/agenda.ts';
import { decalerMois } from '../../partage/finances.ts';
import { dateDe, dateHegirienne, decaler, jourDe, lundi } from '../../partage/salat.ts';
import { SPORTS, UNITES, type Evenement, type Objectif } from '../../partage/types-fiches.ts';
import { visibles, type F } from '../composants.tsx';
import { useFiches, useToutes } from '../etat.ts';
import { jourLong, Titre, useEditeur, Vide, type Champ, type Edition } from '../formulaire.tsx';
import { Entete } from '../decor.tsx';
import { Icone } from '../icones.tsx';
import { iconeDe, moduleDe } from '../modules.ts';
import { remettre } from '../sans-compte/sauvegarde.ts';
import { Habitudes } from './Habitudes.tsx';
import { NOMS_SPORT } from './Sport.tsx';

/** La rubrique Objectifs est retirée : le lien n'est proposé que pour un événement qui en porte déjà un, afin de pouvoir l'enlever. */
const champs = (jour: string, objectifs: F<Objectif>[], genre?: string): Champ[] => [
  { cle: 'titre', nom: 'Titre', genre: 'texte', requis: true }, { cle: 'jour', nom: 'Date', genre: 'date', requis: true, defaut: jour }, { cle: 'heure', nom: 'Heure', genre: 'heure' },
  { cle: 'genre', nom: 'Type', genre: 'choix', choix: Object.entries(NOMS_EVENEMENT), requis: true, defaut: genre ?? 'personnel' }, { cle: 'repetition', nom: 'Répétition', genre: 'choix', choix: [['jamais', 'Une seule fois'], ['jour', 'Chaque jour'], ['semaine', 'Chaque semaine'], ['mois', 'Chaque mois'], ['an', 'Chaque année']], requis: true },
  { cle: 'quantite', nom: 'Quantité prévue', genre: 'nombre', aide: 'Facultatif, par exemple 25 km ou 5 pages. L’accueil suit votre avancée d’après vos activités et vos lectures notées.' }, { cle: 'unite', nom: 'Unité', genre: 'choix', choix: UNITES.map((u) => [u, u]) },
  { cle: 'sport', nom: 'Sport concerné', genre: 'choix', choix: SPORTS.map((s) => [s, NOMS_SPORT[s]]) }, ...(objectifs.length ? [{ cle: 'objectifId', nom: 'Objectif lié', genre: 'choix' as const, choix: objectifs.map((o) => [o.id, o.champs.nom] as const) }] : []),
  { cle: 'lieu', nom: 'Lieu', genre: 'texte' }, { cle: 'rappelMinutes', nom: 'Rappel', genre: 'choix', choix: [['0', "À l'heure dite"], ['15', '15 minutes avant'], ['60', 'Une heure avant'], ['1440', 'La veille'], ['10080', 'Une semaine avant']], entier: true, aide: 'Pour être prévenu quand Siloto est fermé, ajoutez ensuite l’événement à l’agenda du téléphone.' }, { cle: 'note', nom: 'Note', genre: 'long' },
];

export function LigneAgenda({ l, ouvrir, date = false }: { l: Ligne; ouvrir?: (() => void) | undefined; date?: boolean }) {
  const contenu = <>{date ? <span className="jour-bloc" aria-hidden="true"><strong>{Number(l.jour.slice(8))}</strong>{dateDe(l.jour).toLocaleDateString('fr-FR', { month: 'short' })}</span> : <span className="tuile"><Icone nom={iconeDe(l)} /></span>}<span><strong>{l.titre}</strong><span className="discret">{date ? `${jourLong(l.jour)}, ` : ''}{l.heure ? `${l.heure.replace(':', ' h ')}, ` : ''}{l.detail}</span></span></>;
  return <li data-m={moduleDe(l.page).teinte}>{ouvrir ? <button type="button" className="fiche" onClick={ouvrir}>{contenu}</button> : l.page === 'calendrier' ? <span className="fiche">{contenu}</span> : <a className="fiche" href={`#/${l.page}`}>{contenu}</a>}</li>;
}

export function Calendrier({ ouverture: demande }: { ouverture: 'famille' | 'personnel' | undefined }) {
  const toutes = useToutes();
  const evenements = visibles<Evenement>(useFiches('evenement'));
  const objectifs = visibles<Objectif>(toutes?.objectif), pret = !!toutes;
  const aujourdhui = jourDe(new Date());
  const [jour, setJour] = useState(aujourdhui), [mois, setMois] = useState(aujourdhui.slice(0, 7));
  const { rendu, ouvrir } = useEditeur();
  useEffect(() => {
    if (!demande || !pret) return;
    history.replaceState(null, '', '#/calendrier');
    ouvrir({ type: 'evenement', titre: demande === 'famille' ? 'Prévoir un moment' : 'Nouvel événement', champs: champs(jourDe(new Date()), [], demande) });
  }, [demande, pret, ouvrir]);
  if (!toutes) return null;

  const debut = lundi(`${mois}-01`), jours = Array.from({ length: decaler(debut, 35).startsWith(mois) ? 42 : 35 }, (_, i) => decaler(debut, i));
  const lignes = agenda(toutes, jours[0]!, jours.at(-1)!), quotidiens = new Set(evenements.filter((e) => e.champs.repetition === 'jour').map((e) => e.id));
  // Ce qui revient chaque jour noierait la liste : il reste visible en touchant un jour.
  const suite = agenda(toutes, decaler(aujourdhui, 1), decaler(aujourdhui, 30)).filter((l) => !quotidiens.has(l.id));
  const modifier = (e: F<Evenement>): Edition => ({ type: 'evenement', titre: e.champs.titre, champs: champs(e.champs.jour, e.champs.objectifId ? objectifs : []), fiche: e, avant: <><button type="button" className="bouton" onClick={() => void remettre('rappel-siloto.ics', versIcs(e.id, e.champs, new Date()), 'text/calendar').catch(() => {})}><Icone nom="calendrier" />Ajouter à l'agenda du téléphone</button><p className="discret">Le fichier reprend la dernière version enregistrée. Ouvert par votre agenda, il y ajoute l'événement et son rappel.</p></> });
  const ouverture = (l: Ligne) => { const e = l.type === 'evenement' && evenements.find((x) => x.id === l.id); return e ? () => ouvrir(modifier(e)) : undefined; };
  const nomMois = dateDe(`${mois}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), duJour = lignes.filter((l) => l.jour === jour);
  const allerAu = (m: string) => { setMois(m); setJour(m === aujourdhui.slice(0, 7) ? aujourdhui : `${m}-01`); };
  return (
    <main className="page">
      <Entete teinte="calendrier" icone="calendrier" titre="Planning" mot="Tous vos espaces, à leur date" />
      <div className="colonnes agenda">
      <section className="carte" aria-label="Mois">
        <div className="ligne jour"><h2>{nomMois[0]!.toUpperCase() + nomMois.slice(1)}</h2>
          <button type="button" className="rond" aria-label="Mois précédent" onClick={() => allerAu(decalerMois(mois, -1))}><Icone nom="avant" /></button><button type="button" className="rond" aria-label="Mois suivant" onClick={() => allerAu(decalerMois(mois, 1))}><Icone nom="apres" /></button></div>
        <div className="mois">{jours.slice(0, 7).map((j) => <span key={j} className="discret" aria-hidden="true">{dateDe(j).toLocaleDateString('fr-FR', { weekday: 'narrow' })}</span>)}
          {jours.map((j) => { const la = lignes.filter((l) => l.jour === j), n = la.length; return <button type="button" key={j} className={j.startsWith(mois) ? '' : 'autre'} aria-pressed={j === jour} aria-current={j === aujourdhui ? 'date' : undefined} aria-label={`${jourLong(j)}${n ? `, ${n} élément${n > 1 ? 's' : ''}` : ''}`} onClick={() => setJour(j)}>{Number(j.slice(8))}<span className="points">{[...new Set(la.map((l) => moduleDe(l.page).teinte))].slice(0, 4).map((m) => <i key={m} data-m={m} />)}</span></button>; })}</div>
      </section>
      <section className="section" aria-label="Jour choisi">
        <Titre nom={jour === aujourdhui ? "Aujourd'hui" : jourLong(jour)} action="Ajouter">{() => ouvrir({ type: 'evenement', titre: 'Nouvel événement', champs: champs(jour, []) })}</Titre>
        <p className="discret">{dateHegirienne(jour)}, date calculée</p>
        {!duJour.length ? <Vide>Rien de prévu ce jour.</Vide> : <ul className="carte">{duJour.map((l) => <LigneAgenda key={l.type + l.id} l={l} ouvrir={ouverture(l)} />)}</ul>}
      </section>
      </div>
      <section className="section" aria-label="À venir"><h2>Dans les 30 jours</h2>
        {!suite.length ? <Vide>Rien à venir. Les échéances de vos autres espaces apparaîtront aussi ici.</Vide> : <ul className="carte suite">{suite.map((l) => <LigneAgenda key={l.type + l.id + l.jour} l={l} date ouvrir={ouverture(l)} />)}</ul>}
      </section>
      <Habitudes />
      {rendu}
    </main>
  );
}
