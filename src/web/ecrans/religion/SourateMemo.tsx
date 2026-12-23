import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { rang, SOURATES, sourate } from '../../../partage/coran.ts';
import { confirmer, ID_REGLAGE_MEMO, idSourate, idVerset, morceaux, type Plan, type Progression } from '../../../partage/memorisation.ts';
import { dateDe, jourDe } from '../../../partage/salat.ts';
import { REPETITIONS, type EtatVerset, type ReglageMemo, type Sourate, type VersetMemo } from '../../../partage/types-fiches.ts';
import { LecteurAudio, type EtatLecteur } from '../../audio/lecteur.ts';
import { disponible, RECITATEURS, recitateurDe, type Recitateur } from '../../audio/recitateurs.ts';
import { Boite } from '../../composants.tsx';
import { chargerTexte, type VersetTexte } from '../../coran/pages.ts';
import { MUSHAF, TANZIL } from '../../coran/sources.ts';
import { changer, saisir } from '../../etat.ts';
import { useEditeur } from '../../formulaire.tsx';
import { Icone, type NomIcone } from '../../icones.tsx';
import '../../style/seance.css';
import { Aile, Crepuscule } from './DecorSeance.tsx';
import { ETATS_SOURATE, n, nomEtat } from './Memorisation.tsx';

const ETATS: Record<EtatVerset, [nom: string, pluriel: string, icone: NomIcone]> = { memorise: ['Maîtrisé', 'Maîtrisés', 'valide'], enCours: ['En apprentissage', 'En apprentissage', 'livre'], aReviser: ['À revoir', 'À revoir', 'repeter'] };
const CLES = Object.keys(ETATS) as EtatVerset[];
/** Choix pas encore confirmés, sourate par sourate. Ils survivent à un aller-retour dans Siloto, jamais à sa fermeture. */
const BROUILLONS = new Map<number, Brouillon>();
interface Brouillon { etats: Map<number, EtatVerset | null>; /** Versets repris de l'ancien suivi : le jour où ils ont été appris est inconnu. */ repris: Set<number> }
const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const jourCourt = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const lien = (href: string, nom: string) => <a href={href} target="_blank" rel="noopener noreferrer">{nom}</a>;
const garder = (p: Partial<ReglageMemo>) => void changer('reglageMemo', ID_REGLAGE_MEMO, () => p);

const LARGE = matchMedia('(min-width: 720px)');
const surLargeur = (f: () => void) => (LARGE.addEventListener('change', f), () => LARGE.removeEventListener('change', f));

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
  const annuler = () => { const vide = { etats: new Map(), repris: new Set<number>() }; BROUILLONS.set(numero, vide); setBrouillon(vide); };

  const [choisi, setChoisi] = useState<number | null>(null), [boite, setBoite] = useState(false);
  const { rendu, ouvrir } = useEditeur();
  // Le verset touché reste visible au-dessus de sa réglette.
  useEffect(() => {
    const bas = choisi && document.querySelector(`[data-verset="${choisi}"] .medaillon`)?.getBoundingClientRect().bottom, haut = document.querySelector('.reglette')?.getBoundingClientRect().top;
    if (bas && haut && bas > haut - 8) scrollBy({ top: bas - haut + 24, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [choisi]);
  const sansEtat = Array.from({ length: s.versets }, (_, i) => i + 1).filter((v) => !etatDe(v));
  const ancien = note?.etat === 'memorisee' || note?.etat === 'aRevoir' ? note.etat : null;
  const attente = brouillon.etats.size, actif = dispo && e.minutage === 'pret', { de, a } = e.plan;
  // Le lecteur bat plusieurs fois par seconde : le texte n'est redessiné que si l'un de ses versets change.
  const mushaf = useMemo(() => <Mushaf numero={numero} recite={e.recite} suivre={e.phase === 'lecture'} choisi={choisi} choisir={setChoisi} de={de} a={a} etats={Array.from({ length: s.versets }, (_, i) => etatDe(i + 1))} modifies={brouillon.etats} />, [numero, e.recite, e.phase, choisi, de, a, brouillon, versets]);
  return (
    <>
      <main className="seance">
        <header className="bandeau-seance"><Crepuscule />
          <a className="bouton-seance" href="#/religion/memorisation" aria-label="Retour à la vue générale de Mémorisation"><Icone nom="avant" taille={24} /></a>
          <Icone nom="livre" taille={38} /><div><h1>Mémorisation</h1><p>Apprendre, réviser et consolider ma mémorisation</p></div></header>
        <section className="tete-seance" aria-label="Sourate">
          <Voisine numero={numero - 1} sens="précédente" />
          <div className="nom-seance"><h2><span>Sourate </span>{s.nom} <span className="arabe" lang="ar" dir="rtl">{s.arabe}</span></h2><p>Sourate {numero} • {n(s.versets, 'verset')}</p></div>
          <Voisine numero={numero + 1} sens="suivante" />
          <div className="revision-seance"><Icone nom="calendrier" taille={26} /><p>{progression.revueLe ? <><span>Dernière révision</span> <strong>{jourCourt(progression.revueLe)}</strong></> : 'Aucune révision enregistrée'}</p>
            <button type="button" className="options-seance" aria-label="Options de la sourate" onClick={() => setBoite(true)}><Icone nom="options" taille={22} /></button></div>
        </section>
        <Lecteur e={e} lecteur={lecteur} numero={numero} recitateur={recitateur} dispo={dispo} planifier={planifier} />
        <div className="travail-seance">
          {mushaf}
          <Progres numero={numero} progression={progression} versets={versets} choisir={(v) => { setChoisi(v); montrer(v); }}>
            {!progression.parVerset && note?.versets != null && <p>Noté auparavant : {n(note.versets, 'verset')} appris, sans préciser lesquels.</p>}
            {ancien && sansEtat.length > 0 && <section aria-label="Ancien suivi"><p>Vous aviez noté cette sourate « {nomEtat(ancien)} ». {progression.parVerset ? `${n(sansEtat.length, 'verset')} sans état.` : "Aucun verset n'a encore d'état."}</p>
              <button type="button" className="bouton" onClick={() => poser(sansEtat, ancien === 'memorisee' ? 'memorise' : 'aReviser', true)}>Reprendre cet état pour {sansEtat.length > 1 ? `ces ${sansEtat.length} versets` : 'ce verset'}</button><p>Rien n'est enregistré avant votre confirmation. L'ancienne note est conservée.</p></section>}
          </Progres>
        </div>
        <Sources recitateur={recitateur} />
        {(choisi || attente > 0 || erreur) && <section className="reglette" aria-label={choisi ? `Verset ${choisi}` : 'Progression à enregistrer'}>
          {choisi && <>
            <div className="tete-reglette"><strong>Verset {choisi}</strong>
              <div className="ecoute-reglette">
                <button type="button" disabled={!actif} aria-label={`Écouter le verset ${choisi}`} onClick={() => ecouter(choisi)}><Icone nom="lire" taille={17} />Écouter</button>
                <button type="button" disabled={!actif} aria-label="Lire ce verset seul" onClick={() => ecouter(choisi, true)}><Icone nom="repeter" taille={17} />Seul</button>
                <button type="button" aria-label="Commencer la plage ici" onClick={() => planifier({ de: choisi, a: Math.max(choisi, e.plan.a) })}>Début de plage</button>
                <button type="button" aria-label="Terminer la plage ici" onClick={() => planifier({ a: choisi, de: Math.min(choisi, e.plan.de) })}>Fin de plage</button>
              </div>
              <button type="button" className="fermer-reglette" aria-label="Fermer les réglages du verset" onClick={() => setChoisi(null)}><Icone nom="fermer" taille={20} /></button></div>
            <div className="etats-reglette" role="group" aria-label="État du verset">{CLES.map((k) => <button type="button" key={k} className={k} aria-pressed={etatDe(choisi) === k} onClick={() => poser([choisi], k)}><Icone nom={ETATS[k][2]} taille={18} />{ETATS[k][0]}</button>)}
              <button type="button" aria-pressed={etatDe(choisi) === null} onClick={() => poser([choisi], null)}>Non renseigné</button></div>
          </>}
          {attente > 0 && <div className="confirmer-reglette"><p role="status">{n(attente, 'verset')} à confirmer.</p><button type="button" onClick={annuler}>Annuler</button><button type="button" className="enregistrer" disabled={envoi} onClick={() => void enregistrer()}><Icone nom="coche" taille={20} />Enregistrer la progression</button></div>}
          {erreur && <p role="alert">{erreur}</p>}
        </section>}
      </main>
      {boite && <Boite titre={`${numero}. ${s.nom}`} fermer={() => setBoite(false)}><div className="menu-seance">
        <p>{progression.revueLe ? `Dernière révision : ${jourCourt(progression.revueLe)}.` : 'Aucune révision enregistrée.'} Statut de la sourate : {nomEtat(progression.etat).toLowerCase()}.</p>
        {progression.revueLe !== jour && <button type="button" className="bouton principal" onClick={() => { void saisir('sourate', idSourate(numero), 'modifier', { numero, revueLe: jour }); setBoite(false); }}><Icone nom="coche" taille={20} />Révisée aujourd'hui</button>}
        {progression.parVerset ? <p className="discret">Le statut suit maintenant l'état de vos versets.</p> : <button type="button" className="bouton" onClick={() => { setBoite(false); ouvrir({
          type: 'sourate', titre: `${numero}. ${s.nom}`, id: idSourate(numero), fixe: { numero }, sansDate: true, sansSuppression: true, fiche: note && { id: idSourate(numero), champs: note },
          champs: [{ cle: 'etat', nom: 'Où en êtes-vous ?', genre: 'choix', choix: ETATS_SOURATE }, { cle: 'versets', nom: `Versets appris, sur ${s.versets}`, genre: 'nombre', echelle: 1, max: s.versets }, { cle: 'revueLe', nom: 'Dernière révision', genre: 'date' }],
        }); }}><Icone nom="modifier" taille={18} />Modifier le statut de la sourate</button>}
      </div></Boite>}
      {rendu}
    </>
  );
}

function Voisine({ numero, sens }: { numero: number; sens: string }) {
  const s = SOURATES[numero - 1], icone = <Icone nom={sens === 'suivante' ? 'apres' : 'avant'} taille={24} />;
  return s ? <a className="bouton-seance" href={`#/religion/memorisation/${numero}`} aria-label={`Sourate ${sens} : ${s.nom}`} title={s.nom}>{icone}</a> : <span className="bouton-seance absent" aria-hidden="true">{icone}</span>;
}

function Verset({ nom, valeur, total, changer: suite }: { nom: string; valeur: number; total: number; changer: (v: number) => void }) {
  return <select aria-label={nom} value={valeur} onChange={(x) => suite(Number(x.target.value))}>{Array.from({ length: total }, (_, i) => <option key={i} value={i + 1}>{nom} {i + 1}</option>)}</select>;
}

function Lecteur({ e, lecteur, numero, recitateur, dispo, planifier }: { e: EtatLecteur; lecteur: LecteurAudio; numero: number; recitateur: Recitateur; dispo: boolean; planifier: (p: Partial<Plan>) => void }) {
  const large = useSyncExternalStore(surLargeur, () => LARGE.matches), s = sourate(numero), actif = e.phase === 'lecture' || e.phase === 'chargement', { plan, position } = e, seul = plan.de === plan.a, entiere = plan.de === 1 && plan.a === plan.total;
  const [son, setSon] = useState(false), [choix, setChoix] = useState(false);
  const passage = position.apres || (plan.fois === 1 && position.tour === 1) ? '' : plan.fois === 0 ? `, passage ${position.tour}` : `, passage ${position.tour} sur ${plan.fois}`;
  const ou = e.minutage !== 'pret' ? 'Sourate entière' : `${entiere ? 'Sourate entière' : seul ? `Verset ${plan.de} seul` : `Versets ${plan.de} à ${plan.a}`}${e.phase === 'arret' ? '' : ` • verset ${position.verset}${passage}`}`;
  const mot = !dispo ? `${recitateur.nom} : cette sourate n'est pas disponible chez la source. Choisissez un autre récitateur.`
    : e.message || (e.minutage === 'absent' ? "Aucun minutage fiable n'est disponible pour cet enregistrement. Seule la sourate entière peut être écoutée, sans suivi des versets. Un autre récitateur peut le permettre."
      : e.minutage === 'injoignable' ? "Les minutages n'ont pas pu être chargés. Seule la sourate entière peut être écoutée pour l'instant." : '');
  const volume = e.volumeReglable ? <label className="volume-memo"><input type="range" aria-label="Volume" min={0} max={100} step={5} value={e.volume} style={{ '--part': `${e.volume}%` } as React.CSSProperties} aria-valuetext={`${e.volume} %`} onChange={(x) => { const v = Number(x.target.value); lecteur.regler(v); garder({ volume: v }); }} /></label>
    : <p className="volume-memo">Sur cet appareil, le volume se règle avec ses boutons.</p>;
  return (
    <section className="lecteur-memo" aria-label="Lecteur audio">
      <label className="recitateur-memo"><Icone nom="casque" taille={26} /><span>Récitateur</span><select value={recitateur.cle} onChange={(x) => garder({ recitateur: x.target.value })}>{RECITATEURS.map((r) => <option key={r.cle} value={r.cle} title={r.nom}>{large ? r.nom.replace('Cheikh ', '') : r.court}{disponible(r, numero) ? '' : ' (sourate indisponible)'}</option>)}</select></label>
      <div className="commandes-memo">
        <button type="button" aria-pressed={plan.mode === 'verset'} aria-label={plan.mode === 'verset' ? 'Répétition de chaque verset. Passer à toute la plage' : 'Répétition de toute la plage. Passer à chaque verset'} title={plan.mode === 'verset' ? 'Répète chaque verset' : 'Répète toute la plage'} onClick={() => planifier({ mode: plan.mode === 'verset' ? 'plage' : 'verset' })}><Icone nom="repeter" taille={21} />{plan.mode === 'verset' && <small aria-hidden="true">1</small>}</button>
        <button type="button" aria-label="Verset précédent" disabled={!lecteur.peut(-1)} onClick={() => pas(-1)}><Icone nom="precedent" taille={21} /></button>
        <button type="button" className="grand" aria-label={actif ? 'Pause' : 'Lire'} aria-busy={e.phase === 'chargement'} disabled={!dispo} onClick={() => lecteur.basculer()}><Icone nom={actif ? 'pause' : 'lire'} taille={30} /></button>
        <button type="button" aria-label="Verset suivant" disabled={!lecteur.peut(1)} onClick={() => pas(1)}><Icone nom="suivant" taille={21} /></button>
        <button type="button" aria-label="Choisir les versets à écouter" title="Choisir les versets" aria-expanded={choix} onClick={() => setChoix(!choix)}><Icone nom="liste" taille={21} /></button>
      </div>
      <label className="repetitions-memo"><Icone nom="repeter" taille={24} /><span>Répétitions</span><select value={plan.fois} onChange={(x) => planifier({ fois: Number(x.target.value) })}>{REPETITIONS.map((x) => <option key={x} value={x}>{x ? `${x} fois` : 'En boucle'}</option>)}</select></label>
      <div className="barre-memo"><span>{minutes(e.temps)}</span>
        <input type="range" aria-label="Position de lecture" min={0} max={e.duree ?? 1} step={0.1} value={e.temps} disabled={!dispo || e.duree === null} aria-valuetext={`${minutes(e.temps)}${e.duree === null ? '' : ` sur ${minutes(e.duree)}`}`} style={{ '--part': `${e.duree ? Math.min(100, (e.temps / e.duree) * 100) : 0}%` } as React.CSSProperties} onChange={(x) => lecteur.deplacer(Number(x.target.value))} />
        <span>{e.duree === null ? '–:––' : minutes(e.duree)}</span></div>
      <div className={`son-memo${son ? ' ouvert' : ''}`}><button type="button" aria-label="Régler le volume" aria-expanded={son} onClick={() => setSon(!son)}><Icone nom="volume" taille={22} /></button><Icone nom="volume" taille={22} />{volume}</div>
      <p className="ou-memo">{ou}</p>
      {choix && <div className="choix-memo">
        <div className="plage-memo"><Verset nom="Du verset" valeur={plan.de} total={s.versets} changer={(v) => planifier({ de: v, a: Math.max(v, plan.a) })} /><Verset nom="Au verset" valeur={plan.a} total={s.versets} changer={(v) => planifier({ a: v, de: Math.min(v, plan.de) })} /></div>
        <div className="mode-memo" role="group" aria-label="Répéter">{([['verset', 'Chaque verset'], ['plage', 'Toute la plage']] as const).map(([k, nom]) => <button type="button" key={k} aria-pressed={plan.mode === k} onClick={() => planifier({ mode: k })}>{nom}</button>)}</div>
        {!entiere && <><label className="suite-memo"><input type="checkbox" checked={plan.continuer} onChange={(x) => planifier({ continuer: x.target.checked })} />Continuer ensuite jusqu'à la fin</label><button type="button" onClick={() => planifier({ de: 1, a: s.versets })}>Toute la sourate</button></>}
      </div>}
      {mot && <p className="mot-memo" role="status">{mot}{e.minutage === 'injoignable' && !e.message && <button type="button" onClick={() => void lecteur.chargerMinutage()}>Réessayer</button>}</p>}
    </section>
  );
  function pas(d: 1 | -1) {
    const v = position.verset + d;
    // Un verset écouté seul laisse la place à son voisin, avec la même répétition.
    if (seul && !position.apres) planifier({ de: v, a: v });
    lecteur.aller(v);
  }
}

const chiffres = new Intl.NumberFormat('ar-EG', { useGrouping: false });
/** Amène un verset à l'écran, au-dessus de la réglette. */
const montrer = (v: number, bloc: ScrollLogicalPosition = 'center') => document.querySelector(`[data-verset="${v}"]`)?.scrollIntoView({ block: bloc, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

/**
 * Les versets à la suite, comme dans un Mushaf. Le texte de Tanzil est affiché tel quel : seule la mise en page appartient à Siloto.
 * Les lignes suivent la largeur de l'écran et ne reproduisent pas celles d'une édition imprimée.
 */
function Mushaf({ numero, recite, suivre, choisi, choisir, de, a, etats, modifies }: {
  numero: number; recite: number | null; suivre: boolean; choisi: number | null; choisir: (v: number | null) => void; de: number; a: number; etats: (EtatVerset | null)[]; modifies: Map<number, EtatVerset | null>;
}) {
  const s = sourate(numero), [texte, setTexte] = useState<VersetTexte[] | null>(null), [manque, setManque] = useState(false), [essai, setEssai] = useState(0);
  useEffect(() => {
    let ici = true;
    chargerTexte().then((t) => { if (ici) { setTexte(t.slice(rang(numero, 1) - 1, rang(numero, s.versets))); setManque(false); } }, () => { if (ici) setManque(true); });
    return () => { ici = false; };
  }, [numero, s.versets, essai]);
  useEffect(() => {
    if (!manque) return;
    const f = () => setEssai((x) => x + 1);
    addEventListener('online', f);
    return () => removeEventListener('online', f);
  }, [manque]);
  // Le verset récité reste visible, sans jamais disputer le défilement à la personne.
  const dernierGeste = useRef(0);
  useEffect(() => {
    const f = () => { dernierGeste.current = Date.now(); };
    for (const x of ['wheel', 'touchmove', 'keydown'] as const) addEventListener(x, f, { passive: true });
    return () => { for (const x of ['wheel', 'touchmove', 'keydown'] as const) removeEventListener(x, f); };
  }, []);
  useEffect(() => {
    if (!recite || !suivre || Date.now() - dernierGeste.current < 6000) return;
    const r = document.querySelector(`[data-verset="${recite}"]`)?.getBoundingClientRect();
    if (r && (r.top < 20 || r.bottom > innerHeight - 150)) montrer(recite, r.height > innerHeight * 0.6 ? 'start' : 'center');
  }, [recite, suivre]);
  const partielle = de > 1 || a < s.versets;
  return (
    <section className="mushaf-memo" aria-label="Versets" aria-busy={!texte && !manque}>
      <p className="cartouche" lang="ar" dir="rtl"><Aile /><span className="arabe">سورة {s.arabe}</span><Aile /></p>
      {manque && <p role="alert">Le texte des versets n'a pas pu être chargé. Il s'affichera dès que vous aurez du réseau.<button type="button" className="bouton" onClick={() => setEssai((x) => x + 1)}>Réessayer</button></p>}
      {texte?.[0]?.basmala && <p className="basmala-memo" lang="ar" dir="rtl">{texte[0].basmala}</p>}
      {texte && <p className="texte-memo" lang="ar" dir="rtl">{texte.map(({ texte: t }, i) => {
        // Le médaillon reste sur la ligne du dernier mot, et un signe de pause sur celle du mot qu'il suit. Aucun signe ne change.
        const v = i + 1, etat = etats[i] ?? null, l = morceaux(t), dernier = l.pop();
        return (
          <span key={v} data-verset={v} className={['verset-memo', etat ?? '', recite === v ? 'recite' : '', choisi === v ? 'choisi' : '', partielle && v >= de && v <= a ? 'dans' : ''].filter(Boolean).join(' ')} aria-current={recite === v ? 'true' : undefined} onClick={() => { if (getSelection()?.isCollapsed !== false) choisir(choisi === v ? null : v); }}>
            <span className="mots">{l.map((x, j) => <Fragment key={j}>{x.includes(' ') ? <span className="uni">{x}</span> : x}{' '}</Fragment>)}<span className="uni">{dernier}<button type="button" className={`medaillon${modifies.has(v) ? ' modifie' : ''}`} lang="fr" dir="ltr" aria-pressed={choisi === v} aria-label={`Verset ${v} : ${etat ? ETATS[etat][0].toLowerCase() : 'non renseigné'}${modifies.has(v) ? ', à confirmer' : ''}`}><svg aria-hidden="true" viewBox="0 0 44 44"><path d="M22 2.500l5 3.600 6.100-.8 2.400 5.700 5.700 2.400-.8 6.100L44 22l-3.600 2.500.8 6.100-5.700 2.400-2.400 5.700-6.100-.8-5 3.600-5-3.600-6.100.8-2.400-5.700-5.700-2.400.8-6.100L0 22l3.600-2.500-.8-6.100 5.700-2.400 2.400-5.700 6.100.8z" /><circle cx="22" cy="22" r="14.500" /></svg><span aria-hidden="true">{chiffres.format(v)}</span></button></span></span>{' '}
          </span>
        );
      })}</p>}
    </section>
  );
}

function Progres({ numero, progression: p, versets, choisir, children }: { numero: number; progression: Progression; versets: VersetMemo[]; choisir: (v: number) => void; children: React.ReactNode }) {
  const large = useSyncExternalStore(surLargeur, () => LARGE.matches), [deplie, setDeplie] = useState(false), ouvert = large || deplie;
  const total = sourate(numero).versets, compte = `${p.memorises} sur ${n(total, 'verset')} (${Math.floor((p.memorises / total) * 100)} %)`;
  const barre = <progress max={total} value={p.memorises} aria-label="Versets maîtrisés" />;
  return (
    <aside className="progres-memo" aria-label="Progression">
      {large ? <div className="avancee-memo"><h2><Icone nom="barres" taille={30} />Progression</h2><p>{compte}</p>{barre}</div>
        : <button type="button" className="avancee-memo" aria-expanded={deplie} aria-label={`Progression : ${compte}`} onClick={() => setDeplie(!deplie)}><Icone nom="barres" taille={26} /><span>{compte}</span><Icone nom={deplie ? 'haut' : 'bas'} taille={22} />{barre}</button>}
      {ouvert && <>{CLES.map((k) => {
        const l = versets.filter((v) => v.etat === k).map((v) => v.verset).sort((x, y) => x - y);
        return (
          <details key={k} className={k}><summary><Icone nom={ETATS[k][2]} taille={28} /><span>{ETATS[k][1]}<strong>{l.length}</strong></span><Icone nom="apres" taille={20} /></summary>
            {l.length ? <div className="numeros-memo">{l.map((v) => <button type="button" key={v} aria-label={`Aller au verset ${v}`} onClick={() => choisir(v)}>{v}</button>)}</div> : <p>Aucun verset.</p>}</details>
        );
      })}<p>Touchez un verset du texte pour changer son état.</p>{children}</>}
    </aside>
  );
}

function Sources({ recitateur: r }: { recitateur: Recitateur }) {
  return (
    <details className="sources-memo"><summary>Sources et confidentialité</summary>
      <p><strong>Récitation :</strong> {r.nom}, {r.riwaya}, {r.style}. Écoutée en direct depuis {lien(r.lien, r.source)}, qui publie aussi les minutages. Siloto n'en garde aucune copie.</p>
      <p><strong>Texte arabe :</strong> {TANZIL.nom}, {TANZIL.organisme}, importé le {TANZIL.importation}. {TANZIL.licence} {lien(TANZIL.lien, 'tanzil.net')}. Le texte est affiché sans aucune modification. La mise en page s'adapte à l'écran et ne reproduit pas les lignes du Mushaf imprimé.</p>
      <p><strong>Pages du Mushaf :</strong> l'onglet Lecture affiche le {MUSHAF.edition}.</p>
      <p><strong>Confidentialité :</strong> ouvrir une sourate demande ses minutages à {r.source}, et l'écouter y demande l'enregistrement. Ce site voit alors votre adresse IP, la sourate et le récitateur. Votre progression, vos sélections et votre prénom ne sont jamais envoyés.</p>
    </details>
  );
}
