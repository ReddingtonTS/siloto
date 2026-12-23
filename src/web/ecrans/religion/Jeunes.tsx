import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { fichierIcs } from '../../../partage/agenda.ts';
import { pluriel } from '../../../partage/bilans.ts';
import { decalerMois } from '../../../partage/finances.ts';
import { direHeure, evenementsRappels, heureDe, ID_REGLAGE_JEUNE, parMois, RAPPELS, suggestion, totalAnnee, type CleRappel } from '../../../partage/jeunes.ts';
import { dateDe, dateHegirienne, decaler, idJour, jourDe } from '../../../partage/salat.ts';
import type { Jeune, ReglageJeune } from '../../../partage/types-fiches.ts';
import { Annulable, Boite, useMaintenant, visibles } from '../../composants.tsx';
import { changer, useFiches } from '../../etat.ts';
import { jourLong } from '../../formulaire.tsx';
import { Icone } from '../../icones.tsx';
import { autorisation, notifier, useReglageJeune, type Autorisation } from '../../rappels-jeune.tsx';
import { remettre } from '../../sans-compte/sauvegarde.ts';
import { lundi } from '../Objectifs.tsx';
import { Crepuscule } from './DecorSeance.tsx';

const SEMAINE = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
/** Notes de la première version, gardées telles quelles pour le futur espace Ramadan. */
const ANCIENS: Partial<Record<NonNullable<Jeune['genre']>, string>> = { ramadan: 'Ramadan', rattrapage: 'Rattrapage' };
const majuscule = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const nomMois = (m: string) => majuscule(dateDe(`${m}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
const jours = (n: number) => pluriel(n, 'jour', 'jours');

/** Une fiche par jour. Un jour déjà noté, de quelque façon que ce soit, n'est ni doublé ni remplacé. */
const noter = (jour: string) => changer('jeune', idJour(jour, 3), (a) => (a.genre ? null : { jour, genre: 'volontaire' }));
const retirer = (jour: string) => changer('jeune', idJour(jour, 3), (a) => (a.genre === 'volontaire' ? { genre: null } : null));
const regler = (r: Partial<ReglageJeune>) => void changer('reglageJeune', ID_REGLAGE_JEUNE, () => r);

const deuxColonnes = matchMedia('(min-width: 760px)');
const surLargeur = (f: () => void) => (deuxColonnes.addEventListener('change', f), () => deuxColonnes.removeEventListener('change', f));

export function EnteteJeunes({ children }: { children: ReactNode }) {
  return (
    <header className="entete-jeunes">
      <Crepuscule />
      <div className="titre-jeunes"><Icone nom="calendrier" taille={44} /><div><h1>Jeûnes</h1><p>Suivi de mes jeûnes volontaires, à mon rythme.</p></div></div>
      {children}
    </header>
  );
}

/** Panneau toujours ouvert dans la colonne latérale, repliable sur téléphone. */
function Panneau({ nom, icone, note, children }: { nom: string; icone: 'cloche' | 'historique'; note?: string | undefined; children: ReactNode }) {
  const large = useSyncExternalStore(surLargeur, () => deuxColonnes.matches);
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
  const calendrier = useRef<HTMLElement>(null);
  const annoncer = (texte: string, annuler: () => void) => setFait({ cle: Date.now(), texte, annuler });
  const enregistrer = async (jour: string) => {
    await noter(jour);
    setVu(jour.slice(0, 7)); setChoisi(jour); setSaisie(false);
    annoncer('Jeûne enregistré', () => void retirer(jour));
  };
  const enlever = (jour: string) => { void retirer(jour); annoncer('Jeûne retiré', () => void noter(jour)); };

  const debut = lundi(`${vu}-01`), cases = Array.from({ length: decaler(debut, 35).startsWith(vu) ? 42 : 35 }, (_, i) => decaler(debut, i));
  const visible = choisi.startsWith(vu), genre = genres.get(choisi), ancien = genre && ANCIENS[genre], n = mois.get(vu), anciens = cases.some((j) => j.startsWith(vu) && ANCIENS[genres.get(j) ?? 'volontaire']);
  const duMois = mois.get(ceMois), total = totalAnnee(mois, cetteAnnee);

  return (
    <>
      <div className="corps-jeunes">
        <div className="colonne-jeunes">
          <dl className="stats-jeunes">
            <div className="carte"><span className="medaillon"><Icone nom="salat" taille={34} /></span><div><dt>Jeûnes volontaires</dt><dd className={duMois ? 'chiffre' : 'rien'}>{duMois ? jours(duMois) : 'Rien de noté'}</dd><dd>Ce mois-ci</dd></div></div>
            <div className="carte"><span className="medaillon"><Icone nom="barres" taille={30} /></span><div><dt>Total annuel</dt><dd className={total ? 'chiffre' : 'rien'}>{total ? jours(total) : 'Rien de noté'}</dd><dd>En {cetteAnnee}</dd></div></div>
          </dl>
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
                <p><strong>{majuscule(dateDe(choisi).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</strong><span>{genre === 'volontaire' ? 'Jeûne volontaire enregistré' : ancien ? `« ${ancien} », ancienne note conservée pour le futur espace Ramadan` : 'Aucun jeûne enregistré'}</span><small>{dateHegirienne(choisi)}, date calculée</small></p>
                {genre === 'volontaire' && <button type="button" className="petit" onClick={() => enlever(choisi)}>Retirer</button>}
              </div>
            )}
            <button type="button" className="enregistrer-jeune" onClick={() => setSaisie(true)}><Icone nom="ajout" taille={26} />Enregistrer un jeûne</button>
          </section>
        </div>
        <div className="colonne-jeunes">
          <Rappels maintenant={maintenant} />
          <Historique mois={mois} annee={cetteAnnee} ouvrir={(m) => { setVu(m); calendrier.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} />
        </div>
      </div>
      {saisie && <Saisie depart={visible && !genre ? choisi : aujourdhui} aujourdhui={aujourdhui} genres={genres} valider={enregistrer} fermer={() => setSaisie(false)} />}
      {fait && <Annulable key={fait.cle} texte={fait.texte} annuler={fait.annuler} fin={() => setFait(undefined)} />}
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

function Rappels({ maintenant }: { maintenant: Date }) {
  const reglage = useReglageJeune(), [permis, setPermis] = useState<Autorisation>(autorisation), [ouvert, setOuvert] = useState(false);
  const actifs = RAPPELS.filter((r) => reglage?.[r.cle]).length, pause = !!reglage?.pause, s = suggestion(reglage, maintenant);
  const demander = () => { if (autorisation() === 'default') void Notification.requestPermission().then(setPermis); };
  const basculer = (cle: CleRappel) => { const actif = !reglage?.[cle]; if (actif) demander(); regler({ [cle]: actif }); };
  return (
    <Panneau nom="Rappels de jeûne" icone="cloche" note={!actifs ? 'Désactivés' : pause ? 'Suspendus' : pluriel(actifs, 'actif', 'actifs')}>
      {s ? <p className="info-jeunes" role="status"><Icone nom="lune" />{s.texte.replace('🌙 ', '')}</p> : <p>Des suggestions bienveillantes pour ne pas oublier les occasions de jeûner.</p>}
      <ul className="rappels-jeunes">{RAPPELS.map((r) => (
        <li key={r.cle} className={pause ? 'en-pause' : undefined}><Icone nom="calendrier" taille={28} /><span id={`rappel-${r.cle}`}><strong>{r.nom} à {direHeure(heureDe(reglage, r.cle))}</strong>Suggestion pour le {r.pour}</span>
          <button type="button" role="switch" className="bascule-jeunes" aria-checked={!!reglage?.[r.cle]} aria-labelledby={`rappel-${r.cle}`} onClick={() => basculer(r.cle)}><i /></button></li>
      ))}</ul>
      {pause && <div className="pause-jeunes"><span>Rappels suspendus</span><button type="button" className="petit" onClick={() => regler({ pause: false })}>Réactiver</button></div>}
      <button type="button" className="configurer-jeunes" onClick={() => setOuvert(true)}><Icone nom="roue" taille={24} /><span>Configurer les rappels</span><Icone nom="apres" /></button>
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
        <label className="case"><input type="checkbox" defaultChecked={!!reglage?.pause} onChange={(e) => regler({ pause: e.target.checked })} />Suspendre tous les rappels</label>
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
