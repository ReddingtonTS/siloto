import { useEffect, useRef, useState } from 'react';
import { dateDe, jourDe } from '../../../partage/salat.ts';
import { doublonDe, estVelo, veloCertain, velosPour } from '../../../partage/sport.ts';
import type { Activite, Discipline, Velo } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, nombre, texte, useEnvoi, type F } from '../../composants.tsx';
import { Vide } from '../../decor.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { duree, enSaisie, ICONES_SPORT, km, nomActivite, NOMS_SPORT, quand, type Donnees, type Ouvrir } from './commun.tsx';
import { rendreFichier } from './fichiers.ts';

/** Ce que propose l'ajout. La marche se note comme « Autre activité » ; une ancienne marche garde la sienne. */
export const PROPOSEES: Discipline[] = ['vtt', 'veloRoute', 'renforcement', 'football', 'autre'];
export const NOMS_CHOIX: Record<Discipline, string> = { ...NOMS_SPORT, vtt: 'Vélo VTT', renforcement: 'Renforcement musculaire' };

/** Le menu d'une activité. Il se ferme au premier appui ailleurs, ou avec Échap. */
function Actions({ nom, modifier, supprimer }: { nom: string; modifier: () => void; supprimer: () => void }) {
  const [ouvert, setOuvert] = useState(false), boite = useRef<HTMLSpanElement>(null), bouton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const ailleurs = (e: PointerEvent) => { if (!boite.current?.contains(e.target as Node)) setOuvert(false); };
    const echap = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOuvert(false); bouton.current?.focus(); } };
    document.addEventListener('pointerdown', ailleurs);
    document.addEventListener('keydown', echap);
    boite.current?.querySelector<HTMLButtonElement>('.menu-s button')?.focus({ preventScroll: true });
    boite.current?.querySelector('.menu-s')?.scrollIntoView({ block: 'nearest' });
    return () => { document.removeEventListener('pointerdown', ailleurs); document.removeEventListener('keydown', echap); };
  }, [ouvert]);
  const faire = (f: () => void) => () => { setOuvert(false); f(); };
  return (
    <span className="actions-ligne" ref={boite}>
      <button ref={bouton} type="button" className="points-s" aria-label={`Actions pour ${nom}`} aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}><Icone nom="options" taille={22} /></button>
      {ouvert && <span className="menu-s" role="group" aria-label={`Que faire de ${nom}`}><button type="button" onClick={faire(modifier)}><Icone nom="modifier" taille={20} />Modifier</button><button type="button" onClick={faire(supprimer)}><Icone nom="corbeille" taille={20} />Supprimer</button></span>}
    </span>
  );
}

const nomLigne = (c: Activite) => c.titre || (c.sport === 'vtt' ? 'Sortie VTT' : c.sport === 'veloRoute' ? 'Sortie route' : NOMS_SPORT[c.sport]);
/** `supprimer` ajoute le menu de l'activité au bout de la ligne. */
export function LigneActivite({ a, ouvrir, supprimer }: { a: F<Activite>; ouvrir: Ouvrir; supprimer?: ((a: F<Activite>) => void) | undefined }) {
  const c = a.champs, nom = nomLigne(c), modifier = () => ouvrir({ quoi: 'activite', fiche: a });
  return (
    <li className="activite-s"><button type="button" className="ligne-s" onClick={modifier}>
      <span className="pastille-s"><Icone nom={estVelo(c.sport) ? 'sport' : ICONES_SPORT[c.sport]} taille={24} /></span>
      <span className="corps-s"><strong>{nom}</strong><small>{quand(c.jour)}{c.titre && c.sport !== 'autre' ? `, ${NOMS_SPORT[c.sport]}` : ''}</small></span>
      <span className="mesure-s">{c.distanceM != null && <strong>{km(c.distanceM)}</strong>}{c.dureeS != null && (c.distanceM != null ? <small>{duree(c.dureeS)}</small> : <strong>{duree(c.dureeS)}</strong>)}{c.distanceM == null && c.dureeS == null && <small>Non renseigné</small>}</span>
      {!supprimer && <Icone nom="apres" taille={20} />}
    </button>{supprimer && <Actions nom={nom} modifier={modifier} supprimer={() => supprimer(a)} />}</li>
  );
}

const FAMILLES = [['', 'Toutes'], ['velo', 'Vélo'], ['renforcement', 'Renforcement'], ['football', 'Football'], ['autre', 'Autre']] as const;
const familleDe = (s: Discipline) => (estVelo(s) ? 'velo' : s === 'renforcement' || s === 'football' ? s : 'autre');
const nomMois = (m: string) => dateDe(`${m}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).replace(/^./, (x) => x.toUpperCase());

/** Toutes les activités, saisies ou importées. Les filtres ne changent que l'affichage. */
export function Historique({ d, ouvrir, supprimer }: { d: Donnees; ouvrir: Ouvrir; supprimer: (a: F<Activite>) => void }) {
  const [combien, setCombien] = useState(40), [famille, setFamille] = useState(''), [periode, setPeriode] = useState('');
  const connus = [...new Set(d.activites.map((a) => a.champs.jour.slice(0, 7)))].sort().reverse(), annees = [...new Set(connus.map((m) => m.slice(0, 4)))];
  const l = d.activites.filter((a) => (!famille || familleDe(a.champs.sport) === famille) && a.champs.jour.startsWith(periode)), mois = new Map<string, F<Activite>[]>();
  for (const a of l.slice(0, combien)) { const m = a.champs.jour.slice(0, 7); mois.set(m, [...(mois.get(m) ?? []), a]); }
  // La période choisie reste proposée même si sa dernière activité vient d'être supprimée.
  const options = periode.length === 7 && !connus.includes(periode) ? [periode, ...connus] : connus, ans = periode.length === 4 && !annees.includes(periode) ? [periode, ...annees] : annees;
  return (
    <>
      <div className="filtres-s">
        <div className="filtres" role="group" aria-label="Type d’activité">{FAMILLES.map(([k, n]) => <button key={k} type="button" className="bouton" aria-pressed={famille === k} onClick={() => { setFamille(k); setCombien(40); }}>{n}</button>)}</div>
        <select aria-label="Période" value={periode} onChange={(e) => { setPeriode(e.target.value); setCombien(40); }}>
          <option value="">Toutes les périodes</option>
          <optgroup label="Par année">{ans.map((a) => <option key={a} value={a}>Année {a}</option>)}</optgroup>
          <optgroup label="Par mois">{options.map((m) => <option key={m} value={m}>{nomMois(m)}</option>)}</optgroup>
        </select>
      </div>
      <section className="section" aria-label="Liste des activités">
        {d.pret && !l.length && <Vide>{d.activites.length ? 'Aucune activité ne correspond à ces filtres.' : 'Vos activités apparaîtront ici.'}</Vide>}
        {[...mois].map(([m, x]) => <section key={m} className="panneau"><h2>{nomMois(m)}</h2><ul>{x.map((a) => <LigneActivite key={a.id} a={a} ouvrir={ouvrir} supprimer={supprimer} />)}</ul></section>)}
        {l.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 60)}>Voir plus</button>}
      </section>
    </>
  );
}

/** Rien n'est supprimé sans cette confirmation. */
export function EffacerActivite({ a, d, fermer, confirmer }: { a: F<Activite>; d: Donnees; fermer: () => void; confirmer: () => void }) {
  const c = a.champs, velo = estVelo(c.sport) && c.distanceM != null ? d.velos.find((v) => v.id === c.veloId) : undefined;
  return (
    <Boite titre="Supprimer cette activité ?" fermer={fermer}>
      <div className="section">
        <p><strong>{nomLigne(c)}</strong>, {quand(c.jour)}{c.distanceM != null ? `, ${km(c.distanceM)}` : ''}{c.dureeS != null ? `, ${duree(c.dureeS)}` : ''}</p>
        {velo && <p>Le kilométrage de {velo.champs.nom} et ses échéances seront recalculés sans cette sortie.</p>}
        <p className="discret">Elle restera 30 jours dans la corbeille, dans Recherche, d’où vous pourrez la remettre.</p>
        <div className="actions"><button type="button" className="bouton principal" onClick={confirmer}><Icone nom="corbeille" />Supprimer l’activité</button><button type="button" className="bouton" onClick={fermer}>La garder</button></div>
      </div>
    </Boite>
  );
}

export const AUCUN = 'aucun';
/** Le choix de départ : le vélo certain, « aucun » s'il n'y en a pas à proposer, sinon rien, et la personne choisit. */
export const veloDepart = (velos: F<Velo>[], sport: Discipline | '') => veloCertain(velos, sport) ?? (estVelo(sport) && !velosPour(velos, sport).length ? AUCUN : '');
/** Le vélo d'une sortie. Il n'est jamais choisi à la place de la personne s'il y a un doute. */
export function ChoixVelo({ sport, velos, valeur, changer, nom = 'Vélo' }: { sport: 'vtt' | 'veloRoute'; velos: F<Velo>[]; valeur: string; changer: (v: string) => void; nom?: string }) {
  const l = velosPour(velos, sport);
  return (
    <label>{nom}<select name="velo" required value={valeur} onChange={(e) => changer(e.target.value)}>
      <option value="" disabled>Choisir le vélo</option>
      {l.map((v) => <option key={v.id} value={v.id}>{v.champs.nom}{v.champs.genre ? '' : ' (type non renseigné)'}</option>)}
      <option value={AUCUN}>Aucun de mes vélos</option>
    </select></label>
  );
}

export function SaisieActivite({ fiche, d, fermer, importer, supprimer }: { fiche?: F<Activite> | undefined; d: Donnees; fermer: () => void; importer: () => void; supprimer: (a: F<Activite>) => void }) {
  const a = fiche?.champs, aujourdhui = jourDe(new Date());
  const [sport, setSport] = useState<Discipline | ''>(a?.sport ?? ''), [confirme, setConfirme] = useState(''), [absent, setAbsent] = useState(false);
  // Un vélo supprimé reste lié à ses anciennes sorties : il est montré comme « aucun », et n'est retiré que si la personne enregistre un autre choix.
  const connu = a?.veloId && d.velos.some((v) => v.id === a.veloId);
  const [velo, setVelo] = useState(connu ? a.veloId! : fiche ? AUCUN : '');
  const choisir = (s: Discipline) => { setSport(s); setConfirme(''); if (!estVelo(s) || !velosPour(d.velos, s).some((v) => v.id === velo)) setVelo(veloDepart(d.velos, s)); };
  const roule = estVelo(sport), montre = { distance: roule || sport === 'autre' || sport === 'marche' || a?.distanceM != null, denivele: roule || a?.deniveleM != null, heure: roule || a?.heure != null };
  const titre = sport === 'autre' ? 'Nom de l’activité' : sport === 'renforcement' ? 'Type de séance' : a?.titre ? 'Titre' : null;
  const distance = a?.distanceM, temps = a?.dureeS;

  const { envoi, erreur } = useEnvoi(async (f) => {
    if (!sport) throw new ErreurSaisie('Choisissez le type d’activité.');
    const dist = montre.distance ? nombre(f, 'distance') : null, h = nombre(f, 'heures'), m = nombre(f, 'minutes'), den = montre.denivele ? nombre(f, 'denivele') : null, jour = String(f.get('jour'));
    if (dist === 0) throw new ErreurSaisie('Laissez la distance vide si elle n’est pas connue.');
    const minutesAvant = temps == null ? null : Math.floor(temps / 60), minutesIci = h === null && m === null ? null : (h ?? 0) * 60 + (m ?? 0);
    if (minutesIci === 0 && minutesAvant !== 0) throw new ErreurSaisie('Laissez la durée vide si elle n’est pas connue.');
    // Une valeur affichée arrondie et laissée telle quelle garde sa précision d'origine.
    const distanceM = dist === null ? null : distance != null && dist === Math.round(distance / 10) / 100 ? distance : Math.round(dist * 1000);
    const dureeS = minutesIci === minutesAvant ? (temps ?? null) : minutesIci === null ? null : Math.round(minutesIci * 60);
    const nom = titre ? texte(f, 'titre') : null;
    if (sport === 'autre' && !nom) throw new ErreurSaisie('Indiquez le nom de l’activité.');
    const veloId = !roule ? null : velo && velo !== AUCUN ? velo : fiche && velo === AUCUN && a!.veloId && !connu ? a!.veloId : null;
    if (!fiche && !confirme) {
      const x = doublonDe({ sport, jour, debutLe: null, distanceM, dureeS }, d.activites);
      if (x) { const c = x.activite.champs; setConfirme('oui'); throw new ErreurSaisie(`Une activité semblable est déjà notée : ${nomActivite(c)}, ${quand(c.jour)}${c.distanceM != null ? `, ${km(c.distanceM)}` : ''}${c.dureeS != null ? `, ${duree(c.dureeS)}` : ''}. Enregistrez de nouveau si c’est bien une autre séance.`); }
    }
    // Une marche garde sa discipline : le planning la reconnaît.
    const discipline: Discipline = sport === 'autre' && nom?.toLowerCase() === 'marche' ? 'marche' : sport;
    await saisir('activite', fiche?.id ?? crypto.randomUUID(), 'modifier', {
      sport: discipline, jour, titre: discipline === 'marche' && sport === 'autre' ? null : nom, note: texte(f, 'note'), distanceM, dureeS, deniveleM: den === null ? null : Math.round(den), veloId,
      ...(montre.heure ? { heure: texte(f, 'heure') } : {}), ...(fiche ? {} : { creeLe: new Date().toISOString() }),
    });
  }, fermer);
  const rendre = () => void rendreFichier(fiche!).then((ok) => setAbsent(!ok), () => {});
  return (
    <Boite titre={fiche ? 'Activité' : 'Nouvelle séance'} fermer={fermer}>
      <form onSubmit={envoi} onChange={() => setConfirme('')}>
        <label>Type d’activité<select name="sport" required value={sport} onChange={(e) => choisir(e.target.value as Discipline)}><option value="" disabled>Choisir</option>{[...PROPOSEES, ...(a?.sport === 'marche' ? ['marche' as const] : [])].map((s) => <option key={s} value={s}>{NOMS_CHOIX[s]}</option>)}</select></label>
        {sport && <>
          {roule && !fiche && <button type="button" className="bouton" onClick={importer}><Icone nom="importer" />Importer un fichier GPX ou FIT</button>}
          {roule && velosPour(d.velos, sport).length > 0 && <ChoixVelo sport={sport} velos={d.velos} valeur={velo} changer={setVelo} />}
          {titre && <label>{titre}{sport === 'renforcement' && <span className="discret">Facultatif</span>}<input name="titre" maxLength={200} required={sport === 'autre'} defaultValue={a?.titre ?? ''} /></label>}
          <div className={montre.heure ? 'deux' : undefined}>
            <label>Date<input name="jour" type="date" required max={aujourdhui > (a?.jour ?? '') ? aujourdhui : a!.jour} defaultValue={a?.jour ?? aujourdhui} /></label>
            {montre.heure && <label>Heure, facultative<input name="heure" type="time" defaultValue={a?.heure ?? ''} /></label>}
          </div>
          {montre.distance && <label>Distance (km){sport === 'autre' && <span className="discret">Facultatif</span>}<input name="distance" inputMode="decimal" autoComplete="off" defaultValue={distance == null ? '' : enSaisie(Math.round(distance / 10) / 100)} /></label>}
          <fieldset className="deux"><legend>Durée</legend>
            <label>Heures<input name="heures" inputMode="numeric" autoComplete="off" defaultValue={temps == null ? '' : Math.floor(temps / 3600)} /></label>
            <label>Minutes<input name="minutes" inputMode="numeric" autoComplete="off" defaultValue={temps == null ? '' : Math.floor((temps % 3600) / 60)} /></label>
          </fieldset>
          {montre.denivele && <label>Dénivelé (m), facultatif<input name="denivele" inputMode="numeric" autoComplete="off" defaultValue={a?.deniveleM ?? ''} /></label>}
          <label>Commentaire, facultatif<textarea name="note" rows={2} maxLength={20000} defaultValue={a?.note ?? ''} /></label>
          {a?.fichierNom && <p className="discret">Importé depuis {a.fichierNom}. {a.fichierOctets != null && <button type="button" className="petit" onClick={rendre}>Récupérer ce fichier</button>}{absent && <span role="status">Le fichier n’est pas encore sur cet appareil.</span>}</p>}
          {erreur}
          <div className="actions"><button className="bouton principal">{confirme ? 'Enregistrer quand même' : 'Enregistrer'}</button>{fiche && <button type="button" className="bouton" onClick={() => supprimer(fiche)}><Icone nom="corbeille" />Supprimer</button>}</div>
        </>}
      </form>
    </Boite>
  );
}
