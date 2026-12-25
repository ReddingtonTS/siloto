import { useEffect, useMemo, useState } from 'react';
import { creneauxLibres, direDuree, direHoraire, dureeMinutes, NOMS_EVENEMENT, versIcs, type Ligne, type Toutes } from '../../partage/agenda.ts';
import { estFamille } from '../../partage/famille.ts';
import { decalerMois } from '../../partage/finances.ts';
import { CATEGORIES, habitudesSemaine, montants, NOMS_CATEGORIE, planning, quotidien, regrouper, type Categorie, type Element, type Entree } from '../../partage/planning.ts';
import { dateDe, dateHegirienne, decaler, jourDe, lundi } from '../../partage/salat.ts';
import { SPORTS, UNITES, type Champs, type Evenement, type Recurrent } from '../../partage/types-fiches.ts';
import { Boite, euros, Horaire, useMaintenant } from '../composants.tsx';
import { momentDe, Paysage } from '../decor.tsx';
import { useToutes } from '../etat.ts';
import { DureeSaisie, jourLong, useEditeur, verifierHoraire, Vide, type Champ, type Edition } from '../formulaire.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import { iconeDe, moduleDe } from '../modules.ts';
import { remettre } from '../sans-compte/sauvegarde.ts';
import { ICONES_CONTACT, useFamille } from './famille/boites.tsx';
import { Habitudes, pointer } from './Habitudes.tsx';
import { useReglagePriere } from './Salat.tsx';
import { useBarreDuBas } from './sport/commun.tsx';
import { ICONES_SPORT, NOMS_SPORT } from './Sport.tsx';

const champs = (jour: string, genre?: string, heure?: string): Champ[] => [
  { cle: 'titre', nom: 'Titre', genre: 'texte', requis: true }, { cle: 'jour', nom: 'Date', genre: 'date', requis: true, defaut: jour }, { cle: 'heure', nom: 'Heure', genre: 'heure', defaut: heure ?? null }, { cle: 'heureFin', nom: 'Heure de fin', genre: 'heure', aide: <DureeSaisie /> },
  { cle: 'genre', nom: 'Type', genre: 'choix', choix: Object.entries(NOMS_EVENEMENT), requis: true, defaut: genre ?? 'personnel' }, { cle: 'repetition', nom: 'Répétition', genre: 'choix', choix: [['jamais', 'Une seule fois'], ['jour', 'Chaque jour'], ['semaine', 'Chaque semaine'], ['mois', 'Chaque mois'], ['an', 'Chaque année']], requis: true },
  { cle: 'quantite', nom: 'Quantité prévue', genre: 'nombre', aide: 'Facultatif, par exemple 25 km ou 5 pages. L’accueil suit votre avancée d’après vos activités et vos lectures notées.' }, { cle: 'unite', nom: 'Unité', genre: 'choix', choix: UNITES.map((u) => [u, u]) },
  { cle: 'sport', nom: 'Sport concerné', genre: 'choix', choix: SPORTS.map((s) => [s, NOMS_SPORT[s]]) },
  { cle: 'lieu', nom: 'Lieu', genre: 'texte' }, { cle: 'rappelMinutes', nom: 'Rappel', genre: 'choix', choix: [['0', "À l'heure dite"], ['15', '15 minutes avant'], ['60', 'Une heure avant'], ['1440', 'La veille'], ['10080', 'Une semaine avant']], entier: true, aide: 'Pour être prévenu quand Siloto est fermé, ajoutez ensuite l’événement à l’agenda du téléphone.' }, { cle: 'note', nom: 'Note', genre: 'long' },
];

const verifier = (v: Champs) => { verifierHoraire(v); return {}; };

/** Une date dans une autre rubrique, comme Famille. */
export function LigneAgenda({ l, ouvrir, date = false }: { l: Ligne; ouvrir?: (() => void) | undefined; date?: boolean }) {
  const contenu = <>{date ? <span className="jour-bloc" aria-hidden="true"><strong>{Number(l.jour.slice(8))}</strong>{dateDe(l.jour).toLocaleDateString('fr-FR', { month: 'short' })}</span> : <span className="tuile"><Icone nom={iconeDe(l)} /></span>}<span><strong>{l.titre}</strong><span className="discret">{date ? `${jourLong(l.jour)}, ` : ''}{l.heure ? `${direHoraire(l)}, ` : ''}{l.detail}</span></span></>;
  return <li data-m={moduleDe(l.page).teinte}>{ouvrir ? <button type="button" className="fiche" onClick={ouvrir}>{contenu}</button> : l.page === 'calendrier' ? <span className="fiche">{contenu}</span> : <a className="fiche" href={`#/${l.page}`}>{contenu}</a>}</li>;
}

const ICONES: Record<Categorie, NomIcone> = { personnel: 'personne', religion: 'mosquee', sport: 'course', famille: 'proches', finances: 'finances' };
const PROPRES: Partial<Record<string, NomIcone>> = { proche: 'gateau', echange: 'proches', tache: 'accueil', projet: 'couches', etape: 'couches', document: 'papier', rappelJeune: 'lune' };
const PAR_GENRE: Partial<Record<Evenement['genre'], NomIcone>> = { rendezVous: 'heure', coran: 'livre', foyer: 'accueil' };
const iconeElement = (x: Element): NomIcone => PROPRES[x.type] ?? (x.evenement ? (x.evenement.contact ? ICONES_CONTACT[x.evenement.contact] : x.evenement.sport ? ICONES_SPORT[x.evenement.sport] : PAR_GENRE[x.evenement.genre]) : x.recurrent && x.recurrent.genre !== 'revenu' ? 'facture' : undefined) ?? ICONES[x.categorie];
const FREQUENCES: Record<Recurrent['frequence'], string> = { hebdomadaire: 'Chaque semaine', mensuel: 'Chaque mois', bimestriel: 'Tous les deux mois', trimestriel: 'Tous les trois mois', semestriel: 'Tous les six mois', annuel: 'Chaque année', unique: 'Une seule fois' };
const mots = (l: (string | false | null | undefined)[]) => l.filter(Boolean).join(' · ');
const jourCourt = (j: string) => { const t = dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); return t[0]!.toUpperCase() + t.slice(1); };
const nomMois = (m: string) => { const t = dateDe(`${m}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return t[0]!.toUpperCase() + t.slice(1); };
const somme = (l: Element[]) => { const { total, inconnus } = montants(l); return total === null ? (l.length > 1 ? 'Montants non renseignés' : 'Montant non renseigné') : `${euros(total)}${inconnus ? `, plus ${inconnus} montant${inconnus > 1 ? 's' : ''} non renseigné${inconnus > 1 ? 's' : ''}` : ''}`; };

/** Une date, un titre et une heure. L'argent s'écrit sous le titre, jamais à la place d'une heure. */
function LignePlanning({ e, date = false, ouvrir }: { e: Entree; date?: boolean; ouvrir: (e: Entree) => void }) {
  const x = e.elements[0]!, groupe = e.elements.length > 1, duree = dureeMinutes(x), detail = x.evenement?.genre === 'priere' && x.evenement.lieu ? x.evenement.lieu : x.evenement ? x.detail.replace(/^(Personnel|Sport prévu)(, |$)/, '') : x.detail;
  return (
    <li data-c={x.categorie}>
      <button type="button" className="ligne-s ligne-p" onClick={() => ouvrir(e)}>
        {date && <span className="jour-p"><strong>{Number(e.jour.slice(8))}</strong>{dateDe(e.jour).toLocaleDateString('fr-FR', { month: 'short' })}</span>}
        <span className="pastille-s"><Icone nom={iconeElement(x)} taille={24} /></span>
        <span className="corps-s"><strong>{e.titre}</strong><small>{mots([x.origine, !groupe && detail, duree !== null && direDuree(duree).replaceAll(' ', '\u00a0'), x.recurrent && somme(e.elements)])}</small></span>
        <Horaire x={x} />
        <Icone nom="apres" taille={20} />
      </button>
    </li>
  );
}

/** Ce qui reste libre un jour donné. Toucher un moment prépare un événement à cette heure. */
function Libres({ toutes, jour, maintenant, prevoir }: { toutes: Toutes; jour: string; /** Pour aujourd'hui : ce qui est passé n'est plus proposé. */ maintenant: string | null; prevoir: (heure: string) => void }) {
  const c = creneauxLibres(toutes, jour, maintenant && maintenant > '08:00' ? maintenant : '08:00');
  if (!c || (!c.libres.length && !c.sansFin.length)) return null;
  return (
    <div className="libres-p" role="group" aria-label="Moments libres">
      <h3>Moments libres</h3>
      {c.libres.length > 0 && <div>{c.libres.map((l) => { const mot = direHoraire({ heure: l.de, heureFin: l.a }); return <button type="button" className="bouton" key={l.de} aria-label={`Prévoir un événement, moment libre de ${mot}`} onClick={() => prevoir(l.de)}>{mot}<small>{direDuree(dureeMinutes({ heure: l.de, heureFin: l.a })!)}</small></button>; })}</div>}
      <p className="discret">Entre 8 h et 22 h, d’après les événements qui ont une heure.{c.sansFin.length > 0 && ` Sans heure de fin (${[...new Set(c.sansFin)].join(', ')}), la suite n’est pas comptée comme libre.`}</p>
    </div>
  );
}

/** Le détail de ce qui vient d'un autre module, ou d'un groupe d'échéances. Tout se modifie dans le module d'origine, seul à garder la donnée. */
function Detail({ e, fermer }: { e: Entree; fermer: () => void }) {
  const x = e.elements[0]!, adresse = x.recurrent ? (x.recurrent.genre === 'revenu' ? 'finances/revenus' : 'finances/echeances') : x.page;
  return (
    <Boite titre={e.titre} fermer={fermer}><div className="detail-p">
      <p>{mots([jourCourt(e.jour), x.origine, !x.recurrent && x.detail])}</p>
      {x.recurrent && <ul className="operations-p">{e.elements.map((o) => <li key={o.id}><span className="corps-s"><strong>{o.titre}</strong><small>{mots([o.detail, FREQUENCES[o.recurrent!.frequence], o.recurrent!.categorie])}</small></span><b>{o.recurrent!.montantCentimes == null ? 'Non renseigné' : euros(o.recurrent!.montantCentimes)}</b></li>)}</ul>}
      {e.elements.length > 1 && <p>Total : <strong>{somme(e.elements)}</strong></p>}
      {adresse === 'calendrier' ? <p className="discret">Cette date vient d’un document archivé.</p> : <>
        <p className="discret">Une correction faite dans {x.origine} se voit aussitôt ici.</p>
        <div className="actions"><a className="bouton principal" href={`#/${adresse}`}>Ouvrir dans {x.origine}</a></div>
      </>}
    </div></Boite>
  );
}

function Filtres({ choix, choisir }: { choix: Categorie | null; choisir: (c: Categorie | null) => void }) {
  return <div className="filtres-p" role="group" aria-label="Catégories">{([null, ...CATEGORIES] as const).map((c) => <button type="button" className="bouton" key={c ?? 'tous'} aria-pressed={choix === c} onClick={() => choisir(c)}>{c && <Icone nom={ICONES[c]} taille={18} />}{c ? NOMS_CATEGORIE[c] : 'Tous'}</button>)}</div>;
}

export function Calendrier({ partie }: { partie: string | undefined }) {
  const toutes = useToutes(), maintenant = useMaintenant(), { reglage } = useReglagePriere();
  const pret = !!toutes, aujourdhui = jourDe(maintenant), demande = partie === 'moment' ? 'famille' : partie === 'nouveau' ? 'personnel' : undefined;
  const [jour, setJour] = useState(aujourdhui), [mois, setMois] = useState(aujourdhui.slice(0, 7)), [filtre, setFiltre] = useState<Categorie | null>(null), [detail, setDetail] = useState<Entree | null>(null), [portee, setPortee] = useState(3);
  const { rendu, ouvrir } = useEditeur(), famille = useFamille();
  useBarreDuBas();
  useEffect(() => {
    if (!demande || !pret) return;
    history.replaceState(null, '', '#/calendrier');
    ouvrir({ type: 'evenement', titre: demande === 'famille' ? 'Prévoir un moment' : 'Nouvel événement', champs: champs(jourDe(new Date()), demande), completer: verifier });
  }, [demande, pret, ouvrir]);

  const debut = lundi(`${mois}-01`), dernier = decaler(`${decalerMois(mois, 1)}-01`, -1);
  const duMois = useMemo(() => (toutes ? planning(toutes, `${mois}-01`, dernier, aujourdhui) : []), [toutes, mois, dernier, aujourdhui]);
  // Une année entière : assez pour trouver les cinq prochaines dates d'une catégorie peu remplie.
  const annee = useMemo(() => (toutes ? planning(toutes, decaler(aujourdhui, 1), decaler(aujourdhui, 366), aujourdhui) : []), [toutes, aujourdhui]);
  const suite = useMemo(() => regrouper(annee.filter((x) => !quotidien(x) && (!filtre || x.categorie === filtre))), [annee, filtre]);
  if (!toutes) return null;

  const modifier = (id: string, e: Evenement): Edition => ({ type: 'evenement', titre: e.titre, champs: champs(e.jour), completer: verifier, fiche: { id, champs: e }, avant: <>
    {e.repetition !== 'jamais' && <p className="discret">Cet événement se répète : une modification ou une suppression vaut pour toutes ses dates.</p>}
    <button type="button" className="bouton" onClick={() => void remettre('rappel-siloto.ics', versIcs(id, e, new Date()), 'text/calendar').catch(() => {})}><Icone nom="calendrier" />Ajouter à l'agenda du téléphone</button><p className="discret">Le fichier reprend la dernière version enregistrée. Ouvert par votre agenda, il y ajoute l'événement et son rappel.</p></> });
  const ouvrirLigne = (e: Entree) => { const x = e.elements[0]!; if (x.evenement && estFamille(x.evenement)) famille.ouvrir({ quoi: 'evenement', id: x.id, jour: x.jour }); else if (x.evenement) ouvrir(modifier(x.id, x.evenement)); else setDetail(e); };
  const ajouter = (heure?: string) => ouvrir({ type: 'evenement', titre: 'Nouvel événement', champs: champs(jour, undefined, heure), completer: verifier });
  const allerAu = (m: string) => { setMois(m); setJour(m === aujourdhui.slice(0, 7) ? aujourdhui : `${m}-01`); };
  const duJour = regrouper(duMois.filter((x) => x.jour === jour)), habitudes = habitudesSemaine(toutes, aujourdhui), prochains = suite.slice(0, 5);
  const rienAVenir = <Vide>{filtre ? `Rien de prévu dans « ${NOMS_CATEGORIE[filtre]} » sur les douze prochains mois.` : 'Rien à venir. Les échéances de vos autres espaces apparaîtront aussi ici.'}</Vide>;
  const boites = <>{rendu}{famille.rendu}{detail && <Detail e={detail} fermer={() => setDetail(null)} />}</>;
  const retour = (titre: string) => <header className="entete-h"><a href="#/calendrier" aria-label="Revenir au Planning"><Icone nom="avant" taille={26} /></a><h1>{titre}</h1></header>;

  if (partie === 'habitudes') return <main className="page page-sport page-planning">{retour('Mes habitudes')}<Habitudes /></main>;
  if (partie === 'avenir') {
    const limite = decalerMois(aujourdhui.slice(0, 7), portee), visibles = suite.filter((e) => e.jour < `${limite}-01`), parMois = [...new Set(visibles.map((e) => e.jour.slice(0, 7)))];
    return (
      <main className="page page-sport page-planning">
        {retour('Tous les événements à venir')}
        <Filtres choix={filtre} choisir={setFiltre} />
        {!visibles.length && <section className="panneau">{suite.length ? <Vide>Rien de prévu avant {nomMois(limite).toLowerCase()}.</Vide> : rienAVenir}</section>}
        {parMois.map((m) => <section className="panneau" key={m} aria-label={nomMois(m)}><h2>{nomMois(m)}</h2><ul>{visibles.filter((e) => e.jour.startsWith(m)).map((e) => <LignePlanning key={e.cle} e={e} date ouvrir={ouvrirLigne} />)}</ul></section>)}
        {portee < 12 && visibles.length < suite.length && <button type="button" className="bouton" onClick={() => setPortee(portee + 3)}>Voir les mois suivants</button>}
        {annee.some(quotidien) && <p className="discret">Ce qui revient chaque jour se voit en touchant une date du calendrier.</p>}
        {boites}
      </main>
    );
  }
  return (
    <main className="page page-sport page-planning">
      <header className="entete-s">
        <Paysage moment={momentDe(maintenant, reglage)} />
        <div className="nom-s"><span className="rond-s"><Icone nom="calendrier" taille={30} /></span><h1>Planning</h1><span className="vue-s">Vue d’ensemble</span></div>
        <p>Mon calendrier, mes événements et mes rappels au quotidien.</p>
      </header>
      <div className="haut-p">
        <section className="panneau" aria-label="Mois">
          <div className="titre-s"><h2>{nomMois(mois)}</h2>
            <span className="pas-p"><button type="button" aria-label="Mois précédent" onClick={() => allerAu(decalerMois(mois, -1))}><Icone nom="avant" /></button><button type="button" aria-label="Mois suivant" onClick={() => allerAu(decalerMois(mois, 1))}><Icone nom="apres" /></button></span>
            <button type="button" className={`bouton retour-p${jour === aujourdhui ? ' ici' : ''}`} onClick={() => allerAu(aujourdhui.slice(0, 7))}>Aujourd’hui</button></div>
          <div className="mois-p">
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l, i) => <span key={i} aria-hidden="true">{l}</span>)}
            {Array.from({ length: Number(dernier.slice(8)) }, (_, i) => `${mois}-${String(i + 1).padStart(2, '0')}`).map((j) => {
              const la = duMois.filter((x) => x.jour === j), n = la.length;
              return <button type="button" key={j} style={j.endsWith('-01') ? { gridColumnStart: (Date.parse(j) - Date.parse(debut)) / 86_400_000 + 1 } : undefined} aria-pressed={j === jour} aria-current={j === aujourdhui ? 'date' : undefined} aria-label={`${jourLong(j)}${n ? `, ${n} élément${n > 1 ? 's' : ''}` : ''}`} onClick={() => setJour(j)}>{Number(j.slice(8))}<span>{[...new Set(la.map((x) => x.categorie))].map((c) => <i key={c} data-c={c} />)}</span></button>;
            })}
          </div>
        </section>
        <section className="panneau" aria-label="Jour choisi">
          <div className="titre-s"><div><h2>{jour === aujourdhui ? 'Aujourd’hui' : 'Jour choisi'}</h2><p>{jourCourt(jour)}</p></div><button type="button" className="bouton principal" onClick={() => ajouter()}><Icone nom="plus" />Ajouter</button></div>
          {!duJour.length ? <Vide>Rien de prévu ce jour.</Vide> : <ul>{duJour.map((e) => <LignePlanning key={e.cle} e={e} ouvrir={ouvrirLigne} />)}</ul>}
          {jour >= aujourdhui && <Libres toutes={toutes} jour={jour} maintenant={jour === aujourdhui ? `${String(maintenant.getHours()).padStart(2, '0')}:${String(maintenant.getMinutes()).padStart(2, '0')}` : null} prevoir={ajouter} />}
          <p className="hegire-p">{dateHegirienne(jour)}, date calculée</p>
        </section>
      </div>
      <div className="bas-p">
        <section className="avenir-p" aria-label="À venir">
          <div className="tete-p"><h2>À venir {prochains.length > 1 && <small>({prochains.length} prochains événements)</small>}</h2><Filtres choix={filtre} choisir={setFiltre} /></div>
          <div className="liste-p">{!prochains.length ? rienAVenir : <ul>{prochains.map((e) => <LignePlanning key={e.cle} e={e} date ouvrir={ouvrirLigne} />)}</ul>}</div>
          <a className="lien-p" href="#/calendrier/avenir" aria-label="Voir tout, à venir">Voir tout<Icone nom="apres" taille={18} /></a>
        </section>
        <section className="habitudes-p" aria-label="Mes habitudes">
          <div className="titre-s"><Icone nom="objectif" taille={34} /><div><h2>Mes habitudes</h2><p>Cette semaine</p></div></div>
          {!habitudes.length ? <p className="discret">Aucune habitude en cours.</p> : <ul>{habitudes.slice(0, 4).map((h) => <li key={h.id}><label><input type="checkbox" checked={h.fait} aria-label={`${h.nom}, ${h.duJour ? 'aujourd’hui' : 'cette semaine'}`} onChange={() => void pointer(h.id, h.jour)} /><span>{h.nom}</span></label><span className="fois-p">{h.fois} / {h.sur}</span></li>)}</ul>}
          <a className="lien-p" href="#/calendrier/habitudes">{habitudes.length ? 'Voir toutes les habitudes' : 'Gérer mes habitudes'}<Icone nom="apres" taille={18} /></a>
        </section>
      </div>
      {boites}
    </main>
  );
}
