import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { agenda, de, joursEntre, type Ligne } from '../../partage/agenda.ts';
import { pluriel, progres, repartir } from '../../partage/bilans.ts';
import { rang, sourate } from '../../partage/coran.ts';
import { decalerMois, echeances, situation } from '../../partage/finances.ts';
import { dateDe, dateHegirienne, decaler, horaires, idFixe, idJour, jourDe, prochaine } from '../../partage/salat.ts';
import {
  BLOCS, PREMIERS_BLOCS, PRIERES, RACCOURCIS, TAILLES, type Activite, type Avancee, type Bloc, type DocumentFiche, type Echange, type Etape, type Habitude, type Idee, type Lecture, type Mesure, type Objectif, type Pointage, type Priere, type Proche, type Projet,
  type Raccourci, type ReglageAccueil, type ReglagePriere, type Taille,
} from '../../partage/types-fiches.ts';
import { Boite, euros, useMaintenant } from '../composants.tsx';
import { ArcJour, Juz, Logo, momentDe, Motif, Paysage, style } from '../decor.tsx';
import { SANS_COMPTE, saisir, useConflits, useEnAttente, useSituation, useToutes } from '../etat.ts';
import { Anneau, MiniBarres } from '../graphiques.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import { moduleDe, type Teinte } from '../modules.ts';
import { InviteCopie } from '../sans-compte/Copie.tsx';
import { Bascule } from './Apparence.tsx';
import { dureeSommeil, kilos } from './Corps.tsx';
import { dernierEchange, Portrait, rappelProche } from './Famille.tsx';
import { useFinances } from './Finances.tsx';
import { CarteIdee, trier } from './Idees.tsx';
import { casePointage, pointer } from './Objectifs.tsx';
import { derniereLecture } from './religion/Coran.tsx';
import { delai, heure, noterPriere, NOMS, useReglagePriere } from './Salat.tsx';
import { ICONES_SPORT, km } from './Sport.tsx';

type Tout = NonNullable<ReturnType<typeof useToutes>>;
interface Vue { t: Tout; taille: Taille; maintenant: Date; aujourdhui: string; reglage: ReglagePriere | undefined }

const ID_ACCUEIL = idFixe(4, 1);
const NOMS_BLOC: Record<Bloc, string> = {
  jour: "Aujourd'hui et bientôt", habitudes: 'Habitudes', salat: 'Salat', finances: 'Finances', coran: 'Coran', sport: 'Sport', objectifs: 'Objectifs', projets: 'Projets', proches: 'Proches', semaine: 'Votre semaine', corps: 'Corps et sommeil', idees: 'Idées',
};
const PAGES: Record<Bloc, string> = { jour: 'calendrier', habitudes: 'objectifs', salat: 'salat', finances: 'finances', coran: 'religion/coran', sport: 'sport', objectifs: 'objectifs', projets: 'projets', proches: 'famille', semaine: 'bilans', corps: 'corps', idees: 'idees' };
const TAILLE_DEPART: Record<Bloc, Taille> = { jour: 'grand', habitudes: 'petit', salat: 'petit', finances: 'petit', coran: 'petit', sport: 'moyen', objectifs: 'moyen', projets: 'grand', proches: 'petit', semaine: 'moyen', corps: 'moyen', idees: 'grand' };
const NOMS_TAILLE: Record<Taille, string> = { petit: 'Compact', moyen: 'Moyen', grand: 'Large' };
const RAPIDES: Record<Raccourci, [string, string, NomIcone]> = {
  idee: ['Une idée', 'noter', 'idee'], depense: ['Une dépense', 'finances/depense', 'finances'], activite: ['Une activité', 'sport/ajouter', 'course'], evenement: ['Un événement', 'calendrier/nouveau', 'calendrier'], lecture: ['Ma lecture', 'religion/coran', 'livre'],
  adhkar: ['Adhkar', 'religion/adhkar', 'salat'], mesure: ['Une mesure', 'corps', 'corps'], echange: ['Un échange', 'famille', 'proches'], document: ['Un document', 'documents', 'papier'], bilan: ['Un bilan', 'bilans', 'barres'],
};
const grandEcran = matchMedia('(min-width: 720px)');
const surLargeur = (f: () => void) => (grandEcran.addEventListener('change', f), () => grandEcran.removeEventListener('change', f));
/** Les espaces mis en avant sous les prières. Chacun existe : aucune tuile n'ouvre un écran vide. */
const TUILES: [string, string, NomIcone][] = [
  ['Bilans', 'bilans', 'barres'], ['Objectifs', 'objectifs', 'cible'], ['Projets', 'projets', 'couches'], ['Famille', 'famille', 'proches'],
  ['Corps', 'corps', 'corps'], ['Sport', 'sport', 'course'], ['Religion', 'religion', 'dome'], ['Coran', 'religion/coran', 'livre'],
];
const RAPIDES_DEPART: Raccourci[] = ['depense', 'activite', 'evenement', 'lecture', 'idee'];
const teinteRapide = (r: Raccourci): Teinte => (r === 'idee' ? 'idees' : moduleDe(RAPIDES[r][1]).teinte);
const initiale = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { weekday: 'narrow' });

/** Dit si un bloc a quelque chose à montrer. Sinon il devient une simple invitation, jamais une fausse statistique. */
function rempli(b: Bloc, { t, reglage }: Pick<Vue, 't' | 'reglage'>): boolean {
  const a = (...types: (keyof Tout)[]) => types.some((x) => t[x].length > 0);
  switch (b) {
    case 'jour': return true;
    case 'salat': return !!reglage || a('priere');
    case 'finances': return a('mouvement', 'solde', 'recurrent', 'enveloppe');
    case 'coran': return a('lecture');
    case 'sport': return a('activite') || de<{ genre: string }>(t, 'evenement').some((e) => e.champs.genre === 'sport');
    case 'habitudes': return de<Habitude>(t, 'habitude').some((h) => !h.champs.pause);
    case 'objectifs': return de<Objectif>(t, 'objectif').some((o) => o.champs.statut === 'actif');
    case 'projets': return de<Projet>(t, 'projet').some((p) => p.champs.statut === 'actif');
    case 'proches': return a('proche');
    case 'semaine': return a('priere', 'activite', 'pointage', 'mouvement', 'lecture', 'mesure');
    case 'corps': return de<Mesure>(t, 'mesure').some((m) => m.champs.poidsG != null || m.champs.sommeilMin != null);
    case 'idees': return a('idee');
  }
}

/** Range les blocs par lignes, puis étire le dernier de chaque ligne : jamais de trou, quel que soit l'ordre choisi. */
function ranger(blocs: Bloc[], taille: (b: Bloc) => Taille, colonnes: number, largeurs: Record<Taille, number>): Map<Bloc, number> {
  const r = new Map<Bloc, number>();
  let reste = colonnes, dernier: Bloc | undefined;
  for (const b of blocs) {
    const l = largeurs[taille(b)];
    if (l > reste) { if (dernier) r.set(dernier, r.get(dernier)! + reste); reste = colonnes; }
    r.set(b, l); reste -= l; dernier = b;
  }
  if (dernier) r.set(dernier, r.get(dernier)! + reste);
  return r;
}

const Suite = ({ b, mot = 'Ouvrir' }: { b: Bloc; mot?: string }) => <a className="lien-suite" href={`#/${PAGES[b]}`} aria-label={`${mot}, ${NOMS_BLOC[b]}`}>{mot}<Icone nom="apres" taille={16} /></a>;
const Haut = ({ b, titre, mot }: { b: Bloc; titre?: string; mot?: string }) => <div className="ligne"><h2>{titre ?? NOMS_BLOC[b]}</h2><Suite b={b} {...(mot ? { mot } : {})} /></div>;

function quand(l: Ligne, aujourdhui: string) {
  const d = joursEntre(aujourdhui, l.jour);
  return d === 0 ? "Aujourd'hui" : d === 1 ? 'Demain' : dateDe(l.jour).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

function Jour({ t, taille, aujourdhui }: Vue) {
  const lignes = agenda(t, aujourdhui, decaler(aujourdhui, 14)), vues = lignes.slice(0, taille === 'petit' ? 4 : 7);
  const jours = [...new Set(vues.map((l) => l.jour))];
  return (
    <>
      <Haut b="jour" mot="Calendrier" />
      {!lignes.length ? <p className="discret">Rien de prévu dans les quatorze jours. Vos rendez-vous, échéances et anniversaires s'aligneront ici.</p> : (
        <ol className="fil">{jours.map((j) => (
          <li key={j} className={j === aujourdhui ? 'ici' : undefined}><p className="fil-jour">{quand({ jour: j } as Ligne, aujourdhui)}</p>
            <ul>{vues.filter((l) => l.jour === j).map((l) => (
              <li key={l.type + l.id}><a href={`#/${l.page}`} data-m={moduleDe(l.page).teinte}><span className="fil-heure">{l.heure?.replace(':', ' h ') ?? <Icone nom={moduleDe(l.page).icone} taille={18} />}</span><span><strong>{l.titre}</strong><span className="discret">{l.detail}</span></span></a></li>
            ))}</ul></li>
        ))}</ol>
      )}
      {lignes.length > vues.length && <p className="discret">Et {pluriel(lignes.length - vues.length, 'autre date', 'autres dates')} d'ici deux semaines.</p>}
    </>
  );
}

function Habitudes({ t, aujourdhui }: Vue) {
  const habitudes = de<Habitude>(t, 'habitude').filter((h) => !h.champs.pause).sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe));
  const faites = new Set(de<Pointage>(t, 'pointage').filter((p) => p.champs.fait).map((p) => `${p.champs.habitudeId}${p.champs.jour}`));
  const n = habitudes.filter((h) => faites.has(h.id + casePointage(h.champs, aujourdhui))).length;
  return (
    <>
      <Haut b="habitudes" mot="Tout voir" />
      <div className="ligne"><p className="discret">{n ? `${n} sur ${habitudes.length} notée${n > 1 ? 's' : ''} pour le moment` : 'À votre rythme'}</p><Anneau part={n / habitudes.length} taille={46} trait={6} nom={`${n} sur ${habitudes.length}`} /></div>
      <ul className="coches">{habitudes.map((h) => { const fait = faites.has(h.id + casePointage(h.champs, aujourdhui)); return <li key={h.id}><button type="button" aria-pressed={fait} onClick={() => pointer(h, aujourdhui)}><i>{fait && <Icone nom="coche" taille={16} />}</i><span>{h.champs.nom}{h.champs.rythme === 'semaine' && <small>Cette semaine</small>}</span></button></li>; })}</ul>
    </>
  );
}

function Salat({ t, aujourdhui, reglage, maintenant }: Vue) {
  const jour = de<Priere>(t, 'priere').find((p) => p.id === idJour(aujourdhui))?.champs, h = reglage && horaires(reglage, aujourdhui), p = reglage && prochaine(reglage, maintenant);
  return (
    <>
      <Haut b="salat" titre="Prières du jour" />
      <ul className="cinq">{PRIERES.map((n) => <li key={n}><button type="button" aria-pressed={!!jour?.[n]} aria-label={`${NOMS[n]}, ${jour?.[n] === 'rattrapee' ? 'rattrapée' : jour?.[n] ? 'faite' : 'non renseignée'}`} onClick={() => noterPriere(aujourdhui, n, 'faite')}><i>{jour?.[n] && <Icone nom="coche" taille={18} />}</i>{NOMS[n]}{h && <small>{heure(h[n])}</small>}</button></li>)}</ul>
      <p className="discret">{p ? `${NOMS[p.nom]} ${delai(p.le, maintenant)}. ` : ''}Touchez une prière pour la noter.</p>
    </>
  );
}

function Finances({ t, taille, aujourdhui }: Vue) {
  const finances = useFinances();
  if (!finances) return null;
  const s = situation(finances, aujourdhui.slice(0, 7)), debut = decaler(aujourdhui, -6);
  const semaine = repartir(de<{ jour: string }>(t, 'mouvement'), (m: { sens: string; montantCentimes: number }) => (m.sens === 'depense' ? m.montantCentimes : null), 'semaine', debut, aujourdhui);
  return (
    <>
      <Haut b="finances" />
      <div><p className="discret">Disponible ce mois-ci</p><p className="chiffre grand moins">{s.disponible === null ? <span className="attente">Non renseigné</span> : euros(s.disponible)}</p></div>
      <dl className="paires"><div><dt>Encore prévu</dt><dd>{s.prevu.nombre ? euros(s.prevu.montant) : 'Rien'}</dd></div><div><dt>Dépensé</dt><dd>{s.depense === null ? 'Rien de noté' : euros(s.depense)}</dd></div></dl>
      {taille !== 'petit' && semaine.some((x) => x.valeur) && <div><p className="discret">Vos dépenses des sept derniers jours</p><MiniBarres titre={`Dépenses des sept derniers jours : ${euros(semaine.reduce((a, x) => a + (x.valeur ?? 0), 0))}`} points={semaine.map((x) => ({ nom: initiale(x.cle), valeur: x.valeur, ici: x.cle === aujourdhui }))} /></div>}
    </>
  );
}

function Coran({ t }: Vue) {
  const l = derniereLecture(de<Lecture>(t, 'lecture'))[0]!.champs, r = rang(l.sourate, l.verset), s = sourate(l.sourate);
  return (
    <>
      <Motif teinte="religion" />
      <Haut b="coran" titre="Votre lecture" mot="Reprendre" />
      <div className="lecture"><p className="arabe" lang="ar" dir="rtl">{s.arabe}</p><p className="lecture-nom">{s.nom}, verset {l.verset}</p></div>
      <Juz part={r} />
    </>
  );
}

function Sport({ t, taille, aujourdhui }: Vue) {
  const toutes = de<Activite>(t, 'activite'), mois = toutes.filter((a) => a.champs.jour.startsWith(aujourdhui.slice(0, 7))), connues = mois.filter((a) => a.champs.distanceM != null);
  const jours = repartir(toutes, (a: Activite) => a.distanceM ?? a.dureeS ?? 1, 'semaine', decaler(aujourdhui, -6), aujourdhui), km7 = repartir(toutes, (a: Activite) => a.distanceM, 'semaine', decaler(aujourdhui, -6), aujourdhui);
  const suite = agenda({ evenement: t.evenement.filter((e) => e.champs.genre === 'sport') }, aujourdhui, decaler(aujourdhui, 30))[0], derniere = [...toutes].sort((a, b) => b.champs.jour.localeCompare(a.champs.jour))[0];
  const parDistance = km7.some((x) => x.valeur);
  return (
    <>
      <Haut b="sport" />
      <div className="sport-bloc">
        <div>{connues.length ? <p className="chiffre">{km(connues.reduce((s, a) => s + a.champs.distanceM!, 0))} ce mois-ci</p> : <p className="chiffre">{mois.length ? pluriel(mois.length, 'activité', 'activités') : 'Rien ce mois-ci'}</p>}
          <p className="discret">{mois.length ? pluriel(mois.length, 'activité notée', 'activités notées') : derniere ? `Dernière activité le ${dateDe(derniere.champs.jour).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : 'Aucune activité notée'}{connues.length && connues.length < mois.length ? `, dont ${mois.length - connues.length} sans distance` : ''}</p></div>
        {jours.some((x) => x.valeur !== null) && <MiniBarres titre={parDistance ? 'Distance des sept derniers jours' : 'Jours actifs sur les sept derniers jours'} points={(parDistance ? km7 : jours.map((x) => ({ ...x, valeur: x.valeur === null ? null : 1 }))).map((x) => ({ nom: initiale(x.cle), valeur: x.valeur, ici: x.cle === aujourdhui }))} />}
      </div>
      {suite && <a className="prevu" href="#/calendrier"><Icone nom="calendrier" taille={18} /><span><strong>{suite.titre}</strong> {quand(suite, aujourdhui).toLowerCase()}{suite.heure ? ` à ${suite.heure.replace(':', ' h ')}` : ''}</span></a>}
      {taille === 'grand' && derniere && <p className="discret ligne"><span className="tuile"><Icone nom={ICONES_SPORT[derniere.champs.sport]} /></span><span>Dernière activité : {derniere.champs.titre || dateDe(derniere.champs.jour).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span></p>}
    </>
  );
}

function Objectifs({ t, taille }: Vue) {
  const actifs = de<Objectif>(t, 'objectif').filter((x) => x.champs.statut === 'actif').sort((a, b) => (a.champs.fin ?? '9').localeCompare(b.champs.fin ?? '9')).slice(0, taille === 'grand' ? 6 : 3);
  const avancees = de<Avancee>(t, 'avancee'), etapes = de<Etape>(t, 'etape');
  return (
    <>
      <Haut b="objectifs" />
      <ul className="caps">{actifs.map((o) => { const p = progres(o, avancees, etapes); return <li key={o.id}><Anneau part={p?.part ?? 0} nom={p ? `${Math.round(p.part * 100)} %` : 'Avancée non renseignée'}>{p ? `${Math.round(p.part * 100)}%` : '·'}</Anneau><span><strong>{o.champs.nom}</strong><span className="discret">{p?.texte ?? 'Aucun relevé'}</span></span></li>; })}</ul>
    </>
  );
}
function Projets({ t, taille }: Vue) {
  const projets = de<Projet>(t, 'projet').filter((x) => x.champs.statut === 'actif').sort((a, b) => (a.champs.fin ?? '9').localeCompare(b.champs.fin ?? '9') || b.champs.creeLe.localeCompare(a.champs.creeLe)), etapes = de<Etape>(t, 'etape');
  return (
    <>
      <Haut b="projets" mot="Tout voir" />
      <ul className="chantiers">{projets.slice(0, taille === 'petit' ? 2 : 4).map((p) => {
        const e = etapes.filter((x) => x.champs.parentId === p.id), f = e.filter((x) => x.champs.faite).length;
        const suite = e.filter((x) => !x.champs.faite).sort((a, b) => (a.champs.jour ?? '9').localeCompare(b.champs.jour ?? '9') || a.champs.creeLe.localeCompare(b.champs.creeLe))[0];
        return <li key={p.id}><a href="#/projets"><strong>{p.champs.nom}</strong><span className="discret">{suite ? `Prochaine étape : ${suite.champs.titre}` : e.length ? 'Toutes les étapes sont faites' : 'Aucune étape pour le moment'}</span>{e.length > 0 && <progress max={e.length} value={f} aria-label={`${f} étapes sur ${e.length}`} />}</a></li>;
      })}</ul>
    </>
  );
}

function Proches({ t, aujourdhui, taille }: Vue) {
  const echanges = de<Echange>(t, 'echange'), tous = de<Proche>(t, 'proche').map((p) => { const r = rappelProche(p.champs, dernierEchange(p.id, echanges)); return { ...p, du: !!r && r <= aujourdhui }; }).sort((a, b) => Number(b.du) - Number(a.du) || a.champs.nom.localeCompare(b.champs.nom, 'fr'));
  const dus = tous.filter((p) => p.du);
  return (
    <>
      <Haut b="proches" />
      <ul className="portraits">{tous.slice(0, taille === 'grand' ? 10 : 5).map((p) => <li key={p.id}><Portrait nom={p.champs.nom} signe={p.du} /><span>{p.champs.nom.split(' ')[0]}</span></li>)}</ul>
      <p className="discret">{dus.length ? `Peut-être le moment d'écrire à ${dus.slice(0, 2).map((p) => p.champs.nom.split(' ')[0]).join(' ou ')}.` : 'Aucun rappel pour le moment.'}</p>
    </>
  );
}

function Semaine({ t, aujourdhui }: Vue) {
  const jours = Array.from({ length: 7 }, (_, i) => decaler(aujourdhui, i - 6));
  const compter = (type: keyof Tout, f: (c: Record<string, unknown>) => number = () => 1) => { const m = new Map<string, number>(); for (const x of t[type]) { const j = String(x.champs.jour); m.set(j, (m.get(j) ?? 0) + f(x.champs)); } return m; };
  const lignes: [string, Teinte, Map<string, number>, number][] = [
    ['Prières', 'salat', compter('priere', (c) => PRIERES.filter((p) => c[p]).length), 5], ['Lecture', 'religion', compter('lecture'), 1], ['Sport', 'sport', compter('activite'), 1],
    ['Habitudes', 'objectifs', compter('pointage', (c) => Number(!!c.fait)), Math.max(1, t.habitude.length)], ['Proches', 'famille', compter('echange'), 1], ['Sommeil', 'corps', compter('mesure', (c) => Number(c.sommeilMin != null)), 1],
  ];
  const vues = lignes.filter(([, , m]) => jours.some((j) => m.get(j)));
  return (
    <>
      <Haut b="semaine" mot="Bilans" />
      {!vues.length ? <p className="discret">Rien de noté sur les sept derniers jours.</p> : (
        <table className="trame"><thead><tr><td />{jours.map((j) => <th key={j} scope="col" className={j === aujourdhui ? 'ici' : undefined}><abbr title={dateDe(j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })}>{initiale(j)}</abbr></th>)}</tr></thead>
          <tbody>{vues.map(([nom, teinte, m, max]) => <tr key={nom} data-m={teinte}><th scope="row">{nom}</th>{jours.map((j) => { const n = m.get(j) ?? 0; return <td key={j}><i className={n ? undefined : 'rien'} style={style({ '--f': `${35 + 65 * Math.min(1, n / max)}%` })} role="img" aria-label={n ? `${n} noté${n > 1 ? 's' : ''}` : 'Rien de noté'} /></td>; })}</tr>)}</tbody></table>
      )}
    </>
  );
}

function Corps({ t, aujourdhui }: Vue) {
  const m = de<Mesure>(t, 'mesure').sort((a, b) => b.champs.jour.localeCompare(a.champs.jour)), poids = m.filter((x) => x.champs.poidsG != null), nuits = repartir(m, (x: Mesure) => x.sommeilMin, 'semaine', decaler(aujourdhui, -6), aujourdhui), dormi = nuits.filter((n) => n.valeur !== null);
  return (
    <>
      <Haut b="corps" />
      <div className="sport-bloc"><dl className="paires hautes"><div><dt>Dernier poids</dt><dd>{poids[0] ? kilos(poids[0].champs.poidsG!) : 'Non renseigné'}</dd></div><div><dt>Sommeil moyen</dt><dd>{dormi.length ? dureeSommeil(Math.round(dormi.reduce((s, n) => s + n.valeur!, 0) / dormi.length)) : 'Non renseigné'}</dd></div></dl>
        {dormi.length > 0 && <MiniBarres titre={`Sommeil, ${pluriel(dormi.length, 'nuit notée', 'nuits notées')} sur sept`} points={nuits.map((n) => ({ nom: initiale(n.cle), valeur: n.valeur, ici: n.cle === aujourdhui }))} />}</div>
    </>
  );
}

function Idees({ t, taille }: Vue) {
  return <><div className="ligne"><h2>Vos idées</h2><Suite b="idees" mot="Tout voir" /></div><div className="papiers">{trier(t.idee).slice(0, taille === 'petit' ? 2 : 4).map((i) => <CarteIdee key={i.id} id={i.id} idee={i.champs as Idee} enAttente={i.enAttente} />)}</div></>;
}

const ECRANS: Record<Bloc, (v: Vue) => ReactNode> = { jour: Jour, habitudes: Habitudes, salat: Salat, finances: Finances, coran: Coran, sport: Sport, objectifs: Objectifs, projets: Projets, proches: Proches, semaine: Semaine, corps: Corps, idees: Idees };

export function EtatSynchro() {
  const s = useSituation();
  const attente = useEnAttente();
  const saisies = attente > 1 ? `${attente} saisies en attente` : 'une saisie en attente';
  const texte = s === 'hors_ligne' ? (attente ? `Hors ligne, ${saisies}` : 'Hors ligne, dernières données connues')
    : s === 'erreur' ? `Synchronisation interrompue${attente ? `, ${saisies}` : ''}`
    : attente || s === 'en_cours' ? 'Synchronisation en cours' : 'Tout est synchronisé';
  return <p className="etat" role="status"><Icone nom={s === 'a_jour' && !attente ? 'coche' : 'nuage'} taille={18} />{texte}</p>;
}

/** Rappels qui ne doivent pas se perdre dans la page. Chacun vient d'une date saisie. */
function rappels(t: Tout, aujourdhui: string): { texte: string; page: string }[] {
  const mois = aujourdhui.slice(0, 7), r = de<never>(t, 'recurrent'), m = de<never>(t, 'mouvement');
  const passees = [decalerMois(mois, -1), mois].flatMap((x) => echeances(r, m, x)).filter((e) => !e.reglee && e.jour < aujourdhui && e.recurrent.champs.genre !== 'revenu').length;
  const papiers = de<DocumentFiche>(t, 'document').filter((d) => d.champs.echeance && d.champs.echeance >= aujourdhui && d.champs.echeance <= decaler(aujourdhui, 30));
  return [
    ...(passees ? [{ texte: `${pluriel(passees, 'échéance passée', 'échéances passées')} sans règlement noté`, page: 'finances' }] : []),
    ...papiers.slice(0, 2).map((d) => ({ texte: `${d.champs.nom} arrive à échéance le ${dateDe(d.champs.echeance!).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`, page: 'documents' })),
  ];
}

export function Accueil({ nom }: { nom: string }) {
  const t = useToutes();
  const conflits = useConflits();
  const maintenant = useMaintenant();
  const { reglage } = useReglagePriere();
  const [ouvert, setOuvert] = useState(false);
  const aujourdhui = jourDe(maintenant), d = dateDe(aujourdhui), choix = t && de<ReglageAccueil>(t, 'reglageAccueil')[0]?.champs;
  const connus = choix?.connus ?? PREMIERS_BLOCS;
  const blocs: Bloc[] = choix ? [...choix.blocs, ...BLOCS.filter((b) => !connus.includes(b))] : [...BLOCS];
  const taille = (b: Bloc) => choix?.tailles?.[b] ?? TAILLE_DEPART[b], rapides = (choix?.raccourcis ?? RAPIDES_DEPART).filter((r) => SANS_COMPTE || r !== 'document');
  const pleins = t ? blocs.filter((b) => rempli(b, { t, reglage })) : [], vides = t ? blocs.filter((b) => !pleins.includes(b)) : [];
  const large = ranger(pleins, taille, 12, { petit: 4, moyen: 6, grand: 8 }), moyen = ranger(pleins, taille, 2, { petit: 1, moyen: 1, grand: 2 });
  const p = reglage && prochaine(reglage, maintenant), h = reglage && horaires(reglage, aujourdhui), suivi = t && de<Priere>(t, 'priere').find((x) => x.id === idJour(aujourdhui))?.champs;
  const duJour = t ? agenda(t, aujourdhui, aujourdhui).length : 0, alertes = t ? rappels(t, aujourdhui) : [];
  const etendu = useSyncExternalStore(surLargeur, () => grandEcran.matches);
  const heures = maintenant.getHours(), dateLongue = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <main className="page accueil">
      <header className={`hero${p ? ' avec-salat' : ''}`} data-m="salat">
        <Paysage moment={momentDe(maintenant, reglage)} />
        <div className="hero-haut">
          <div className="hero-mots">
            <h1>{heures >= 18 || heures < 4 ? 'Bonsoir' : 'Bonjour'} {nom}</h1>
            <p>{duJour ? `${pluriel(duJour, 'élément', 'éléments')} dans votre journée.` : 'Rien de prévu dans votre journée.'}</p>
          </div>
          <div className="hero-ident">
            <p className="date"><Icone nom="calendrier" taille={30} /><span>{dateLongue}</span></p>
            <p className="hegire"><Icone nom="lune" taille={22} /><span>{dateHegirienne(aujourdhui)} <span lang="ar">هـ</span></span></p>
            <div className="enseigne"><Logo taille={52} /><span>Siloto</span></div>
          </div>
          <div className="hero-outils"><Bascule /><a className="rond verre" href="#/recherche" aria-label="Rechercher"><Icone nom="recherche" /></a></div>
        </div>
        {p && h && (
          <a className="hero-salat" href="#/salat" aria-label={`Prochaine prière, ${NOMS[p.nom]} à ${heure(p.le)}`}>
            <span className="ligne"><span>Prochaine prière<strong>{NOMS[p.nom]} {heure(p.le)}</strong></span><span className="compte"><Icone nom="minuteur" taille={24} />{delai(p.le, maintenant)}</span></span>
            <ArcJour reglage={reglage} jour={aujourdhui} maintenant={maintenant} large={etendu} faites={(n) => !!suivi?.[n]} />
            <span className="stations">{PRIERES.map((n) => <span key={n} className={n === p.nom ? 'prochaine' : undefined}>{NOMS[n]}<strong>{heure(n === p.nom ? p.le : h[n])}</strong></span>)}</span>
          </a>
        )}
        <section className="tuiles" aria-label="Vos espaces">{TUILES.map(([mot, page, icone]) => <a key={page} href={`#/${page}`}><Icone nom={icone} taille={44} />{mot}</a>)}</section>
      </header>

      {conflits.length > 0 && (
        <section className="carte alerte-carte">
          <h2>{conflits.length > 1 ? `${conflits.length} saisies à vérifier` : 'Une saisie à vérifier'}</h2>
          <p>Deux de vos appareils ont changé la même information. Rien n'a été perdu.</p>
          <div><a className="bouton principal" href="#/reglages">Choisir la bonne version</a></div>
        </section>
      )}
      {rapides.length > 0 && <section className="rapides" aria-label="Accès rapides">{rapides.map((r) => { const [mot, page, icone] = RAPIDES[r]; return <a key={r} data-m={teinteRapide(r)} href={`#/${page}`}><span className="tuile"><Icone nom={icone} /></span>{mot}</a>; })}</section>}
      {alertes.length > 0 && <ul className="alertes" aria-label="Rappels importants">{alertes.map((a) => <li key={a.texte}><a href={`#/${a.page}`}><Icone nom="heure" taille={18} />{a.texte}<Icone nom="apres" taille={16} /></a></li>)}</ul>}

      {t && <div className="tableau">{pleins.map((b) => {
        const Ecran = ECRANS[b];
        return <section key={b} className={`bloc bloc-${b}`} data-m={moduleDe(PAGES[b]).teinte} aria-label={NOMS_BLOC[b]} style={style({ '--large': large.get(b)!, '--moyen': moyen.get(b)! })}><Ecran t={t} taille={taille(b)} maintenant={maintenant} aujourdhui={aujourdhui} reglage={reglage} /></section>;
      })}</div>}

      {vides.length > 0 && (
        <section className="section" aria-label="À commencer"><h2>{pleins.length > 1 ? 'À ouvrir quand vous voulez' : 'Par où commencer ?'}</h2>
          <div className="invitations">{vides.map((b) => { const m = moduleDe(PAGES[b]); return <a key={b} data-m={m.teinte} href={`#/${b === 'idees' ? 'noter' : PAGES[b]}`}><span className="tuile"><Icone nom={b === 'habitudes' ? 'repeter' : b === 'coran' ? 'livre' : m.icone} /></span><span><strong>{INVITATIONS[b][0]}</strong><span className="discret">{INVITATIONS[b][1]}</span></span></a>; })}</div>
        </section>
      )}
      {SANS_COMPTE ? <InviteCopie /> : <EtatSynchro />}
      <div className="centre"><button type="button" className="bouton" onClick={() => setOuvert(true)}><Icone nom="reglages" />Personnaliser l'accueil</button></div>
      {ouvert && <Personnaliser blocs={blocs} taille={taille} rapides={rapides} fermer={() => setOuvert(false)} />}
    </main>
  );
}

const INVITATIONS: Record<Bloc, [string, string]> = {
  jour: ['', ''], habitudes: ['Choisir une habitude', 'Une petite suffit pour commencer'], salat: ['Régler les horaires', 'Votre ville et votre méthode'], finances: ['Indiquer un solde', 'Pour connaître votre disponible'], coran: ['Noter un repère', 'Pour reprendre au bon verset'], sport: ['Ajouter une sortie', 'À la main, en GPX ou en FIT'],
  objectifs: ['Fixer un cap', 'À trois, six ou douze mois'], projets: ['Ouvrir un projet', 'Un nom suffit'], proches: ['Ajouter un proche', 'Pour penser à prendre des nouvelles'], semaine: ['Votre semaine', 'Se remplit avec vos saisies'], corps: ['Noter une mesure', 'Poids, sommeil ou récupération'], idees: ['Noter une première idée', 'Avant de l’oublier'],
};

function Personnaliser({ blocs, taille, rapides, fermer }: { blocs: Bloc[]; taille: (b: Bloc) => Taille; rapides: Raccourci[]; fermer: () => void }) {
  const [ordre, setOrdre] = useState(() => [...blocs, ...BLOCS.filter((b) => !blocs.includes(b))]), [vus, setVus] = useState(() => new Set(blocs));
  const [tailles, setTailles] = useState(() => Object.fromEntries(BLOCS.map((b) => [b, taille(b)])) as Record<Bloc, Taille>), [courts, setCourts] = useState(rapides);
  const deplacer = (i: number, sens: 1 | -1) => setOrdre((o) => { const n = [...o]; [n[i], n[i + sens]] = [n[i + sens]!, n[i]!]; return n; });
  const garder = () => void saisir('reglageAccueil', ID_ACCUEIL, 'modifier', { blocs: ordre.filter((b) => vus.has(b)), connus: [...BLOCS], tailles, raccourcis: courts }).then(fermer);
  const origine = () => { setOrdre([...BLOCS]); setVus(new Set(BLOCS)); setTailles({ ...TAILLE_DEPART }); setCourts(RAPIDES_DEPART); };
  return (
    <Boite titre="Personnaliser l'accueil" fermer={fermer}>
      <div className="section">
        <h3>Accès rapides</h3>
        <div className="choix" role="group" aria-label="Accès rapides affichés">{RACCOURCIS.filter((r) => SANS_COMPTE || r !== 'document').map((r) => <button key={r} type="button" data-m={teinteRapide(r)} aria-pressed={courts.includes(r)} onClick={() => setCourts((c) => (c.includes(r) ? c.filter((x) => x !== r) : [...c, r]))}>{RAPIDES[r][0]}</button>)}</div>
        <h3>Blocs</h3>
        <p className="discret">Choisissez ce qui s'affiche, l'ordre et la place. Un bloc plus large montre plus de détails.</p>
        <ul className="ordre">{ordre.map((b, i) => <li key={b} data-m={moduleDe(PAGES[b]).teinte} className={vus.has(b) ? undefined : 'retire'}>
          <label className="case"><input type="checkbox" checked={vus.has(b)} onChange={() => setVus((v) => { const n = new Set(v); if (!n.delete(b)) n.add(b); return n; })} />{NOMS_BLOC[b]}</label>
          <button type="button" className="rond nu" aria-label={`Monter ${NOMS_BLOC[b]}`} disabled={!i} onClick={() => deplacer(i, -1)}><Icone nom="haut" /></button><button type="button" className="rond nu" aria-label={`Descendre ${NOMS_BLOC[b]}`} disabled={i === ordre.length - 1} onClick={() => deplacer(i, 1)}><Icone nom="bas" /></button>
          {vus.has(b) && <div className="tailles" role="group" aria-label={`Place de ${NOMS_BLOC[b]}`}>{TAILLES.map((x) => <button key={x} type="button" aria-pressed={tailles[b] === x} onClick={() => setTailles((v) => ({ ...v, [b]: x }))}>{NOMS_TAILLE[x]}</button>)}</div>}</li>)}</ul>
        <div className="actions pied-boite"><button type="button" className="bouton principal" onClick={garder}>Enregistrer</button><button type="button" className="bouton" onClick={origine}>Remettre comme au départ</button></div></div>
    </Boite>
  );
}
