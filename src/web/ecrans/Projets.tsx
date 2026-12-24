import { useRef, useState, type FormEvent } from 'react';
import { avancement, etapesDe, prochaine, ranger } from '../../partage/projets.ts';
import { dateDe } from '../../partage/salat.ts';
import type { Etape, Projet } from '../../partage/types-fiches.ts';
import { euros, visibles, type F } from '../composants.tsx';
import { style, Vide } from '../decor.tsx';
import { changer, saisir, useFiches } from '../etat.ts';
import { jourLong, useEditeur, type Champ, type Edition } from '../formulaire.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import { PaysageProjets } from './projets/decor.tsx';
import { useBarreDuBas } from './sport/commun.tsx';

const STATUTS = [['actif', 'En cours'], ['pause', 'En pause'], ['termine', 'Terminé']] as const;
const CHAMPS_PROJET: Champ[] = [
  { cle: 'nom', nom: 'Nom du projet', genre: 'texte', requis: true }, { cle: 'description', nom: 'Description', genre: 'long' }, { cle: 'objectif', nom: 'But recherché', genre: 'long' },
  { cle: 'statut', nom: 'Situation', genre: 'choix', choix: STATUTS, requis: true }, { cle: 'debut', nom: 'Début', genre: 'date' }, { cle: 'fin', nom: 'Date importante ou fin', genre: 'date' },
  { cle: 'budgetCentimes', nom: 'Budget en euros', genre: 'nombre', echelle: 100 }, { cle: 'lien', nom: 'Lien', genre: 'lien' },
];
const CHAMPS_ETAPE: Edition['champs'] = [{ cle: 'titre', nom: 'Étape', genre: 'texte', requis: true }, { cle: 'jour', nom: 'Date', genre: 'date' }];

type Ouvrir = (e: Edition) => void;
const court = (j: string) => { const t = dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', ...(j.slice(0, 4) !== String(new Date().getFullYear()) && { year: 'numeric' }) }); return t[0]!.toUpperCase() + t.slice(1); };
const cocher = (id: string) => void changer('etape', id, (a) => ({ faite: !a.faite }));
const modifier = (p: F<Projet>): Edition => ({ type: 'projet', titre: p.champs.nom, champs: CHAMPS_PROJET, fiche: p });
const situer = (id: string, statut: Projet['statut']) => void saisir('projet', id, 'modifier', { statut });

const Titre = ({ icone, nom, nombre }: { icone: NomIcone; nom: string; nombre?: number }) => <div className="titre-s"><Icone nom={icone} taille={28} /><h2>{nom}{nombre ? <span className="nombre-p2">{nombre}</span> : null}</h2></div>;

function Avancement({ etapes }: { etapes: F<Etape>[] }) {
  const a = avancement(etapes);
  if (!a) return <p className="avancee-p2">Aucune étape notée</p>;
  return <div className="avancee-p2"><span>{a.faites} sur {a.total} étape{a.total > 1 ? 's' : ''}</span><b>{a.part} %</b><i style={style({ '--part': `${a.part}%` })} /></div>;
}

function CarteProjet({ p, etapes, ouvrir }: { p: F<Projet>; etapes: F<Etape>[]; ouvrir: Ouvrir }) {
  const c = p.champs, siennes = etapesDe(p.id, etapes), suite = c.statut === 'termine' ? undefined : prochaine(siennes);
  return (
    <article className={`projet-p2 ${c.statut}`} aria-label={c.nom}>
      <div className="haut-p2"><a href={`#/projets/${p.id}`}>{c.nom}</a><button type="button" className="rond nu" aria-label={`Modifier ${c.nom}`} onClick={() => ouvrir(modifier(p))}><Icone nom="modifier" taille={18} /></button></div>
      {c.description && <p className="resume-p2">{c.description}</p>}
      <Avancement etapes={siennes} />
      {suite && <label className="suite-p2"><input type="checkbox" aria-label={suite.champs.titre} checked={false} onChange={() => cocher(suite.id)} /><span><small>Prochaine étape</small><strong>{suite.champs.titre}</strong>{suite.champs.jour && <small>{court(suite.champs.jour)}</small>}</span></label>}
      {(c.fin || c.budgetCentimes != null) && <div className="reperes-p2">{c.fin && <span><Icone nom="calendrier" taille={17} />{court(c.fin)}</span>}{c.budgetCentimes != null && <span><Icone nom="pieces" taille={17} />Budget : {euros(c.budgetCentimes)}</span>}</div>}
      <a className="voir-p2" href={`#/projets/${p.id}`} aria-label={`Voir le projet ${c.nom}`}>Voir le projet<Icone nom="apres" taille={18} /></a>
    </article>
  );
}

/** Plusieurs étapes s'écrivent à la suite : le champ se vide et garde le curseur. */
function AjoutEtape({ parentId }: { parentId: string }) {
  const champ = useRef<HTMLInputElement>(null), [erreur, setErreur] = useState('');
  const envoi = async (x: FormEvent<HTMLFormElement>) => {
    x.preventDefault();
    const f = x.currentTarget, d = new FormData(f), titre = String(d.get('titre')).trim();
    if (!titre) return champ.current?.focus();
    try { await saisir('etape', crypto.randomUUID(), 'modifier', { parentId, titre, jour: String(d.get('jour')) || null, creeLe: new Date().toISOString() }); setErreur(''); f.reset(); champ.current?.focus(); } catch (e) { setErreur(e instanceof Error ? e.message : 'L’étape n’a pas pu être enregistrée.'); }
  };
  return <form className="ajout-p2" onSubmit={(x) => void envoi(x)}><label>Nouvelle étape<input ref={champ} name="titre" maxLength={200} autoComplete="off" /></label><label>Date, facultative<input type="date" name="jour" /></label><button className="bouton"><Icone nom="plus" taille={18} />Ajouter l'étape</button>{erreur && <p role="alert">{erreur}</p>}</form>;
}

const LigneEtape = ({ e, ouvrir }: { e: F<Etape>; ouvrir: Ouvrir }) => (
  <li className="etape-p2"><label><input type="checkbox" aria-label={e.champs.titre} checked={!!e.champs.faite} onChange={() => cocher(e.id)} /><span><strong className={e.champs.faite ? 'fini' : undefined}>{e.champs.titre}</strong>{e.champs.jour && <small>{court(e.champs.jour)}</small>}</span></label>
    <button type="button" className="rond nu" aria-label={`Modifier l'étape ${e.champs.titre}`} onClick={() => ouvrir({ type: 'etape', titre: 'Étape', champs: CHAMPS_ETAPE, fiche: e })}><Icone nom="modifier" taille={18} /></button></li>
);

function PageProjet({ p, etapes, ouvrir }: { p: F<Projet>; etapes: F<Etape>[]; ouvrir: Ouvrir }) {
  const c = p.champs, siennes = etapesDe(p.id, etapes), afaire = siennes.filter((e) => !e.champs.faite), faites = siennes.filter((e) => e.champs.faite);
  const infos: [string, string | null | undefined][] = [['Situation', STATUTS.find(([s]) => s === c.statut)![1]], ['Début', c.debut && jourLong(c.debut)], ['Date importante ou fin', c.fin && jourLong(c.fin)], ['Budget prévu', c.budgetCentimes == null ? null : euros(c.budgetCentimes)]];
  return (
    <>
      <header className="entete-h"><a href="#/projets" aria-label="Revenir aux projets"><Icone nom="avant" taille={26} /></a><h1>{c.nom}</h1></header>
      <div className="deux-p2">
        <section className="panneau" aria-label="Étapes">
          <Titre icone="liste" nom="Étapes" />
          <Avancement etapes={siennes} />
          {afaire.length > 0 && <ul>{afaire.map((e) => <LigneEtape key={e.id} e={e} ouvrir={ouvrir} />)}</ul>}
          <AjoutEtape parentId={p.id} />
          {faites.length > 0 && <details><summary>Étapes faites ({faites.length})</summary><ul>{faites.map((e) => <LigneEtape key={e.id} e={e} ouvrir={ouvrir} />)}</ul></details>}
        </section>
        <section className="panneau" aria-label="Le projet">
          <Titre icone="couches" nom="Le projet" />
          {c.description && <p className="note-fa">{c.description}</p>}
          {c.objectif && <div><small>But recherché</small><p className="note-fa">{c.objectif}</p></div>}
          <dl className="infos-p2">{infos.map(([nom, v]) => v && <div key={nom}><dt>{nom}</dt><dd>{v}</dd></div>)}</dl>
          {c.lien && <a className="bouton" href={c.lien} target="_blank" rel="noopener noreferrer">Ouvrir le lien</a>}
          <div className="actions">
            {c.statut === 'termine' ? <button type="button" className="bouton principal" onClick={() => situer(p.id, 'actif')}>Rouvrir le projet</button> : <button type="button" className="bouton principal" onClick={() => situer(p.id, 'termine')}><Icone nom="coche" />Marquer comme terminé</button>}
            {c.statut === 'actif' && <button type="button" className="bouton" onClick={() => situer(p.id, 'pause')}>Mettre en pause</button>}
            {c.statut === 'pause' && <button type="button" className="bouton" onClick={() => situer(p.id, 'actif')}>Reprendre</button>}
            <button type="button" className="bouton" onClick={() => ouvrir(modifier(p))}><Icone nom="modifier" />Modifier ou supprimer</button>
          </div>
        </section>
      </div>
    </>
  );
}

export function Projets({ adresse }: { adresse: string }) {
  const fiches = useFiches('projet'), lesEtapes = useFiches('etape'), { rendu, ouvrir } = useEditeur();
  useBarreDuBas();
  if (!fiches || !lesEtapes) return null;
  const projets = visibles<Projet>(fiches), etapes = visibles<Etape>(lesEtapes), choisi = projets.find((p) => p.id === adresse.split('/')[1]);
  const [actifs, pause, termines] = STATUTS.map(([s]) => ranger(projets.filter((p) => p.champs.statut === s), etapes)) as [F<Projet>[], F<Projet>[], F<Projet>[]];
  const cartes = (l: F<Projet>[]) => <div className="grille-p2">{l.map((p) => <CarteProjet key={p.id} p={p} etapes={etapes} ouvrir={ouvrir} />)}</div>;
  return (
    <main className="page page-sport page-projets">
      {choisi ? <PageProjet key={choisi.id} p={choisi} etapes={etapes} ouvrir={ouvrir} /> : <>
        <header className="entete-fa"><PaysageProjets /><span className="rond-s"><Icone nom="couches" taille={30} /></span><h1>Projets</h1><p>Avancer à votre rythme, une étape après l’autre.</p><button type="button" className="bouton principal" onClick={() => ouvrir({ type: 'projet', titre: 'Nouveau projet', champs: CHAMPS_PROJET })}><Icone nom="plus" />Nouveau projet</button></header>
        <section className="panneau" aria-label="En cours"><Titre icone="couches" nom="En cours" nombre={actifs.length} />{actifs.length ? cartes(actifs) : <Vide>{projets.length ? 'Aucun projet en cours pour le moment.' : 'Donnez un nom à votre projet. Tout le reste est facultatif.'}</Vide>}</section>
        {pause.length > 0 && <section className="panneau" aria-label="En pause"><Titre icone="pause" nom="En pause" nombre={pause.length} />{cartes(pause)}</section>}
        {termines.length > 0 && <section className="panneau" aria-label="Terminés"><details><summary>Terminés ({termines.length})</summary>{cartes(termines)}</details></section>}
      </>}
      {rendu}
    </main>
  );
}
