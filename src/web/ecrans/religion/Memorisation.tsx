import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { nomSourate, sourate } from '../../../partage/coran.ts';
import { aReviser, avancement, ID_REGLAGE_MEMO, idSourate, progressions, versetsMaitrises, type EtatSourate, type Progression } from '../../../partage/memorisation.ts';
import { jourDe } from '../../../partage/salat.ts';
import type { ReglageMemo, Sourate, VersetMemo } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, useEnvoi, visibles } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { jourLong } from '../../formulaire.tsx';
import { useFeuillets } from '../../feuillets.tsx';
import { Icone, type NomIcone } from '../../icones.tsx';
import { sourateOuverte } from '../../modules.ts';
import { useEtroit } from '../../panneaux.tsx';
import { Ecoincon } from './DecorMemo.tsx';

// Chargé à part : le lecteur, le texte et leurs empreintes n'alourdissent pas l'ouverture de Siloto.
const SourateMemo = lazy(() => import('./SourateMemo.tsx'));

export const ETATS_SOURATE = [['enCours', 'En cours'], ['memorisee', 'Mémorisée'], ['aRevoir', 'À réviser']] as const;
export const nomEtat = (e: EtatSourate | null) => ETATS_SOURATE.find(([k]) => k === e)?.[1] ?? 'Non renseigné';
const plat = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export const n = (x: number, mot: string) => `${x.toLocaleString('fr-FR')} ${mot}${x > 1 ? 's' : ''}`;

const surAdresse = (f: () => void) => (addEventListener('hashchange', f), () => removeEventListener('hashchange', f));

export function Memorisation() {
  const adresse = useSyncExternalStore(surAdresse, () => location.hash), numero = sourateOuverte(adresse);
  const fNotes = useFiches('sourate'), fVersets = useFiches('versetMemo'), fReglage = useFiches('reglageMemo');
  if (!fNotes || !fVersets || !fReglage) return null;
  const notes = visibles<Sourate>(fNotes).map((f) => f.champs), versets = visibles<VersetMemo>(fVersets).map((f) => f.champs), reglage = visibles<ReglageMemo>(fReglage).find((f) => f.id === ID_REGLAGE_MEMO)?.champs;
  const l = progressions(versets, notes);
  if (numero) return <Suspense fallback={null}><SourateMemo key={numero} numero={numero} progression={l[numero - 1]!} versets={versets.filter((v) => v.sourate === numero)} note={notes.find((x) => x.numero === numero)} reglage={reglage} /></Suspense>;
  return <Suivi l={l} notes={notes} reglage={reglage} versLaRevision={adresse.endsWith('/reviser')} />;
}

type Filtre = '' | 'memorisee' | 'enCours' | 'aReviser' | 'aucune';
const FILTRES: readonly (readonly [cle: Exclude<Filtre, ''>, nom: string, icone: NomIcone])[] = [['memorisee', 'Mémorisées', 'coche'], ['enCours', 'En cours', 'livre'], ['aReviser', 'À réviser', 'repeter'], ['aucune', 'Non commencées', 'cercle']];
const ORDRES = [['coran', 'Coranique'], ['nom', 'Alphabétique'], ['avancement', 'Progression'], ['revision', 'Dernière révision']] as const;
type Ordre = (typeof ORDRES)[number][0];
type Affichage = 'grille' | 'liste';
const ICONE_ETAT: Record<EtatSourate | 'aucune', NomIcone> = { memorisee: 'coche', enCours: 'livre', aRevoir: 'repeter', aucune: 'cercle' };
/** Ce qui est affiché survit à un aller-retour dans une sourate, jamais à la fermeture de Siloto. « À réviser » s'ouvre en liste, où chaque révision se note. */
const VUE: { filtre: Filtre; ordre: Ordre; toutes: Affichage; reviser: Affichage } = { filtre: '', ordre: 'coran', toutes: 'grille', reviser: 'liste' };

interface Ligne { p: Progression; part: number | null; /** À réviser, ou sue sans révision depuis trente jours. */ due: boolean }

function Suivi({ l, notes, reglage, versLaRevision }: { l: Progression[]; notes: Sourate[]; reglage: ReglageMemo | undefined; versLaRevision: boolean }) {
  const [vue, setVue] = useState(() => (versLaRevision ? { ...VUE, filtre: 'aReviser' as Filtre } : VUE)), [cherche, setCherche] = useState(''), [ajout, setAjout] = useState(false), [reglages, setReglages] = useState(false), etroit = useEtroit(), section = useRef<HTMLElement>(null);
  const regler = (c: Partial<typeof VUE>) => { Object.assign(VUE, vue, c); setVue({ ...VUE }); };
  useEffect(() => { if (versLaRevision) section.current?.scrollIntoView({ block: 'start' }); }, [versLaRevision]);
  const jour = jourDe(new Date()), revoir = aReviser(l, jour), dues = new Set(revoir.map((p) => p.numero)), parNumero = new Map(notes.map((x) => [x.numero, x]));
  const lignes: Ligne[] = l.map((p) => ({ p, part: avancement(p, parNumero.get(p.numero)), due: dues.has(p.numero) }));
  const garde: Record<Filtre, (x: Ligne) => boolean> = { '': () => true, memorisee: (x) => x.p.etat === 'memorisee', enCours: (x) => x.p.etat === 'enCours', aReviser: (x) => x.due, aucune: (x) => !x.p.etat };
  const combien = (f: Filtre) => lignes.filter(garde[f]).length;
  const trier: Record<Ordre, (a: Ligne, b: Ligne) => number> = {
    coran: () => 0, nom: (a, b) => plat(sourate(a.p.numero).nom).localeCompare(plat(sourate(b.p.numero).nom), 'fr'), avancement: (a, b) => (b.part ?? -1) - (a.part ?? -1),
    // Les plus anciennes d'abord, puis celles qui n'ont pas de date, puis celles qui ne sont pas commencées.
    revision: (a, b) => Number(!a.p.etat) - Number(!b.p.etat) || (a.p.revueLe ?? '9').localeCompare(b.p.revueLe ?? '9'),
  };
  const { filtre, ordre } = vue, affichage = filtre === 'aReviser' ? vue.reviser : vue.toutes;
  const montrees = lignes.filter((x) => { const s = sourate(x.p.numero); return garde[filtre](x) && plat(`${s.numero} ${s.nom} ${s.francais}`).includes(plat(cherche.trim())); }).sort((a, b) => trier[ordre](a, b) || a.p.numero - b.p.numero);
  const sues = combien('memorisee'), part = Math.round((100 * sues) / 114), maitrises = versetsMaitrises(l), derniere = reglage?.sourate;
  const titre = filtre ? `${FILTRES.find(([k]) => k === filtre)![1]}` : 'Toutes les sourates';
  const revue = (p: Progression) => void saisir('sourate', idSourate(p.numero), 'modifier', { numero: p.numero, revueLe: jour, ...(p.parVerset ? {} : { etat: 'memorisee' }) });
  const vide = cherche.trim() ? 'Aucune sourate ne correspond à cette recherche.' : filtre === 'aReviser' ? "Rien à réviser aujourd'hui." : 'Aucune sourate ici.', cle = [filtre, ordre, affichage, cherche.trim()].join('|');
  const options = () => setReglages(true);
  const legende = <div className="plaque-memo legende-memo"><strong>Légende :</strong>{([['memorisee', 'Mémorisée (100 %)'], ['enCours', 'En cours (1 à 99 %)'], ['aRevoir', 'À réviser (à renforcer)'], ['aucune', 'Non commencée']] as const).map(([k, nom]) => <span key={k} className={k}><i><Icone nom={ICONE_ETAT[k]} taille={18} /></i>{nom}</span>)}
    {lignes.some((x) => x.due && x.p.etat === 'memorisee') && <p>Le point doré signale une sourate mémorisée sans révision notée depuis 30 jours : elle compte aussi dans « À réviser ».</p>}</div>;
  const reprise = derniere && <a className="reprise-memo" href={`#/religion/memorisation/${derniere}`}><Icone nom="casque" taille={22} />
          <span><strong>Reprendre {sourate(derniere).nom}</strong><small>{!reglage.de || !reglage.a ? 'Dernière sourate ouverte' : reglage.de === reglage.a ? `Verset ${reglage.de}` : `Versets ${reglage.de} à ${reglage.a}`}</small></span><Icone nom="apres" taille={18} /></a>;
  return (
    <div className="suivi-memo">
      {etroit ? reprise : <>
      <Ecoincon />
      <div className="tete-memo"><Icone nom="livre" taille={52} /><div><h2>Ma mémorisation</h2><p>Suivi de mes 114 sourates et de ma progression globale.</p></div>
        {reprise}
      </div>
      </>}

      <section className="plaque-memo bilan-memo" aria-label="Vue d'ensemble">
        <div className="global-memo">
          <div className="anneau-memo" aria-hidden="true"><svg viewBox="0 0 120 120"><defs><linearGradient id="am" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6fe36c" /><stop offset="1" stopColor="#ffd25e" /></linearGradient></defs><circle cx="60" cy="60" r="51" />{sues > 0 && <circle className="part-am" cx="60" cy="60" r="51" pathLength={100} strokeDasharray={`${(100 * sues) / 114} 100`} />}</svg><strong>{part} %</strong></div>
          <div><h3>Progression globale</h3><p><strong>{sues}</strong> / 114 sourates<span className="long-memo"> mémorisées</span></p>
            <div className="jauge-memo" role="progressbar" aria-label="Sourates mémorisées" aria-valuemin={0} aria-valuemax={114} aria-valuenow={sues}><i style={{ width: `${(100 * sues) / 114}%` }} /></div>
            <p>{n(maitrises, 'verset')} maîtrisé{maitrises > 1 ? 's' : ''}</p></div>
        </div>
        <div className="compteurs-memo">{FILTRES.slice(0, 3).map(([k, nom, icone]) => (
          <button type="button" key={k} className={k} aria-pressed={filtre === k} onClick={() => { regler({ filtre: filtre === k ? '' : k }); setCherche(''); }}><i><Icone nom={icone} taille={28} /></i><span>{nom} <strong>{combien(k)}</strong></span></button>))}</div>
      </section>

      {etroit ? <Feuilles key={cle} cle={cle} titre={titre} lignes={montrees} grille={affichage === 'grille'} vide={vide} revue={revue} options={options} regle={filtre === 'aucune' || ordre !== 'coran' || !!cherche.trim()} /> : <>
      <div className="plaque-memo outils-memo">
        <label className="menu-memo"><Icone nom="filtre" taille={18} /><select aria-label="Afficher" value={filtre} onChange={(e) => regler({ filtre: e.target.value as Filtre })}>{[['', 'Toutes'] as const, ...FILTRES].map(([k, nom]) => <option key={k} value={k}>{nom} ({combien(k)})</option>)}</select></label>
        <div className="puces-memo" role="group" aria-label="Filtrer">{FILTRES.map(([k, nom, icone]) => <button type="button" key={k} className={k} aria-pressed={filtre === k} onClick={() => regler({ filtre: filtre === k ? '' : k })}><i><Icone nom={icone} taille={14} /></i>{nom}</button>)}</div>
        <label className="menu-memo ordre-memo"><span>Ordre :</span><select value={ordre} onChange={(e) => regler({ ordre: e.target.value as Ordre })}>{ORDRES.map(([k, nom]) => <option key={k} value={k}>{nom}</option>)}</select></label>
        <div className="affichage-memo" role="group" aria-label="Présentation">{([['grille', 'En grille', 'menu'], ['liste', 'En liste', 'tiroir']] as const).map(([k, nom, icone]) => <button type="button" key={k} aria-label={nom} title={nom} aria-pressed={affichage === k} onClick={() => regler(filtre === 'aReviser' ? { reviser: k } : { toutes: k })}><Icone nom={icone} taille={24} /></button>)}</div>
      </div>

      <section ref={section} className="plaque-memo sourates-memo" aria-label={titre}>
        <div className="tete-sourates"><h3><Icone nom="parchemin" taille={24} /><span aria-live="polite">{titre} ({montrees.length})</span></h3>
          <input type="search" aria-label="Rechercher une sourate" placeholder="Nom ou numéro" value={cherche} onChange={(e) => setCherche(e.target.value)} />
          {combien('aucune') > 0 && <button type="button" className="bouton principal" aria-label="Ajouter une sourate" onClick={() => setAjout(true)}><Icone nom="plus" taille={19} /><span>Ajouter<span> une sourate</span></span></button>}</div>
        {!montrees.length && <p className="rien-memo">{vide}</p>}
        {affichage === 'grille' ? <ul className="grille-memo">{montrees.map((x) => <li key={x.p.numero}><Case {...x} /></li>)}</ul>
          : <ul className="liste-memo">{montrees.map((x) => <li key={x.p.numero}><Rangee {...x} revue={revue} /></li>)}</ul>}
      </section>

      {legende}
      </>}
      {reglages && <Boite titre="Options" fermer={() => setReglages(false)}><form className="options-memo" onSubmit={(e) => { e.preventDefault(); setReglages(false); }}>
        <label>Rechercher une sourate<input type="search" placeholder="Nom ou numéro" value={cherche} onChange={(e) => setCherche(e.target.value)} /></label>
        <div className="deux">
          <label>Afficher<select value={filtre} onChange={(e) => regler({ filtre: e.target.value as Filtre })}>{[['', 'Toutes'] as const, ...FILTRES].map(([k, nom]) => <option key={k} value={k}>{nom} ({combien(k)})</option>)}</select></label>
          <label>Ordre<select value={ordre} onChange={(e) => regler({ ordre: e.target.value as Ordre })}>{ORDRES.map(([k, nom]) => <option key={k} value={k}>{nom}</option>)}</select></label>
        </div>
        <div className="choix" role="group" aria-label="Présentation">{([['grille', 'En grille'], ['liste', 'En liste']] as const).map(([k, nom]) => <button type="button" key={k} aria-pressed={affichage === k} onClick={() => regler(filtre === 'aReviser' ? { reviser: k } : { toutes: k })}>{nom}</button>)}</div>
        {combien('aucune') > 0 && <button type="button" className="bouton" onClick={() => { setReglages(false); setAjout(true); }}><Icone nom="plus" taille={19} />Ajouter une sourate</button>}
        {legende}
        <div className="actions"><button type="submit" className="bouton principal">{montrees.length ? `Voir ${n(montrees.length, 'sourate')}` : 'Aucune sourate trouvée'}</button></div>
      </form></Boite>}
      {ajout && <Ajouter libres={lignes.filter((x) => !x.p.etat).map((x) => x.p.numero)} fermer={() => setAjout(false)} />}
    </div>
  );
}

/** Le feuillet regardé, retrouvé au retour d'une sourate tant que rien d'autre n'est demandé. */
const FEUILLET = { cle: '', pile: [0] };

/** Sur téléphone : les sourates qui tiennent à l'écran, et des flèches pour les autres. */
function Feuilles({ cle, titre, lignes, grille, vide, revue, options, regle }: { cle: string; titre: string; lignes: Ligne[]; grille: boolean; vide: string; revue: (p: Progression) => void; options: () => void; /** Une recherche, un tri ou un filtre que les compteurs ne montrent pas. */ regle: boolean }) {
  if (FEUILLET.cle !== cle) Object.assign(FEUILLET, { cle, pile: [0] });
  const { liste, vues, commande } = useFeuillets(lignes.length, 'Sourates précédentes', 'Sourates suivantes', FEUILLET);
  return (
    <section className="plaque-memo sourates-memo" aria-label={titre}>
      {!lignes.length && <p className="rien-memo">{vide}</p>}
      <ul ref={liste} className={grille ? 'grille-memo' : 'liste-memo'}>{vues(lignes).map((x) => <li key={x.p.numero}>{grille ? <Case {...x} /> : <Rangee {...x} revue={revue} />}</li>)}</ul>
      <div className="pied-memo">{commande}<button type="button" className="ouvrir-memo" aria-haspopup="dialog" onClick={options}><Icone nom="filtre" taille={18} />Options{regle && <i />}</button></div>
    </section>
  );
}

const pourCent = (part: number | null) => (part === null ? '—' : `${part} %`);

/** Une sourate dans la grille. La couleur, l'icône et le nom lu disent le même état. */
function Case({ p, part, due }: Ligne) {
  const s = sourate(p.numero), etat = p.etat ?? 'aucune';
  return (
    <a className={`case-memo ${etat}`} href={`#/religion/memorisation/${p.numero}`} title={`${s.nom}, ${s.francais}`} aria-label={`${nomSourate(p.numero)}, ${p.etat ? nomEtat(p.etat).toLowerCase() : 'non commencée'}${part === null ? '' : `, ${part} %`}${due && etat === 'memorisee' ? ', révision à prévoir' : ''}`}>
      {due && etat === 'memorisee' && <b />}<strong>{p.numero}</strong><span>{s.nom}</span><small><i><Icone nom={ICONE_ETAT[etat]} taille={14} /></i>{pourCent(part)}</small>{part !== null && <em><i style={{ width: `${part}%` }} /></em>}
    </a>
  );
}

function Rangee({ p, part, due, revue }: Ligne & { revue: (p: Progression) => void }) {
  const s = sourate(p.numero), etat = p.etat ?? 'aucune';
  return (
    <article className={`rangee-memo ${etat}`} aria-label={s.nom}>
      <a href={`#/religion/memorisation/${p.numero}`}><b>{p.numero}</b><span><strong>{s.nom}</strong><small>{s.francais}, {s.versets} versets</small></span><span className="arabe" lang="ar" dir="rtl">{s.arabe}</span></a>
      <div><p><i><Icone nom={ICONE_ETAT[etat]} taille={14} /></i>{p.etat ? nomEtat(p.etat) : 'Non commencée'}{part !== null && ` • ${pourCent(part)}`}</p>
        {p.etat && <small>{p.aReviser ? `${n(p.aReviser, 'verset')} à réviser. ` : ''}{p.revueLe ? `Dernière révision le ${jourLong(p.revueLe)}` : 'Aucune révision notée'}</small>}</div>
      {due && !p.aReviser && <button type="button" className="bouton" aria-label={`Revue aujourd'hui, ${s.nom}`} onClick={() => revue(p)}>Revue aujourd'hui</button>}
    </article>
  );
}

/** Commencer le suivi d'une sourate : elle rejoint le tableau avec l'état choisi. */
function Ajouter({ libres, fermer }: { libres: number[]; fermer: () => void }) {
  const { envoi, erreur } = useEnvoi(async (d) => {
    const numero = Number(d.get('numero'));
    if (!libres.includes(numero)) throw new ErreurSaisie('Choisissez une sourate.');
    await saisir('sourate', idSourate(numero), 'modifier', { numero, etat: d.get('etat') as EtatSourate });
  }, fermer);
  return (
    <Boite titre="Ajouter une sourate" fermer={fermer}><form onSubmit={envoi}>
      <label>Sourate<select name="numero" defaultValue="" required><option value="" disabled>Choisir parmi les non commencées</option>{libres.map((x) => <option key={x} value={x}>{nomSourate(x)}</option>)}</select></label>
      <label>Où en êtes-vous ?<select name="etat" defaultValue="enCours">{ETATS_SOURATE.map(([k, nom]) => <option key={k} value={k}>{nom}</option>)}</select></label>
      <p className="discret">Ouvrez ensuite la sourate pour l'écouter et suivre vos versets un par un.</p>
      {erreur}
      <div className="actions"><button type="button" className="bouton" onClick={fermer}>Annuler</button><button type="submit" className="bouton principal">Ajouter</button></div>
    </form></Boite>
  );
}
