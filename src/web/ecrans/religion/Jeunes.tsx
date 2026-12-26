import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { fichierIcs } from '../../../partage/agenda.ts';
import { pluriel } from '../../../partage/bilans.ts';
import { decalerMois } from '../../../partage/finances.ts';
import { aVenir, direHeure, evenementsPonctuels, evenementsRappels, HEURE_RAPPEL, heureDe, idPonctuel, ID_REGLAGE_JEUNE, parMois, RAPPELS, suggestion, totalAnnee, type CleRappel, type Ponctuel } from '../../../partage/jeunes.ts';
import { dateDe, dateHegirienne, decaler, idJour, jourDe, lundi } from '../../../partage/salat.ts';
import type { Jeune, ReglageJeune } from '../../../partage/types-fiches.ts';
import { Annulable, Boite, useMaintenant, visibles } from '../../composants.tsx';
import { changer, useFiches } from '../../etat.ts';
import { jourLong } from '../../formulaire.tsx';
import { Icone } from '../../icones.tsx';
import { useEtroit } from '../../panneaux.tsx';
import { autorisation, notifier, usePonctuels, useReglageJeune, type Autorisation } from '../../rappels-jeune.tsx';
import { remettre } from '../../sans-compte/sauvegarde.ts';

const SEMAINE = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
/** Notes de la première version, gardées telles quelles pour le futur espace Ramadan. */
const ANCIENS: Partial<Record<NonNullable<Jeune['genre']>, string>> = { ramadan: 'Ramadan', rattrapage: 'Rattrapage' };
const majuscule = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const nomMois = (m: string) => majuscule(dateDe(`${m}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
const jours = (n: number) => pluriel(n, 'jour', 'jours');

/** Une fiche par jour. Un jour déjà noté, de quelque façon que ce soit, n'est ni doublé ni remplacé. */
const noter = (jour: string) => changer('jeune', idJour(jour, 3), (a) => (a.genre ? null : { jour, genre: 'volontaire' }));
const retirer = (jour: string) => changer('jeune', idJour(jour, 3), (a) => (a.genre === 'volontaire' ? { genre: null } : null));
/** Programmer ou changer d'heure, et supprimer, n'écrivent que la fiche de ce jour : ni les rappels habituels, ni le carnet. */
const programmer = (jour: string, heure: string | null) => changer('rappelJeune', idPonctuel(jour), () => ({ jour, heure }));
const regler = (r: Partial<ReglageJeune>) => void changer('reglageJeune', ID_REGLAGE_JEUNE, () => r);

type Annoncer = (texte: string, annuler: () => void) => void;
const deuxColonnes = matchMedia('(min-width: 760px)');
const surLargeur = (f: () => void) => (deuxColonnes.addEventListener('change', f), () => deuxColonnes.removeEventListener('change', f));

/** Panneau toujours ouvert dans la colonne latérale, repliable sur téléphone. */
function Panneau({ nom, icone, note, children }: { nom: string; icone: 'cloche' | 'historique'; note?: string | undefined; children: ReactNode }) {
  const large = useSyncExternalStore(surLargeur, () => deuxColonnes.matches), etroit = useEtroit();
  // Sur téléphone, la fenêtre porte déjà le titre.
  if (etroit) return <section className="section panneau-jeunes" aria-label={nom}>{children}</section>;
  const titre = <h2><Icone nom={icone} taille={28} />{nom}</h2>;
  return large
    ? <section className="carte panneau-jeunes" aria-label={nom}>{titre}{children}</section>
    : <details className="carte panneau-jeunes"><summary>{titre}{note && <span className="pastille">{note}</span>}</summary><div className="section">{children}</div></details>;
}

export function Jeunes() {
  const maintenant = useMaintenant(), aujourdhui = jourDe(maintenant), ceMois = aujourdhui.slice(0, 7), cetteAnnee = aujourdhui.slice(0, 4);
  const fiches = visibles<Jeune>(useFiches('jeune')).map((f) => f.champs), genres = new Map(fiches.map((f) => [f.jour, f.genre])), mois = parMois(fiches);
  const [vu, setVu] = useState(ceMois), [choisi, setChoisi] = useState(aujourdhui), [saisie, setSaisie] = useState(false);
  const [fait, setFait] = useState<{ cle: number; texte: string; annuler: () => void }>();
  const calendrier = useRef<HTMLElement>(null), etroit = useEtroit(), [volet, setVolet] = useState<'rappels' | 'historique' | null>(null), reglage = useReglageJeune(), ponctuels = aVenir(usePonctuels() ?? [], aujourdhui).length;
  const annoncer: Annoncer = (texte, annuler) => setFait({ cle: Date.now(), texte, annuler });
  const enregistrer = async (jour: string) => {
    await noter(jour);
    setVu(jour.slice(0, 7)); setChoisi(jour); setSaisie(false);
    annoncer('Jeûne enregistré', () => void retirer(jour));
  };
  const enlever = (jour: string) => { void retirer(jour); annoncer('Jeûne retiré', () => void noter(jour)); };

  const debut = lundi(`${vu}-01`), cases = Array.from({ length: decaler(debut, 35).startsWith(vu) ? 42 : 35 }, (_, i) => decaler(debut, i));
  const visible = choisi.startsWith(vu), genre = genres.get(choisi), ancien = genre && ANCIENS[genre], n = mois.get(vu), anciens = cases.some((j) => j.startsWith(vu) && ANCIENS[genres.get(j) ?? 'volontaire']);
  const duMois = mois.get(ceMois), total = totalAnnee(mois, cetteAnnee);
  const rappels = <Rappels maintenant={maintenant} genres={genres} enregistrer={enregistrer} annoncer={annoncer} />;
  const historique = <Historique mois={mois} annee={cetteAnnee} ouvrir={(m) => { setVu(m); setVolet(null); if (!etroit) calendrier.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} />;
  const message = fait && <Annulable key={fait.cle} texte={fait.texte} annuler={fait.annuler} fin={() => setFait(undefined)} />;
  const prevus = ponctuels > 0 || (!reglage?.pause && RAPPELS.some((r) => reglage?.[r.cle]));

  return (
    <>
      <div className="corps-jeunes">
        <div className="colonne-jeunes">
          {etroit ? <div className="haut-jeunes">
            <dl className="carte stats-jeunes">
              <div><dt>ce mois-ci</dt><dd>{duMois ? jours(duMois) : 'Rien de noté'}</dd></div>
              <div><dt>en {cetteAnnee}</dt><dd>{total ? jours(total) : 'Rien de noté'}</dd></div>
            </dl>
            <button type="button" className="carte" aria-label={`Rappels de jeûne${prevus ? ', actifs' : ''}`} onClick={() => setVolet('rappels')}><Icone nom="cloche" taille={20} />Rappels{prevus && <i />}</button>
            <button type="button" className="carte" aria-label="Mon historique" onClick={() => setVolet('historique')}><Icone nom="historique" taille={20} />Historique</button>
          </div> : <dl className="stats-jeunes">
            <div className="carte"><span className="medaillon"><Icone nom="salat" taille={34} /></span><div><dt>Jeûnes volontaires</dt><dd className={duMois ? 'chiffre' : 'rien'}>{duMois ? jours(duMois) : 'Rien de noté'}</dd><dd>Ce mois-ci</dd></div></div>
            <div className="carte"><span className="medaillon"><Icone nom="barres" taille={30} /></span><div><dt>Total annuel</dt><dd className={total ? 'chiffre' : 'rien'}>{total ? jours(total) : 'Rien de noté'}</dd><dd>En {cetteAnnee}</dd></div></div>
          </dl>}
          <section className="carte calendrier-jeunes" aria-label="Calendrier des jeûnes" ref={calendrier}>
            <div className="mois-jeunes">
              <button type="button" className="rond" aria-label="Mois précédent" onClick={() => setVu(decalerMois(vu, -1))}><Icone nom="avant" /></button>
              <h2 aria-live="polite"><Icone nom="calendrier" taille={26} />{nomMois(vu)}</h2>
              <button type="button" className="rond" aria-label="Mois suivant" disabled={vu >= ceMois} onClick={() => setVu(decalerMois(vu, 1))}><Icone nom="apres" /></button>
            </div>
            <div className="semaine-jeunes" aria-hidden="true">{SEMAINE.map((j) => <span key={j}>{j}</span>)}</div>
            <div className="jours-jeunes">{cases.map((j) => {
              const g = genres.get(j), a = g && ANCIENS[g];
              return j.startsWith(vu)
                ? <button type="button" key={j} className={g === 'volontaire' ? 'jeune' : a ? 'ancien' : undefined} disabled={j > aujourdhui} aria-pressed={j === choisi} aria-current={j === aujourdhui ? 'date' : undefined} aria-label={`${jourLong(j)}${g === 'volontaire' ? ', jeûne volontaire' : a ? `, ${a}` : ''}`} onClick={() => setChoisi(j)}>{Number(j.slice(8))}{g === 'volontaire' && <Icone nom="salat" taille={16} />}</button>
                : <span key={j} />;
            })}</div>
            <p className="legende-jeunes"><span><i className="jeune" />Jeûne volontaire{n ? ` (${n})` : ''}</span><span><i />Aucun jeûne enregistré</span>{anciens && <span><i className="ancien" />Ancienne note</span>}</p>
            {visible && (
              <div className="jour-jeune" role="status">
                <p><strong>{majuscule(dateDe(choisi).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</strong><span>{genre === 'volontaire' ? 'Jeûne volontaire enregistré' : ancien ? `« ${ancien} », ancienne note conservée pour le futur espace Ramadan` : 'Aucun jeûne enregistré'}</span>{!etroit && <small>{dateHegirienne(choisi)}, date calculée</small>}</p>
                {genre === 'volontaire' && <button type="button" className="petit" onClick={() => enlever(choisi)}>Retirer</button>}
              </div>
            )}
            <button type="button" className="enregistrer-jeune" onClick={() => setSaisie(true)}><Icone nom="ajout" taille={26} />Enregistrer un jeûne</button>
          </section>
        </div>
        {!etroit && <div className="colonne-jeunes">{rappels}{historique}</div>}
      </div>
      {saisie && <Saisie depart={visible && !genre ? choisi : aujourdhui} aujourdhui={aujourdhui} genres={genres} valider={enregistrer} fermer={() => setSaisie(false)} />}
      {volet && <Boite titre={volet === 'rappels' ? 'Rappels de jeûne' : 'Mon historique'} fermer={() => setVolet(null)}>{volet === 'rappels' ? rappels : historique}{message}</Boite>}
      {!volet && message}
    </>
  );
}

function Saisie({ depart, aujourdhui, genres, valider, fermer }: { depart: string; aujourdhui: string; genres: Map<string, Jeune['genre']>; valider: (j: string) => Promise<void>; fermer: () => void }) {
  const [jour, setJour] = useState(depart), [envoi, setEnvoi] = useState(false), [echec, setEchec] = useState(false);
  const g = genres.get(jour), valable = /^\d{4}-\d{2}-\d{2}$/.test(jour) && jour <= aujourdhui, hier = decaler(aujourdhui, -1);
  return (
    <Boite titre="Enregistrer un jeûne" fermer={fermer}>
      <form onSubmit={(e) => { e.preventDefault(); if (!valable || g || envoi) return; setEnvoi(true); setEchec(false); void valider(jour).catch(() => { setEnvoi(false); setEchec(true); }); }}>
        <div className="choix" role="group" aria-label="Jour proche">{[[aujourdhui, "Aujourd'hui"], [hier, 'Hier']].map(([j, nom]) => <button type="button" key={j} aria-pressed={jour === j} onClick={() => setJour(j!)}>{nom}</button>)}</div>
        <label>Date du jeûne<input type="date" required max={aujourdhui} value={jour} onChange={(e) => setJour(e.target.value)} /></label>
        <p className="discret" role="status">{g === 'volontaire' ? 'Ce jour est déjà enregistré.' : g ? `Ce jour porte déjà une ancienne note « ${ANCIENS[g]} ». Elle est conservée.` : valable ? `Jeûne volontaire, ${jourLong(jour)}` : "Choisissez une date passée, ou aujourd'hui."}</p>
        {echec && <p role="alert" className="alerte">L'enregistrement n'a pas abouti. Rien n'a été modifié, vous pouvez réessayer.</p>}
        <div className="actions"><button className="bouton principal" disabled={!valable || !!g || envoi}>Enregistrer</button></div>
      </form>
    </Boite>
  );
}

function Rappels({ maintenant, genres, enregistrer, annoncer }: { maintenant: Date; genres: Map<string, Jeune['genre']>; enregistrer: (j: string) => Promise<void>; annoncer: Annoncer }) {
  const reglage = useReglageJeune(), fiches = usePonctuels() ?? [], ponctuels = aVenir(fiches, jourDe(maintenant)), [permis, setPermis] = useState<Autorisation>(autorisation), [ouvert, setOuvert] = useState(false);
  const actifs = RAPPELS.filter((r) => reglage?.[r.cle]).length, pause = !!reglage?.pause, s = suggestion(reglage, maintenant, fiches);
  const demander = () => { if (autorisation() === 'default') void Notification.requestPermission().then(setPermis); };
  const basculer = (cle: CleRappel) => { const actif = !reglage?.[cle]; if (actif) demander(); regler({ [cle]: actif }); };
  return (
    <Panneau nom="Rappels de jeûne" icone="cloche" note={[actifs ? (pause ? 'Suspendus' : pluriel(actifs, 'actif', 'actifs')) : '', ponctuels.length ? pluriel(ponctuels.length, 'ponctuel', 'ponctuels') : ''].filter(Boolean).join(' · ') || 'Désactivés'}>
      {s ? <p className="info-jeunes" role="status"><Icone nom="lune" />{s.texte.replace('🌙 ', '')}</p> : <p>Des suggestions bienveillantes pour ne pas oublier les occasions de jeûner.</p>}
      <h3>Chaque semaine</h3>
      <ul className="rappels-jeunes">{RAPPELS.map((r) => (
        <li key={r.cle} className={pause ? 'en-pause' : undefined}><Icone nom="calendrier" taille={28} /><span id={`rappel-${r.cle}`}><strong>{r.nom} à {direHeure(heureDe(reglage, r.cle))}</strong>Suggestion pour le {r.pour}</span>
          <button type="button" role="switch" className="bascule-jeunes" aria-checked={!!reglage?.[r.cle]} aria-labelledby={`rappel-${r.cle}`} onClick={() => basculer(r.cle)}><i /></button></li>
      ))}</ul>
      {pause && <div className="pause-jeunes"><span>Rappels habituels suspendus</span><button type="button" className="petit" onClick={() => regler({ pause: false })}>Réactiver</button></div>}
      <button type="button" className="configurer-jeunes" onClick={() => setOuvert(true)}><Icone nom="roue" taille={24} /><span>Configurer les rappels</span><Icone nom="apres" /></button>
      <Ponctuels liste={ponctuels} maintenant={maintenant} genres={genres} enregistrer={enregistrer} annoncer={annoncer} demander={demander} />
      <p className="info-jeunes"><Icone nom="info" /><em>Ces rappels sont facultatifs et sans aucune obligation.</em></p>
      {ouvert && <Reglages reglage={reglage} permis={permis} demander={demander} fermer={() => setOuvert(false)} />}
    </Panneau>
  );
}

const DIRE_PERMIS: Record<Autorisation, string> = {
  granted: 'Notifications autorisées sur cet appareil.',
  default: "Notifications pas encore autorisées sur cet appareil. Sans elles, la suggestion s'affiche seulement dans Siloto.",
  denied: "Notifications refusées sur cet appareil. La suggestion s'affiche seulement dans Siloto. Ce choix se change dans les réglages du navigateur ou de l'appareil.",
  absente: "Ce navigateur ne propose pas de notifications. Sur iPhone et iPad, il faut d'abord ajouter Siloto à l'écran d'accueil.",
};

function Reglages({ reglage, permis, demander, fermer }: { reglage: ReglageJeune | undefined; permis: Autorisation; demander: () => void; fermer: () => void }) {
  const [essai, setEssai] = useState(''), actif = RAPPELS.some((r) => reglage?.[r.cle]);
  const agenda = () => void remettre('rappels-jeune.ics', fichierIcs(evenementsRappels(reglage!, new Date()), new Date()), 'text/calendar').catch(() => {});
  return (
    <Boite titre="Configurer les rappels" fermer={fermer}>
      <div className="section reglages-jeunes">
        <div className="deux">{RAPPELS.map((r) => <label key={r.cle}>{r.nom}, pour le {r.pour}<input type="time" required defaultValue={heureDe(reglage, r.cle)} onChange={(e) => { if (e.target.value) regler({ [`${r.cle}Heure`]: e.target.value.slice(0, 5) }); }} /></label>)}</div>
        <p className="discret">Les horaires sont enregistrés au fur et à mesure.</p>
        <label className="case"><input type="checkbox" defaultChecked={!!reglage?.pause} onChange={(e) => regler({ pause: e.target.checked })} />Suspendre les rappels habituels</label>
        <p className="discret">Les rappels ponctuels restent prévus.</p>
        <section className="section"><h3>Sur cet appareil</h3>
          <p>{DIRE_PERMIS[permis]}</p>
          <p className="discret">Siloto peut prévenir seulement s'il est ouvert à l'heure choisie, ou quand il est rouvert plus tard le même soir. Fermé, il ne peut rien envoyer. En arrière-plan, le téléphone peut aussi le mettre en veille.</p>
          <div className="actions">
            {permis === 'default' && <button type="button" className="bouton" onClick={demander}>Autoriser les notifications</button>}
            {permis === 'granted' && <button type="button" className="bouton" onClick={() => void notifier('Voici à quoi ressemblera une suggestion de jeûne.', 'jeune-essai').then((ok) => setEssai(ok ? 'Essai envoyé. Si rien ne paraît, vérifiez les réglages de notification de l’appareil.' : "L'essai n'a pas pu partir sur cet appareil."))}><Icone nom="cloche" />Essayer</button>}
          </div>
          {essai && <p className="discret" role="status">{essai}</p>}
        </section>
        <section className="section"><h3>Même quand Siloto est fermé</h3>
          <p className="discret">L'agenda du téléphone peut s'en charger chaque semaine. Ouvrez le fichier avec votre agenda, puis vérifiez que l'alerte y figure : certains agendas ne la reprennent pas.</p>
          <div className="actions"><button type="button" className="bouton" disabled={!actif} onClick={agenda}><Icone nom="calendrier" />Ajouter à l'agenda</button></div>
          <p className="discret">{actif ? "L'agenda ne suit pas les changements faits ici : pour changer d'heure ou arrêter, modifiez aussi l'événement dans l'agenda." : "Activez d'abord au moins un rappel."}</p>
        </section>
      </div>
    </Boite>
  );
}

const nomJour = (j: string) => majuscule(dateDe(j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })).replace(/ 1 /, ' 1er ');

/** Rappels pour des jours choisis un à un. */
function Ponctuels({ liste, maintenant, genres, enregistrer, annoncer, demander }: { liste: Ponctuel[]; maintenant: Date; genres: Map<string, Jeune['genre']>; enregistrer: (j: string) => Promise<void>; annoncer: Annoncer; demander: () => void }) {
  const [ajout, setAjout] = useState(false), [edite, setEdite] = useState<Ponctuel>(), aujourdhui = jourDe(maintenant), agenda = evenementsPonctuels(liste, maintenant);
  const supprimer = (x: Ponctuel) => { void programmer(x.jour, null); setEdite(undefined); annoncer('Rappel supprimé', () => void programmer(x.jour, x.heure)); };
  return (
    <section className="ponctuels-jeunes" aria-label="Rappels ponctuels">
      <h3>Rappels ponctuels</h3>
      {liste.length ? <ul className="rappels-jeunes">{liste.map((x) => x.jour === aujourdhui
        ? <li key={x.jour}><Icone nom="lune" taille={26} /><span><strong>Aujourd'hui</strong>{genres.get(x.jour) ? 'Déjà noté dans le carnet' : 'Si vous avez jeûné, vous pouvez le noter'}</span>{!genres.get(x.jour) && <button type="button" className="petit" onClick={() => void enregistrer(x.jour)}>Noter</button>}</li>
        : <li key={x.jour}><Icone nom="cloche" taille={26} /><span><strong>{nomJour(x.jour)}</strong>Rappel la veille à {direHeure(x.heure)}</span><button type="button" className="rond" aria-label={`Modifier le rappel, ${nomJour(x.jour)}`} onClick={() => setEdite(x)}><Icone nom="modifier" taille={18} /></button></li>)}</ul>
        : <p className="discret">Un ou plusieurs jours en tête ? Programmez un rappel pour chacun.</p>}
      <button type="button" className="configurer-jeunes" onClick={() => setAjout(true)}><Icone nom="ajout" taille={24} /><span>Programmer un rappel</span><Icone nom="apres" /></button>
      {agenda.length > 0 && <><button type="button" className="bouton" aria-label="Ajouter à l'agenda les rappels ponctuels" onClick={() => void remettre('dates-jeune.ics', fichierIcs(agenda, new Date()), 'text/calendar').catch(() => {})}><Icone nom="calendrier" />Ajouter à l'agenda</button>
        <p className="discret">Siloto ne peut prévenir que s'il est ouvert ce soir-là. L'agenda du téléphone, lui, peut le faire sans Siloto, mais il ne suit pas les changements faits ici.</p></>}
      {ajout && <Programmer aujourdhui={aujourdhui} deja={new Set(liste.map((x) => x.jour))} demander={demander} fermer={() => setAjout(false)} />}
      {edite && <ModifierPonctuel x={edite} aujourdhui={aujourdhui} deja={liste} supprimer={() => supprimer(edite)} fermer={() => setEdite(undefined)} />}
    </section>
  );
}

const ECHEC = <p role="alert" className="alerte">L'enregistrement n'a pas abouti. Vous pouvez réessayer.</p>;

function Programmer({ aujourdhui, deja, demander, fermer }: { aujourdhui: string; deja: Set<string>; demander: () => void; fermer: () => void }) {
  const [vu, setVu] = useState(decaler(aujourdhui, 1).slice(0, 7)), [dates, setDates] = useState<ReadonlyMap<string, string>>(new Map()), [envoi, setEnvoi] = useState(false), [echec, setEchec] = useState(false);
  const debut = lundi(`${vu}-01`), cases = Array.from({ length: decaler(debut, 35).startsWith(vu) ? 42 : 35 }, (_, i) => decaler(debut, i)), triees = [...dates].sort(([a], [b]) => a.localeCompare(b));
  // Une nouvelle date reprend l'heure de la dernière choisie : une seule saisie suffit quand tout est à la même heure.
  const basculer = (j: string) => setDates((d) => { const n = new Map(d); if (!n.delete(j)) n.set(j, [...d.values()].at(-1) || HEURE_RAPPEL); return n; });
  const envoyer = async () => { demander(); setEnvoi(true); setEchec(false); try { for (const [j, h] of triees) await programmer(j, h); fermer(); } catch { setEnvoi(false); setEchec(true); } };
  return (
    <Boite titre="Programmer un rappel" fermer={fermer}>
      <form onSubmit={(e) => { e.preventDefault(); if (triees.length && triees.every(([, h]) => h) && !envoi) void envoyer(); }}>
        <p className="discret">Touchez les jours où vous pensez jeûner. Le rappel vient la veille, à l'heure choisie.</p>
        <div className="calendrier-dates">
          <div className="mois-jeunes">
            <button type="button" className="rond" aria-label="Mois précédent" disabled={vu <= aujourdhui.slice(0, 7)} onClick={() => setVu(decalerMois(vu, -1))}><Icone nom="avant" /></button>
            <h3 aria-live="polite">{nomMois(vu)}</h3>
            <button type="button" className="rond" aria-label="Mois suivant" onClick={() => setVu(decalerMois(vu, 1))}><Icone nom="apres" /></button>
          </div>
          <div className="semaine-jeunes" aria-hidden="true">{SEMAINE.map((j) => <span key={j}>{j}</span>)}</div>
          <div className="jours-jeunes">{cases.map((j) => j.startsWith(vu)
            ? <button type="button" key={j} className={dates.has(j) ? 'choisi' : undefined} disabled={j <= aujourdhui || deja.has(j)} aria-pressed={dates.has(j)} aria-label={`${jourLong(j)}${deja.has(j) ? ', déjà programmé' : ''}`} onClick={() => basculer(j)}>{Number(j.slice(8))}{deja.has(j) && <Icone nom="cloche" taille={13} />}</button>
            : <span key={j} />)}</div>
        </div>
        {triees.length > 0 && <ul className="heures-jeunes" aria-label="Dates sélectionnées">{triees.map(([j, h]) => <li key={j}><label><span>{nomJour(j)}</span><input type="time" required value={h} aria-label={`Heure du rappel, ${nomJour(j)}`} onChange={(e) => setDates((d) => new Map(d).set(j, e.target.value.slice(0, 5)))} /></label><button type="button" className="rond nu" aria-label={`Retirer ${nomJour(j)}`} onClick={() => basculer(j)}><Icone nom="fermer" taille={18} /></button></li>)}</ul>}
        {echec && ECHEC}
        <div className="actions"><button className="bouton principal" disabled={!triees.length || envoi}>{triees.length > 1 ? `Programmer ${triees.length} rappels` : 'Programmer'}</button></div>
      </form>
    </Boite>
  );
}

function ModifierPonctuel({ x, aujourdhui, deja, supprimer, fermer }: { x: Ponctuel; aujourdhui: string; deja: Ponctuel[]; supprimer: () => void; fermer: () => void }) {
  const [jour, setJour] = useState(x.jour), [heure, setHeure] = useState(x.heure), [envoi, setEnvoi] = useState(false), [echec, setEchec] = useState(false);
  const pris = jour !== x.jour && deja.some((d) => d.jour === jour), valable = /^\d{4}-\d{2}-\d{2}$/.test(jour) && jour > aujourdhui && !!heure && !pris;
  // La nouvelle date d'abord : une interruption laisserait un rappel de trop, jamais un rappel perdu.
  const envoyer = async () => { setEnvoi(true); setEchec(false); try { await programmer(jour, heure); if (jour !== x.jour) await programmer(x.jour, null); fermer(); } catch { setEnvoi(false); setEchec(true); } };
  return (
    <Boite titre="Modifier le rappel" fermer={fermer}>
      <form onSubmit={(e) => { e.preventDefault(); if (valable && !envoi) void envoyer(); }}>
        <div className="deux"><label>Jour du jeûne<input type="date" required min={decaler(aujourdhui, 1)} value={jour} onChange={(e) => setJour(e.target.value)} /></label><label>Heure, la veille<input type="time" required value={heure} onChange={(e) => setHeure(e.target.value.slice(0, 5))} /></label></div>
        <p className="discret" role="status">{pris ? 'Ce jour a déjà un rappel.' : valable ? `Rappel : ${nomJour(decaler(jour, -1)).toLowerCase()}, à ${direHeure(heure)}` : 'Choisissez un jour à venir et une heure.'}</p>
        {echec && ECHEC}
        <div className="actions"><button className="bouton principal" disabled={!valable || envoi}>Enregistrer</button><button type="button" className="bouton" onClick={supprimer}><Icone nom="corbeille" />Supprimer</button></div>
      </form>
    </Boite>
  );
}

function Historique({ mois, annee, ouvrir }: { mois: Map<string, number>; annee: string; ouvrir: (m: string) => void }) {
  const [vue, setVue] = useState(annee), premiere = [...mois.keys()][0]?.slice(0, 4) ?? annee;
  const lignes = [...mois].filter(([m]) => m.startsWith(vue)).reverse(), total = totalAnnee(mois, vue), an = (n: number) => String(Number(vue) + n);
  return (
    <Panneau nom="Mon historique" icone="historique">
      <div className="annee-jeunes">
        <button type="button" className="rond" aria-label="Année précédente" disabled={vue <= premiere} onClick={() => setVue(an(-1))}><Icone nom="avant" /></button>
        <p aria-live="polite"><strong>{vue}</strong>{total ? `${jours(total)} au total` : 'Rien de noté'}</p>
        <button type="button" className="rond" aria-label="Année suivante" disabled={vue >= annee} onClick={() => setVue(an(1))}><Icone nom="apres" /></button>
      </div>
      {lignes.length > 0 && <ul className="historique-jeunes">{lignes.map(([m, n]) => <li key={m}><button type="button" aria-label={`${nomMois(m)}, ${jours(n)}, voir dans le calendrier`} onClick={() => ouvrir(m)}><Icone nom="calendrier" taille={24} /><span>{nomMois(m)}</span>{jours(n)}</button></li>)}</ul>}
    </Panneau>
  );
}
