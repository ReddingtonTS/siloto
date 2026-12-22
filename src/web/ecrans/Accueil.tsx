import { useState } from 'react';
import { agenda, de } from '../../partage/agenda.ts';
import { pluriel } from '../../partage/bilans.ts';
import { sourate } from '../../partage/coran.ts';
import { situation } from '../../partage/finances.ts';
import { decaler, idFixe, jourDe, prochaine } from '../../partage/salat.ts';
import { BLOCS, type Activite, type Bloc, type Echange, type Etape, type Habitude, type Idee, type Lecture, type Objectif, type Pointage, type Proche, type Projet, type ReglageAccueil } from '../../partage/types-fiches.ts';
import type { Fiche } from '../base-locale.ts';
import { Boite, euros, useMaintenant } from '../composants.tsx';
import { SANS_COMPTE, saisir, useConflits, useEnAttente, useSituation, useToutes } from '../etat.ts';
import { jourLong } from '../formulaire.tsx';
import { Icone, Logo, Paysage, type NomIcone } from '../icones.tsx';
import { InviteCopie } from '../sans-compte/Copie.tsx';
import { LigneAgenda } from './Calendrier.tsx';
import { dernierEchange, rappelProche } from './Famille.tsx';
import { useFinances } from './Finances.tsx';
import { CarteIdee, trier } from './Idees.tsx';
import { casePointage, pointer } from './Objectifs.tsx';
import { derniereLecture } from './religion/Coran.tsx';
import { delai, heure, NOMS, useReglagePriere } from './Salat.tsx';
import { km } from './Sport.tsx';

type Tout = NonNullable<ReturnType<typeof useToutes>>;
const GRANDS: Bloc[] = ['jour', 'habitudes', 'idees'];
const NOMS_BLOC: Record<Bloc, string> = { jour: "Aujourd'hui", salat: 'Salat', finances: 'Finances', sport: 'Sport', habitudes: 'Habitudes', objectifs: 'Objectifs', projets: 'Projets', proches: 'Proches', coran: 'Coran', idees: 'Idées' };
const ID_ACCUEIL = idFixe(4, 1);

function Carte({ page, icone, titre, detail }: { page: string; icone: NomIcone; titre: string; detail: string }) {
  return <a className="carte lien" href={`#/${page}`}><span className="tuile"><Icone nom={icone} /></span><span><strong>{titre}</strong><span className="discret">{detail}</span></span></a>;
}

/** Une carte courte ; plusieurs cartes voisines partagent la même grille. */
function EnBref({ bloc, t, maintenant }: { bloc: Bloc; t: Tout; maintenant: Date }) {
  const { reglage } = useReglagePriere();
  const finances = useFinances();
  const aujourdhui = jourDe(maintenant);
  if (bloc === 'salat') {
    const p = reglage && prochaine(reglage, maintenant);
    return <Carte page="salat" icone="salat" titre={p ? `${NOMS[p.nom]} à ${heure(p.le)}` : 'Salat'} detail={p ? delai(p.le, maintenant) : 'Horaires à régler'} />;
  }
  if (bloc === 'finances') {
    const argent = finances && situation(finances, aujourdhui.slice(0, 7));
    if (!argent) return null;
    return <Carte page="finances" icone="finances" titre={argent.disponible === null ? 'Finances' : `${euros(argent.disponible)} disponibles`} detail={argent.prevu.nombre ? `${argent.prevu.nombre > 1 ? `${argent.prevu.nombre} échéances` : 'Une échéance'} à payer ce mois-ci` : argent.disponible === null ? 'Disponible non renseigné' : 'Aucune échéance à payer'} />;
  }
  if (bloc === 'sport') {
    const mois = de<Activite>(t, 'activite').filter((a) => a.champs.jour.startsWith(aujourdhui.slice(0, 7))), connues = mois.filter((a) => a.champs.distanceM != null);
    return <Carte page="sport" icone="sport" titre={connues.length ? `${km(connues.reduce((s, a) => s + a.champs.distanceM!, 0))} ce mois-ci` : 'Sport'} detail={`${mois.length > 1 ? `${mois.length} activités` : mois.length ? 'Une activité' : 'Aucune activité notée ce mois-ci'}${connues.length && connues.length < mois.length ? `, dont ${mois.length - connues.length} sans distance` : ''}`} />;
  }
  if (bloc === 'objectifs') {
    const o = de<Objectif>(t, 'objectif').filter((x) => x.champs.statut === 'actif').sort((a, b) => (a.champs.fin ?? '9').localeCompare(b.champs.fin ?? '9'));
    return <Carte page="objectifs" icone="objectif" titre={o[0]?.champs.nom ?? 'Objectifs'} detail={o.length ? (o.length > 1 ? `Et ${pluriel(o.length - 1, 'autre objectif', 'autres objectifs')} en cours` : 'Objectif en cours') : 'Aucun objectif en cours'} />;
  }
  if (bloc === 'projets') {
    const p = de<Projet>(t, 'projet').filter((x) => x.champs.statut === 'actif').sort((a, b) => (a.champs.fin ?? '9').localeCompare(b.champs.fin ?? '9'));
    const suite = p[0] && de<Etape>(t, 'etape').filter((e) => e.champs.parentId === p[0]!.id && !e.champs.faite).sort((a, b) => (a.champs.jour ?? '9').localeCompare(b.champs.jour ?? '9') || a.champs.creeLe.localeCompare(b.champs.creeLe))[0];
    return <Carte page="projets" icone="projet" titre={p[0]?.champs.nom ?? 'Projets'} detail={suite ? `Prochaine étape : ${suite.champs.titre}` : p.length ? pluriel(p.length, 'projet en cours', 'projets en cours') : 'Aucun projet en cours'} />;
  }
  if (bloc === 'proches') {
    const echanges = de<Echange>(t, 'echange'), noms = de<Proche>(t, 'proche').filter((p) => { const r = rappelProche(p.champs, dernierEchange(p.id, echanges)); return r && r <= aujourdhui; }).map((p) => p.champs.nom);
    return <Carte page="famille" icone="famille" titre={noms.length ? 'Prendre des nouvelles' : 'Proches'} detail={noms.length ? noms.slice(0, 3).join(', ') + (noms.length > 3 ? ` et ${noms.length - 3} de plus` : '') : 'Aucun rappel pour le moment'} />;
  }
  const l = derniereLecture(de<Lecture>(t, 'lecture'))[0]?.champs;
  return <Carte page="religion/coran" icone="livre" titre={l ? `${sourate(l.sourate).nom}, verset ${l.verset}` : 'Coran'} detail={l ? 'Votre dernier repère de lecture' : 'Aucun repère noté'} />;
}

function Jour({ t, aujourdhui }: { t: Tout; aujourdhui: string }) {
  const lignes = agenda(t, aujourdhui, decaler(aujourdhui, 7));
  return (
    <section className="section" aria-label="Aujourd'hui et bientôt">
      <div className="ligne"><h2>Aujourd'hui et bientôt</h2><a className="bouton" href="#/calendrier">Calendrier</a></div>
      {!lignes.length ? <p className="discret">Rien de prévu dans les sept jours.</p> : <ul className="carte">{lignes.slice(0, 6).map((l) => <LigneAgenda key={l.type + l.id + l.jour} l={{ ...l, detail: `${l.jour === aujourdhui ? "Aujourd'hui" : l.jour === decaler(aujourdhui, 1) ? 'Demain' : jourLong(l.jour)}, ${l.detail}` }} />)}</ul>}
    </section>
  );
}

function Habitudes({ t, aujourdhui }: { t: Tout; aujourdhui: string }) {
  const habitudes = de<Habitude>(t, 'habitude').filter((h) => !h.champs.pause).sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe));
  const faites = new Set(de<Pointage>(t, 'pointage').filter((p) => p.champs.fait).map((p) => `${p.champs.habitudeId}${p.champs.jour}`));
  if (!habitudes.length) return null;
  return (
    <section className="section" aria-label="Habitudes"><div className="ligne"><h2>Habitudes</h2><a className="bouton" href="#/objectifs">Tout voir</a></div>
      <div className="filtres">{habitudes.map((h) => { const fait = faites.has(h.id + casePointage(h.champs, aujourdhui)); return <button type="button" key={h.id} className="bouton" aria-pressed={fait} onClick={() => pointer(h, aujourdhui)}>{fait && <Icone nom="coche" taille={18} />}{h.champs.nom}{h.champs.rythme === 'semaine' ? ', cette semaine' : ''}</button>; })}</div>
    </section>
  );
}

function Personnaliser({ blocs, fermer }: { blocs: Bloc[]; fermer: () => void }) {
  const [ordre, setOrdre] = useState(() => [...blocs, ...BLOCS.filter((b) => !blocs.includes(b))]), [vus, setVus] = useState(() => new Set(blocs));
  const monter = (i: number, sens: 1 | -1) => setOrdre((o) => { const n = [...o]; [n[i], n[i + sens]] = [n[i + sens]!, n[i]!]; return n; });
  const garder = () => void saisir('reglageAccueil', ID_ACCUEIL, 'modifier', { blocs: ordre.filter((b) => vus.has(b)) }).then(fermer);
  return (
    <Boite titre="Personnaliser l'accueil" fermer={fermer}>
      <div className="section"><p className="discret">Choisissez ce qui s'affiche, et dans quel ordre.</p>
        <ul className="carte">{ordre.map((b, i) => <li className="ligne" key={b}><label className="case"><input type="checkbox" checked={vus.has(b)} onChange={() => setVus((v) => { const n = new Set(v); if (!n.delete(b)) n.add(b); return n; })} />{NOMS_BLOC[b]}</label>
          <button type="button" className="rond monter" aria-label={`Monter ${NOMS_BLOC[b]}`} disabled={!i} onClick={() => monter(i, -1)}><Icone nom="avant" /></button><button type="button" className="rond descendre" aria-label={`Descendre ${NOMS_BLOC[b]}`} disabled={i === ordre.length - 1} onClick={() => monter(i, 1)}><Icone nom="avant" /></button></li>)}</ul>
        <button type="button" className="bouton principal" onClick={garder}>Enregistrer</button></div>
    </Boite>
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
  const t = useToutes();
  const conflits = useConflits();
  const maintenant = useMaintenant();
  const [reglage, setReglage] = useState(false);
  const aujourdhui = jourDe(maintenant), jour = maintenant.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const blocs = (t && de<ReglageAccueil>(t, 'reglageAccueil')[0]?.champs.blocs) ?? [...BLOCS];
  // Les cartes courtes qui se suivent sont réunies dans une même grille.
  const groupes = blocs.reduce<Bloc[][]>((g, b) => { const seul = GRANDS.includes(b), avant = g.at(-1); if (seul || !avant || GRANDS.includes(avant[0]!)) g.push([b]); else avant.push(b); return g; }, []);
  return (
    <>
      <header className="hero">
        <Paysage />
        <div>
          <div className="ligne"><div className="enseigne"><Logo clair />Siloto</div><a className="rond verre" href="#/recherche" aria-label="Rechercher"><Icone nom="recherche" /></a></div>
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
        {t && groupes.map((g) => (g[0] === 'jour' ? <Jour key="jour" t={t} aujourdhui={aujourdhui} /> : g[0] === 'habitudes' ? <Habitudes key="habitudes" t={t} aujourdhui={aujourdhui} /> : g[0] === 'idees' ? <VosIdees key="idees" idees={t.idee} />
          : <div className="grille" key={g[0]}>{g.map((b) => <EnBref key={b} bloc={b} t={t} maintenant={maintenant} />)}</div>))}
        {SANS_COMPTE ? <InviteCopie /> : <EtatSynchro />}
        <div><button type="button" className="bouton" onClick={() => setReglage(true)}><Icone nom="reglages" />Personnaliser l'accueil</button></div>
        {reglage && <Personnaliser blocs={blocs} fermer={() => setReglage(false)} />}
      </main>
    </>
  );
}

function VosIdees({ idees }: { idees: Fiche[] }) {
  const vues = trier(idees).slice(0, 6);
  return (
    <section className="section">
      <div className="ligne"><h2>Vos idées</h2>{vues.length > 0 && <a className="bouton" href="#/idees">Tout voir</a>}</div>
      {!vues.length && (
        <div className="carte vide">
          <span className="tuile"><Icone nom="idee" /></span>
          <p>Une envie, un projet, une chose à ne pas oublier ?</p>
          <a className="bouton principal" href="#/noter">Noter une première idée</a>
        </div>
      )}
      <div className="grille">{vues.map((i) => <CarteIdee key={i.id} id={i.id} idee={i.champs as Idee} enAttente={i.enAttente} />)}</div>
    </section>
  );
}
