import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { rang, sourate } from '../../../partage/coran.ts';
import { confirmer, ID_REGLAGE_MEMO, idSourate, idVerset, rythme, type Plan, type Progression } from '../../../partage/memorisation.ts';
import { jourDe } from '../../../partage/salat.ts';
import { REPETITIONS, type EtatVerset, type ReglageCoran, type ReglageMemo, type Sourate, type VersetMemo } from '../../../partage/types-fiches.ts';
import { LecteurAudio, type EtatLecteur } from '../../audio/lecteur.ts';
import { disponible, RECITATEURS, recitateurDe, type Recitateur } from '../../audio/recitateurs.ts';
import { Boite, visibles } from '../../composants.tsx';
import { chargerTexte, chargerTraduction, type VersetTexte } from '../../coran/pages.ts';
import { MUSHAF, TANZIL, TRADUCTEURS } from '../../coran/sources.ts';
import { changer, saisir, useFiches } from '../../etat.ts';
import { jourLong, useEditeur } from '../../formulaire.tsx';
import { Icone, type NomIcone } from '../../icones.tsx';
import { ETATS_SOURATE, n, nomEtat } from './Memorisation.tsx';

const ETATS: Record<EtatVerset, [nom: string, icone: NomIcone]> = { memorise: ['Mémorisé', 'valide'], enCours: ['En cours', 'livre'], aReviser: ['À réviser', 'repeter'] };
/** Choix pas encore confirmés, sourate par sourate. Ils survivent à un aller-retour dans Siloto, jamais à sa fermeture. */
const BROUILLONS = new Map<number, Brouillon>();
interface Brouillon { etats: Map<number, EtatVerset | null>; /** Versets repris de l'ancien suivi : le jour où ils ont été appris est inconnu. */ repris: Set<number> }
const net = (x: string) => x.replaceAll('<br />', '\n');
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const lien = (href: string, nom: string) => <a href={href} target="_blank" rel="noopener noreferrer">{nom}</a>;
const garder = (p: Partial<ReglageMemo>) => void changer('reglageMemo', ID_REGLAGE_MEMO, () => p);

interface Props { numero: number; progression: Progression; versets: VersetMemo[]; note: Sourate | undefined; reglage: ReglageMemo | undefined }

export default function SourateMemo({ numero, progression, versets, note, reglage }: Props) {
  const s = sourate(numero), jour = jourDe(new Date()), recitateur = recitateurDe(reglage?.recitateur), dispo = disponible(recitateur, numero);
  const [lecteur] = useState(() => {
    const ici = reglage?.sourate === numero && !!reglage.de && !!reglage.a && reglage.de <= reglage.a && reglage.a <= s.versets;
    return new LecteurAudio({ de: ici ? reglage.de! : 1, a: ici ? reglage.a! : s.versets, total: s.versets, mode: reglage?.mode ?? 'plage', fois: reglage?.repetitions ?? 1, continuer: reglage?.continuer ?? false }, reglage?.volume ?? 100);
  });
  const e = useSyncExternalStore(lecteur.abonner, lecteur.lireEtat);
  useEffect(() => { lecteur.choisir(recitateur, numero); }, [lecteur, recitateur, numero]);
  useEffect(() => {
    // Au retour du réseau, les minutages manquants sont redemandés.
    const f = () => { if (lecteur.etat.minutage === 'injoignable') void lecteur.chargerMinutage(); };
    addEventListener('online', f);
    return () => { removeEventListener('online', f); lecteur.fermer(); };
  }, [lecteur]);
  const planifier = (p: Partial<Plan>) => {
    const plan = { ...lecteur.etat.plan, ...p };
    lecteur.planifier(plan);
    garder({ repetitions: plan.fois as ReglageMemo['repetitions'], mode: plan.mode, continuer: plan.continuer, sourate: numero, de: plan.de, a: plan.a });
  };
  /** Un verset de la sélection s'y joue à sa place. Les autres se lisent seuls. */
  const ecouter = (v: number, seul = false) => {
    const p = lecteur.etat.plan;
    if (seul || v < p.de || v > p.a) planifier({ de: v, a: v });
    lecteur.aller(v);
    lecteur.jouer();
  };

  const enregistres = new Map(versets.map((v) => [v.verset, v]));
  const [brouillon, setBrouillon] = useState<Brouillon>(() => BROUILLONS.get(numero) ?? { etats: new Map(), repris: new Set() });
  const poser = (l: number[], etat: EtatVerset | null, repris = false) => setBrouillon((b) => {
    const r = { etats: new Map(b.etats), repris: new Set(b.repris) };
    for (const v of l) {
      if ((enregistres.get(v)?.etat ?? null) === etat) r.etats.delete(v); else r.etats.set(v, etat);
      if (repris) r.repris.add(v); else r.repris.delete(v);
    }
    BROUILLONS.set(numero, r);
    return r;
  });
  const etatDe = (v: number) => (brouillon.etats.has(v) ? brouillon.etats.get(v)! : enregistres.get(v)?.etat ?? null);
  const [erreur, setErreur] = useState(''), [envoi, setEnvoi] = useState(false);
  const enregistrer = async () => {
    setEnvoi(true);
    try {
      for (const [v, etat] of brouillon.etats) await saisir('versetMemo', idVerset(numero, v), 'modifier', { ...confirmer(numero, v, etat, enregistres.get(v), jour, brouillon.repris.has(v)) });
      const vide = { etats: new Map(), repris: new Set<number>() };
      BROUILLONS.set(numero, vide);
      setBrouillon(vide);
      setErreur('');
    } catch { setErreur("La progression n'a pas pu être enregistrée. Vos choix sont toujours affichés : réessayez."); }
    setEnvoi(false);
  };

  const [menu, setMenu] = useState<number | null>(null);
  const { rendu, ouvrir } = useEditeur();
  const objectif = reglage?.objectifSeance, rythmeIci = rythme(numero, versets), apprisCeJour = versets.filter((v) => v.etat === 'memorise' && v.memoriseLe === jour).length;
  const sansEtat = Array.from({ length: s.versets }, (_, i) => i + 1).filter((v) => !etatDe(v));
  const ancien = note?.etat === 'memorisee' || note?.etat === 'aRevoir' ? note.etat : null;
  const attente = brouillon.etats.size;
  return (
    <>
      <div className="fil-memo"><a className="rond nu" href="#/religion/memorisation" aria-label="Retour à la liste"><Icone nom="avant" taille={24} /></a><a href="#/religion/memorisation">Mémorisation</a><Icone nom="apres" taille={18} /><h2 aria-current="page">{s.nom}</h2></div>
      <div className="colonnes-memo">
        <div className="gauche-memo">
          <Lecteur e={e} lecteur={lecteur} numero={numero} recitateur={recitateur} dispo={dispo} planifier={planifier} />
          <Versets numero={numero} e={e} etatDe={etatDe} modifies={brouillon.etats} actif={dispo && e.minutage === 'pret'} cocher={(v, oui) => { const avant = enregistres.get(v)?.etat ?? null; poser([v], oui ? 'memorise' : avant === 'memorise' ? 'enCours' : avant); }} ecouter={ecouter} menu={menu} setMenu={setMenu} poser={(v, x) => poser([v], x)} planifier={planifier} />
        </div>
        <div className="droite-memo">
          <section className="carte" aria-label="Ma progression"><h2>Ma progression — {s.nom}</h2>
            <div className="avancee-memo"><progress max={s.versets} value={progression.memorises} aria-label={`${progression.memorises} versets mémorisés sur ${s.versets}`} /><span>{progression.memorises} / {n(s.versets, 'verset')} ({Math.floor((progression.memorises / s.versets) * 100)} %)</span></div>
            <dl className="comptes-memo">{([['memorise', 'Mémorisés', progression.memorises], ['enCours', 'En cours', progression.enCours], ['aReviser', 'À réviser', progression.aReviser]] as const).map(([k, nom, x]) => <div key={k} className={k}><Icone nom={ETATS[k][1]} taille={24} /><dt>{nom}</dt><dd>{x}</dd></div>)}</dl>
            {!progression.parVerset && note?.versets != null && <p className="discret">Noté auparavant : {n(note.versets, 'verset')} appris, sans préciser lesquels. Cochez-les pour les compter ici.</p>}
          </section>
          {ancien && sansEtat.length > 0 && <section className="carte teinte" aria-label="Ancien suivi"><p>Vous aviez noté cette sourate « {nomEtat(ancien)} ». {progression.parVerset ? `${n(sansEtat.length, 'verset')} sans état.` : "Aucun verset n'a encore d'état."}</p>
            <button type="button" className="bouton" onClick={() => poser(sansEtat, ancien === 'memorisee' ? 'memorise' : 'aReviser', true)}>Reprendre cet état pour {sansEtat.length > 1 ? `ces ${sansEtat.length} versets` : 'ce verset'}</button><p className="discret">Rien n'est enregistré avant votre confirmation. L'ancienne note est conservée.</p></section>}
          <section className="carte plan-memo" aria-label="Plan de mémorisation"><h2><Icone nom="cible" taille={30} />Plan de mémorisation</h2>
            <fieldset><legend>Plage de versets</legend><div className="plage-memo">
              <Verset nom="Du verset" valeur={e.plan.de} total={s.versets} changer={(v) => planifier({ de: v, a: Math.max(v, e.plan.a) })} /><span aria-hidden="true">–</span>
              <Verset nom="Au verset" valeur={e.plan.a} total={s.versets} changer={(v) => planifier({ a: v, de: Math.min(v, e.plan.de) })} /></div>
              {(e.plan.de > 1 || e.plan.a < s.versets) && <><button type="button" className="petit" onClick={() => planifier({ de: 1, a: s.versets })}>Toute la sourate</button>
                <label className="case"><input type="checkbox" checked={e.plan.continuer} onChange={(x) => planifier({ continuer: x.target.checked })} />Continuer ensuite jusqu'à la fin</label></>}
            </fieldset>
            <fieldset><legend>Répéter</legend><div className="choix">{([['verset', 'Chaque verset'], ['plage', 'Toute la plage']] as const).map(([k, nom]) => <button type="button" key={k} aria-pressed={e.plan.mode === k} onClick={() => planifier({ mode: k })}>{nom}</button>)}</div></fieldset>
            <div className="objectif-memo"><Icone nom="etude" taille={28} /><p>Objectif de la séance<strong>{objectif ? `Mémoriser ${n(objectif, 'verset')}` : 'Non renseigné'}</strong>{!!objectif && apprisCeJour > 0 && <span className="discret">{n(apprisCeJour, 'verset')} aujourd'hui</span>}</p>
              <button type="button" className="rond" aria-label="Modifier l'objectif de la séance" onClick={() => ouvrir({ type: 'reglageMemo', titre: 'Objectif de la séance', id: ID_REGLAGE_MEMO, sansDate: true, sansSuppression: true, fiche: reglage && { id: ID_REGLAGE_MEMO, champs: reglage }, champs: [{ cle: 'objectifSeance', nom: 'Versets à mémoriser', genre: 'nombre', echelle: 1, min: 1, max: 286, aide: 'Laissez vide pour ne pas en fixer.' }] })}><Icone nom="modifier" taille={19} /></button></div>
            <button type="button" className="bouton principal" disabled={!attente || envoi} onClick={() => void enregistrer()}><Icone nom="coche" taille={24} />Enregistrer la progression</button>
            <p className="discret" role="status">{attente ? `${n(attente, 'verset')} à confirmer.` : 'Cochez un verset ou changez son état, puis enregistrez.'}{attente > 0 && <button type="button" className="petit" onClick={() => { const vide = { etats: new Map(), repris: new Set<number>() }; BROUILLONS.set(numero, vide); setBrouillon(vide); }}>Annuler</button>}</p>
            {erreur && <p role="alert" className="alerte">{erreur}</p>}
          </section>
          <section className="carte reperes-memo" aria-label="Mes repères"><h2>Mes repères pour {s.nom}</h2>
            <dl>
              <div><Icone nom="calendrier" taille={30} /><dt>Dernière révision</dt><dd>{progression.revueLe ? jourLong(progression.revueLe) : 'Non renseignée'}</dd>{progression.revueLe !== jour && <button type="button" className="petit" onClick={() => void saisir('sourate', idSourate(numero), 'modifier', { numero, revueLe: jour })}>Révisée aujourd'hui</button>}</div>
              <div><Icone nom="barres" taille={30} /><dt>Rythme</dt><dd>{rythmeIci === null ? 'Non renseigné' : `${rythmeIci.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} verset${rythmeIci >= 2 ? 's' : ''} / séance`}</dd></div>
              <div><Icone nom="cible" taille={30} /><dt>Statut de la sourate</dt><dd>{nomEtat(progression.etat)}</dd>{!progression.parVerset && <button type="button" className="rond nu" aria-label="Modifier le statut de la sourate" onClick={() => ouvrir({
                type: 'sourate', titre: `${numero}. ${s.nom}`, id: idSourate(numero), fixe: { numero }, sansDate: true, sansSuppression: true, fiche: note && { id: idSourate(numero), champs: note },
                champs: [{ cle: 'etat', nom: 'Où en êtes-vous ?', genre: 'choix', choix: ETATS_SOURATE }, { cle: 'versets', nom: `Versets appris, sur ${s.versets}`, genre: 'nombre', echelle: 1, max: s.versets }, { cle: 'revueLe', nom: 'Dernière révision', genre: 'date' }],
              })}><Icone nom="modifier" taille={19} /></button>}</div>
            </dl>
          </section>
        </div>
      </div>
      <Sources recitateur={recitateur} />
      {rendu}
    </>
  );
}

function Verset({ nom, valeur, total, changer: suite }: { nom: string; valeur: number; total: number; changer: (v: number) => void }) {
  return <select aria-label={nom} value={valeur} onChange={(x) => suite(Number(x.target.value))}>{Array.from({ length: total }, (_, i) => <option key={i} value={i + 1}>{nom} {i + 1}</option>)}</select>;
}

function Lecteur({ e, lecteur, numero, recitateur, dispo, planifier }: { e: EtatLecteur; lecteur: LecteurAudio; numero: number; recitateur: Recitateur; dispo: boolean; planifier: (p: Partial<Plan>) => void }) {
  const s = sourate(numero), actif = e.phase === 'lecture' || e.phase === 'chargement', { plan, position } = e, seul = plan.de === plan.a, entiere = plan.de === 1 && plan.a === plan.total;
  const [son, setSon] = useState(false);
  const passage = position.apres || (plan.fois === 1 && position.tour === 1) ? '' : plan.fois === 0 ? `, passage ${position.tour}` : `, passage ${position.tour} sur ${plan.fois}`;
  const ou = e.minutage !== 'pret' ? 'Sourate entière' : `${entiere ? 'Sourate entière' : seul ? `Verset ${plan.de} seul` : `Versets ${plan.de} à ${plan.a}`}${e.phase === 'arret' ? '' : ` • verset ${position.verset}${passage}`}`;
  const mot = !dispo ? `${recitateur.nom} : cette sourate n'est pas disponible chez la source. Choisissez un autre récitateur.`
    : e.message || (e.minutage === 'absent' ? "Aucun minutage fiable n'est disponible pour cet enregistrement. Seule la sourate entière peut être écoutée, sans suivi des versets."
      : e.minutage === 'injoignable' ? "Les minutages n'ont pas pu être chargés. Seule la sourate entière peut être écoutée pour l'instant." : '');
  return (
    <section className="lecteur-memo" aria-label="Lecteur audio">
      <Rosace /><Rosace />
      <h2>{s.nom} <span className="arabe" lang="ar" dir="rtl">({s.arabe})</span></h2>
      <p>Sourate {numero} • {n(s.versets, 'verset')} • {s.francais}</p>
      <p className="nom-memo">{recitateur.nom}</p>
      <p className="ou-memo">{ou}</p>
      <div className="barre-memo"><input type="range" aria-label="Position de lecture" min={0} max={Math.max(1, Math.floor(e.duree ?? 1))} step={1} value={Math.min(Math.floor(e.temps), Math.floor(e.duree ?? 1))} disabled={!dispo || e.duree === null} aria-valuetext={`${minutes(e.temps)}${e.duree === null ? '' : ` sur ${minutes(e.duree)}`}`} style={{ '--part': `${e.duree ? Math.min(100, (e.temps / e.duree) * 100) : 0}%` } as React.CSSProperties} onChange={(x) => lecteur.deplacer(Number(x.target.value))} />
        <span>{minutes(e.temps)}</span><span>{e.duree === null ? '–:––' : minutes(e.duree)}</span></div>
      <div className="commandes-memo">
        <button type="button" aria-pressed={plan.mode === 'verset'} aria-label={plan.mode === 'verset' ? 'Répétition de chaque verset. Passer à toute la plage' : 'Répétition de toute la plage. Passer à chaque verset'} title={plan.mode === 'verset' ? 'Répète chaque verset' : 'Répète toute la plage'} onClick={() => planifier({ mode: plan.mode === 'verset' ? 'plage' : 'verset' })}><Icone nom="repeter" taille={21} />{plan.mode === 'verset' && <small aria-hidden="true">1</small>}</button>
        <button type="button" className="moyen" aria-label="Verset précédent" disabled={!lecteur.peut(-1)} onClick={() => pas(-1)}><Icone nom="precedent" taille={23} /></button>
        <button type="button" className="grand" aria-label={actif ? 'Pause' : 'Lire'} aria-busy={e.phase === 'chargement'} disabled={!dispo} onClick={() => lecteur.basculer()}><Icone nom={actif ? 'pause' : 'lire'} taille={32} /></button>
        <button type="button" className="moyen" aria-label="Verset suivant" disabled={!lecteur.peut(1)} onClick={() => pas(1)}><Icone nom="suivant" taille={23} /></button>
        <button type="button" aria-label="Volume" aria-expanded={son} onClick={() => setSon(!son)}><Icone nom="volume" taille={21} /></button>
      </div>
      {son && (e.volumeReglable ? <label className="volume-memo">Volume<input type="range" min={0} max={100} step={5} value={e.volume} style={{ '--part': `${e.volume}%` } as React.CSSProperties} onChange={(x) => { const v = Number(x.target.value); lecteur.regler(v); garder({ volume: v }); }} /><span>{e.volume} %</span></label>
        : <p className="volume-memo">Sur cet appareil, le volume se règle avec ses boutons.</p>)}
      {mot && <p className="mot-memo" role="status">{mot}{e.minutage === 'injoignable' && !e.message && <button type="button" className="petit" onClick={() => void lecteur.chargerMinutage()}>Réessayer</button>}</p>}
      <div className="reglages-memo">
        <label><Icone nom="casque" taille={24} /><span>Récitateur</span><select value={recitateur.cle} onChange={(x) => garder({ recitateur: x.target.value })}>{RECITATEURS.map((r) => <option key={r.cle} value={r.cle} title={r.nom}>{r.court}{disponible(r, numero) ? '' : ' (sourate indisponible)'}</option>)}</select></label>
        <div role="group" aria-label="Nombre de répétitions"><Icone nom="repeter" taille={22} /><span>Répétition</span>{REPETITIONS.map((x) => <button type="button" key={x} aria-pressed={plan.fois === x} aria-label={x ? `${x} fois` : 'Sans fin'} onClick={() => planifier({ fois: x })}>{x ? `${x}×` : 'Boucle ∞'}</button>)}</div>
      </div>
    </section>
  );
  function pas(d: 1 | -1) {
    const v = position.verset + d;
    // Un verset écouté seul laisse la place à son voisin, avec la même répétition.
    if (seul && !position.apres) planifier({ de: v, a: v });
    lecteur.aller(v);
  }
}

const Rosace = () => <svg className="rosace" aria-hidden="true" viewBox="0 0 200 200"><g fill="none" stroke="currentColor" strokeWidth="1.500">{[0, 1, 2, 3, 4, 5].flatMap((i) => [0, 1, 2, 3, 4].map((j) => <g key={`${i}-${j}`} transform={`translate(${i * 40} ${j * 40})`}><path d="M-14-14h28v28h-28z" /><path d="M0-20 20 0 0 20-20 0z" /><circle r="7" /></g>))}</g></svg>;

const TEXTE_ABSENT = "Le texte des versets n'a pas pu être chargé. Il s'affichera dès que vous aurez du réseau.";
function Versets({ numero, e, etatDe, modifies, actif, cocher, ecouter, menu, setMenu, poser, planifier }: {
  numero: number; e: EtatLecteur; etatDe: (v: number) => EtatVerset | null; modifies: Map<number, EtatVerset | null>; actif: boolean; cocher: (v: number, oui: boolean) => void; ecouter: (v: number, seul?: boolean) => void;
  menu: number | null; setMenu: (v: number | null) => void; poser: (v: number, etat: EtatVerset | null) => void; planifier: (p: Partial<Plan>) => void;
}) {
  const s = sourate(numero), traduction = visibles<ReglageCoran>(useFiches('reglageCoran'))[0]?.champs.traduction ?? 'french_rashid';
  const [texte, setTexte] = useState<VersetTexte[] | null>(null), [sens, setSens] = useState<[string, string][] | null>(null), [manque, setManque] = useState(false), [essai, setEssai] = useState(0);
  useEffect(() => {
    let ici = true;
    Promise.all([chargerTexte(), chargerTraduction(traduction)]).then(([t, x]) => { if (ici) { setTexte(t); setSens(x); setManque(false); } }, () => { if (ici) setManque(true); });
    return () => { ici = false; };
  }, [traduction, essai]);
  useEffect(() => {
    if (!manque) return;
    const f = () => setEssai((x) => x + 1);
    addEventListener('online', f);
    return () => removeEventListener('online', f);
  }, [manque]);
  // Le verset récité reste visible, sans jamais disputer le défilement à la personne.
  const liste = useRef<HTMLOListElement>(null), dernierGeste = useRef(0);
  useEffect(() => {
    const f = () => { dernierGeste.current = Date.now(); };
    for (const x of ['wheel', 'touchmove', 'keydown'] as const) addEventListener(x, f, { passive: true });
    return () => { for (const x of ['wheel', 'touchmove', 'keydown'] as const) removeEventListener(x, f); };
  }, []);
  useEffect(() => {
    if (!e.recite || e.phase !== 'lecture' || Date.now() - dernierGeste.current < 6000) return;
    const l = liste.current?.children[e.recite - 1], r = l?.getBoundingClientRect();
    if (r && (r.top < 70 || r.bottom > innerHeight - 110)) l!.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [e.recite, e.phase]);
  const premier = rang(numero, 1) - 1, basmala = texte?.[premier]?.basmala, t = TRADUCTEURS[traduction];
  const lignes = useMemo(() => Array.from({ length: s.versets }, (_, i) => i + 1), [s.versets]);
  const noteMenu = menu ? sens?.[premier + menu - 1]?.[1] : '';
  return (
    <section className="versets-memo" aria-label="Versets">
      {manque && <p className="carte" role="alert">{TEXTE_ABSENT}<button type="button" className="bouton" onClick={() => setEssai((x) => x + 1)}>Réessayer</button></p>}
      {basmala && <p className="arabe basmala-memo" lang="ar" dir="rtl">{basmala}</p>}
      <ol ref={liste}>{lignes.map((v) => {
        const etat = etatDe(v), dans = v >= e.plan.de && v <= e.plan.a && (e.plan.de > 1 || e.plan.a < s.versets);
        return (
          <li key={v} className={[etat ?? '', e.recite === v ? 'recite' : '', dans ? 'choisi' : ''].join(' ').trim() || undefined} aria-current={e.recite === v ? 'true' : undefined}>
            <input type="checkbox" aria-label={`Verset ${v} mémorisé`} checked={etat === 'memorise'} onChange={(x) => cocher(v, x.target.checked)} />
            <button type="button" className="medaillon" aria-label={`Écouter le verset ${v}`} disabled={!actif} onClick={() => ecouter(v)}><svg aria-hidden="true" viewBox="0 0 40 40"><path d="M20 2.500l5.200 4.900 7.200-.2-.2 7.200L37.500 20l-5.300 5.600.2 7.200-7.200-.2-5.200 4.900-5.200-4.900-7.200.2.2-7.200L2.500 20l5.300-5.600-.2-7.200 7.200.2z" /></svg><span>{v}</span></button>
            <p className="sens" lang="fr">{sens ? net(sens[premier + v - 1]![0]) : ''}</p>
            <p className="arabe" lang="ar" dir="rtl">{texte?.[premier + v - 1]?.texte ?? ''}</p>
            <button type="button" className={`etat-memo ${etat ?? 'rien'}${modifies.has(v) ? ' modifie' : ''}`} aria-label={`Verset ${v} : ${etat ? ETATS[etat][0] : 'non renseigné'}${modifies.has(v) ? ', à confirmer' : ''}. Changer`} onClick={() => setMenu(v)}>{etat && <Icone nom={ETATS[etat][1]} taille={17} />}{etat ? ETATS[etat][0] : 'Non renseigné'}</button>
            <button type="button" className="rond nu" aria-label={`Options du verset ${v}`} onClick={() => setMenu(v)}><Icone nom="options" taille={20} /></button>
          </li>
        );
      })}</ol>
      <p className="discret source-memo">Texte arabe : {lien(TANZIL.lien, 'Tanzil Project')}, sans modification. {t.nom}, version {t.version}, {lien(t.lien, 'QuranEnc.com')}. Une traduction rend le sens et ne remplace pas le texte arabe.</p>
      {menu && <Boite titre={`Verset ${menu}`} fermer={() => setMenu(null)}><div className="menu-memo">
        <h3>Où en êtes-vous ?</h3>
        <div className="choix" role="group" aria-label="État du verset">{([...Object.entries(ETATS).map(([k, [nom]]) => [k, nom] as const), [null, 'Non renseigné'] as const]).map(([k, nom]) => <button type="button" key={nom} aria-pressed={etatDe(menu) === k} onClick={() => { poser(menu, k as EtatVerset | null); setMenu(null); }}>{nom}</button>)}</div>
        <p className="discret">À confirmer ensuite avec « Enregistrer la progression ».</p>
        <h3>Écoute</h3>
        <div className="actions">
          <button type="button" className="bouton" disabled={!actif} onClick={() => { ecouter(menu, true); setMenu(null); }}><Icone nom="lire" taille={18} />Lire ce verset seul</button>
          <button type="button" className="bouton" onClick={() => { planifier({ de: menu, a: Math.max(menu, e.plan.a) }); setMenu(null); }}>Commencer la plage ici</button>
          <button type="button" className="bouton" onClick={() => { planifier({ a: menu, de: Math.min(menu, e.plan.de) }); setMenu(null); }}>Terminer la plage ici</button>
        </div>
        {noteMenu && <><h3>Notes de la traduction</h3><p className="notes-memo">{net(noteMenu)}</p></>}
      </div></Boite>}
    </section>
  );
}

function Sources({ recitateur: r }: { recitateur: Recitateur }) {
  return (
    <details className="carte sources-memo"><summary>Sources et confidentialité</summary>
      <p><strong>Récitation :</strong> {r.nom}, {r.riwaya}, {r.style}. Écoutée en direct depuis {lien(r.lien, r.source)}, qui publie aussi les minutages. Siloto n'en garde aucune copie.</p>
      <p><strong>Texte arabe :</strong> {TANZIL.nom}, {TANZIL.organisme}, importé le {TANZIL.importation}. {TANZIL.licence} {lien(TANZIL.lien, 'tanzil.net')}</p>
      <p><strong>Pages du Mushaf :</strong> l'onglet Lecture affiche le {MUSHAF.edition}.</p>
      <p><strong>Confidentialité :</strong> ouvrir une sourate demande ses minutages à {r.source}, et l'écouter y demande l'enregistrement. Ce site voit alors votre adresse IP, la sourate et le récitateur. Votre progression, vos sélections et votre prénom ne sont jamais envoyés.</p>
    </details>
  );
}
