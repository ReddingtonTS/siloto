import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { accomplies, aLaMosquee, basculerMosquee, basculerPriere, dateDe, dateHegirienne, decaler, etatPriere, horaires, ID_REGLAGE, idJour, jourDe, prochaine, type EtatPriere } from '../../partage/salat.ts';
import { PRIERES, type NomPriere, type Priere, type ReglagePriere } from '../../partage/types-fiches.ts';
import { Boite, useMaintenant } from '../composants.tsx';
import { changer, saisir, useFiches } from '../etat.ts';
import { ArcJour, momentDe, Paysage, style, Vide } from '../decor.tsx';
import { Icone, type NomIcone } from '../icones.tsx';

export const NOMS: Record<NomPriere, string> = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
export const heure = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const majuscule = (t: string) => t[0]!.toUpperCase() + t.slice(1);

export const useReglagePriere = () => {
  const f = useFiches('reglagePriere');
  return { pret: !!f, reglage: f?.find((x) => x.id === ID_REGLAGE)?.champs as ReglagePriere | undefined };
};

export function delai(le: Date, maintenant: Date) {
  const m = Math.max(0, Math.ceil((le.getTime() - maintenant.getTime()) / 60_000));
  return m < 60 ? `dans ${m} min` : `dans ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/** Un second appui sur le même choix l'efface. */
const noterPriere = (jour: string, nom: NomPriere, v: 'faite' | 'rattrapee') => void changer('priere', idJour(jour), (actuel) => ({ jour, ...basculerPriere(actuel, nom, v) }));
/** Un seul appui valide la prière et note le lieu. */
const noterMosquee = (jour: string, nom: NomPriere) => void changer('priere', idJour(jour), (actuel) => ({ jour, ...basculerMosquee(actuel, nom) }));

const grandEcran = matchMedia('(min-width: 720px)');
const surLargeur = (f: () => void) => (grandEcran.addEventListener('change', f), () => grandEcran.removeEventListener('change', f));
const ETATS: Record<EtatPriere, [string, NomIcone | null]> = { faite: ['Accomplie', 'coche'], rattrapee: ['Rattrapée', 'coche'], aVenir: ['À venir', 'heure'], aNoter: ['Noter', null] };

export function Salat() {
  const maintenant = useMaintenant(), aujourdhui = jourDe(maintenant);
  const etendu = useSyncExternalStore(surLargeur, () => grandEcran.matches);
  const { pret, reglage } = useReglagePriere();
  const fiches = useFiches('priere');
  const [reglages, setReglages] = useState(false);
  /** Un jour précis, ou toute la liste. */
  const [historique, setHistorique] = useState<string | 'liste'>();
  const parJour = new Map((fiches ?? []).map((f) => [f.id, f.champs as Priere]));
  const suivi = parJour.get(idJour(aujourdhui));
  const h = reglage && horaires(reglage, aujourdhui);
  const p = reglage && prochaine(reglage, maintenant);

  return (
    <main className="page page-salat">
      <header className="titre-salat">
        <span className="tuile"><Icone nom="salat" taille={28} /></span><h1>Salat</h1>
        {reglage && <button type="button" className="lieu-salat" aria-label={`Régler les horaires, ${reglage.lieu}`} onClick={() => setReglages(true)}><Icone nom="reglages" taille={18} /><span>{reglage.lieu}</span></button>}
      </header>

      {p && h && (
        <section className="verriere tuile-salat tuile-ciel" aria-label="Prochaine prière">
          <div className="cadre-ciel"><Paysage moment={momentDe(maintenant, reglage)} /></div>
          <p className="annonce">Prochaine prière<strong>{NOMS[p.nom]} {heure(p.le)}</strong><span>{majuscule(delai(p.le, maintenant))}</span></p>
          <ArcJour reglage={reglage} jour={aujourdhui} maintenant={maintenant} large={etendu} faites={(n) => !!suivi?.[n]} />
          <div className="stations">{PRIERES.map((n) => <span key={n} className={n === p.nom ? 'prochaine' : undefined}>{NOMS[n]}<strong>{heure(n === p.nom ? p.le : h[n])}</strong></span>)}</div>
        </section>
      )}
      {pret && !reglage && <Vide action={<button type="button" className="bouton principal" onClick={() => setReglages(true)}>Régler les horaires</button>}>Choisissez votre ville et votre méthode de calcul pour voir les horaires. Le suivi fonctionne déjà sans eux.</Vide>}

      <div className="corps-salat">
        <section className="verriere jour-salat">
          <h2><Icone nom="calendrier" taille={26} />Aujourd'hui<small>{majuscule(dateDe(aujourdhui).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }))}</small></h2>
          <ul>
            {PRIERES.map((n) => {
              const etat = etatPriere(suivi?.[n], h?.[n], maintenant), [texte, icone] = ETATS[etat], notee = etat === 'faite' || etat === 'rattrapee';
              return (
                <li key={n} aria-label={NOMS[n]} className={h && p?.nom === n && p.le.getTime() === h[n].getTime() ? 'prochaine' : undefined}>
                  <button type="button" className="mosquee" aria-label="À la mosquée" title="À la mosquée" aria-pressed={aLaMosquee(suivi, n)} onClick={() => noterMosquee(aujourdhui, n)}><Icone nom="mosquee" taille={25} /></button>
                  <div><strong>{NOMS[n]}</strong>{h && <span>{heure(h[n])}</span>}</div>
                  <button type="button" className={`statut ${etat}`} aria-pressed={notee} onClick={() => noterPriere(aujourdhui, n, suivi?.[n] ?? 'faite')}>
                    <i>{icone && <Icone nom={icone} taille={icone === 'coche' ? 15 : 22} />}</i>{texte}{!notee && <span className="hors-vue">{etat === 'aVenir' ? ', noter comme accomplie' : ' comme accomplie'}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="derniers-jours">
          <h2><Icone nom="historique" taille={22} />Derniers jours<button type="button" aria-label="Tout l'historique" onClick={() => setHistorique('liste')}><Icone nom="apres" /></button></h2>
          {fiches && <ul>{[1, 2, 3].map((i) => decaler(aujourdhui, -i)).map((j) => (
            <li key={j}><button type="button" onClick={() => setHistorique(j)}><span>{majuscule(dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }))}</span><Compte p={parJour.get(idJour(j))} /></button></li>
          ))}</ul>}
        </section>
      </div>

      <details className="sources-salat">
        <summary>{dateHegirienne(aujourdhui)}{h && <>, lever du soleil à {heure(h.lever)}</>}</summary>
        <p>Les horaires sont calculés sur votre appareil par la bibliothèque <a href="https://github.com/batoulapps/adhan-js" target="_blank" rel="noopener noreferrer">adhan</a>, à partir de votre lieu et de l'angle choisi. Les mosquées ajoutent parfois quelques minutes : en cas d'écart, le calendrier de votre mosquée fait foi, et vous pouvez ajuster chaque prière.</p>
        <p>La date hégirienne suit le calendrier Umm al-Qura d'Arabie saoudite. Elle peut différer d'un jour des annonces de votre mosquée, et la journée hégirienne commence au coucher du soleil.</p>
      </details>
      {historique && <Historique ouvert={historique} aujourdhui={aujourdhui} parJour={parJour} reglage={reglage} fermer={() => setHistorique(undefined)} />}
      {reglages && <Reglage actuel={reglage} fermer={() => setReglages(false)} />}
    </main>
  );
}

/** Nombre de prières accomplies, avec un petit cadran. Un jour sans rien de noté reste « non renseigné ». */
function Compte({ p }: { p: Priere | undefined }) {
  const n = accomplies(p);
  if (n === null) return <small>Non renseigné</small>;
  return <strong className="compte-jour"><i className={n === 5 ? 'plein' : undefined} style={style({ '--p': `${n * 20}%` })}>{n === 5 && <Icone nom="coche" taille={12} />}</i><span aria-hidden="true">{n}/5</span><span className="hors-vue">{n} sur 5</span></strong>;
}

const VALEURS = { faite: 'Accomplie', rattrapee: 'Rattrapée' } as const;
const PAS = 14;

/** Tous les jours notés, en lecture d'abord. Corriger reste possible, sans jamais être proposé en premier. */
function Historique({ ouvert, aujourdhui, parJour, reglage, fermer }: { ouvert: string; aujourdhui: string; parJour: Map<string, Priere>; reglage: ReglagePriere | undefined; fermer: () => void }) {
  const [jour, setJour] = useState(ouvert === 'liste' ? undefined : ouvert);
  const [corrige, setCorrige] = useState(false);
  const [montres, setMontres] = useState(PAS);
  const long = (j: string) => (j === aujourdhui ? "Aujourd'hui" : majuscule(dateDe(j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(j.slice(0, 4) !== aujourdhui.slice(0, 4) && { year: 'numeric' }) })));

  if (jour) {
    const notes = parJour.get(idJour(jour)), h = reglage && horaires(reglage, jour);
    return (
      <Boite titre={long(jour)} fermer={fermer}>
        <p className="discret">{dateHegirienne(jour)}</p>
        <ul className="prieres">{PRIERES.map((n) => (
          <li key={n} aria-label={NOMS[n]} className={notes?.[n] ? 'notee' : undefined}>
            <div><strong>{NOMS[n]}</strong>{h && <span className="discret">{heure(h[n])}</span>}</div>
            {corrige
              ? <div className="choix">{(['faite', 'rattrapee'] as const).map((v) => <button key={v} type="button" aria-pressed={notes?.[n] === v} onClick={() => noterPriere(jour, n, v)}>{VALEURS[v]}</button>)}</div>
              : <span className={notes?.[n] ? 'note-jour' : 'discret'}>{aLaMosquee(notes, n) && <><Icone nom="mosquee" taille={18} /><span className="hors-vue">À la mosquée, </span></>}{notes?.[n] ? VALEURS[notes[n]] : 'Non renseignée'}</span>}
          </li>
        ))}</ul>
        {corrige && <p className="discret">Appuyez une seconde fois pour effacer.</p>}
        <div className="actions">
          <button type="button" className="bouton" onClick={() => { setJour(undefined); setCorrige(false); }}>Tous les jours</button>
          <button type="button" className="bouton discret-bouton" onClick={() => setCorrige(!corrige)}>{corrige ? 'Terminer' : 'Corriger'}</button>
        </div>
      </Boite>
    );
  }

  const premier = [...parJour.values()].reduce((m, x) => (accomplies(x) && x.jour < m ? x.jour : m), decaler(aujourdhui, -6));
  const jours: string[] = [];
  for (let j = aujourdhui; j >= premier && jours.length < montres; j = decaler(j, -1)) jours.push(j);
  return (
    <Boite titre="Historique" fermer={fermer}>
      <ul className="jours-salat">{jours.map((j) => (
        <li key={j}><button type="button" onClick={() => setJour(j)}><span>{long(j)}</span><Compte p={parJour.get(idJour(j))} /><Icone nom="apres" taille={18} /></button></li>
      ))}</ul>
      {jours.at(-1)! > premier && <button type="button" className="bouton" onClick={() => setMontres(montres + 30)}>Voir plus</button>}
    </Boite>
  );
}

const VILLES: [string, number, number][] = [
  ['Bordeaux', 44.84, -0.58], ['Brest', 48.39, -4.49], ['Clermont-Ferrand', 45.78, 3.08], ['Dijon', 47.32, 5.04], ['Grenoble', 45.19, 5.72], ['Le Havre', 49.49, 0.11],
  ['Lille', 50.63, 3.06], ['Lyon', 45.76, 4.84], ['Marseille', 43.3, 5.37], ['Metz', 49.12, 6.18], ['Montpellier', 43.61, 3.88], ['Nantes', 47.22, -1.55], ['Nice', 43.7, 7.27],
  ['Orléans', 47.9, 1.91], ['Paris', 48.86, 2.35], ['Perpignan', 42.69, 2.9], ['Reims', 49.26, 4.03], ['Rennes', 48.11, -1.68], ['Rouen', 49.44, 1.1], ['Saint-Étienne', 45.44, 4.39],
  ['Strasbourg', 48.57, 7.75], ['Toulouse', 43.6, 1.44], ['Tours', 47.39, 0.69],
];
const METHODES: [ReglagePriere['methode'], string][] = [
  ['france12', '12°, Musulmans de France (ex-UOIF)'], ['angle15', '15°, utilisé par certaines mosquées'], ['angle18', '18°, angle associé à la Grande Mosquée de Paris'],
  ['ligue', 'Ligue islamique mondiale (18° et 17°)'], ['egypte', "Autorité égyptienne (19,5° et 17,5°)"], ['turquie', 'Diyanet, Turquie (approché)'],
];

function Reglage({ actuel, fermer }: { actuel: ReglagePriere | undefined; fermer: () => void }) {
  const [lieu, setLieu] = useState(actuel && { lieu: actuel.lieu, latitude: actuel.latitude, longitude: actuel.longitude });
  const [message, setMessage] = useState('');

  function situer() {
    setMessage('Recherche de votre position');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        // Arrondi à un kilomètre environ : assez précis pour les horaires.
        setLieu({ lieu: 'Ma position', latitude: Math.round(coords.latitude * 100) / 100, longitude: Math.round(coords.longitude * 100) / 100 });
        setMessage('');
      },
      () => setMessage("La position n'est pas disponible. Choisissez une ville proche ou saisissez les coordonnées."),
      { timeout: 15_000, maximumAge: 3_600_000 },
    );
  }
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const nombre = (k: string) => Number(String(d.get(k)).replace(',', '.'));
    const autre = String(d.get('latitude')).trim() !== '';
    const ici = autre ? { lieu: 'Lieu choisi', latitude: nombre('latitude'), longitude: nombre('longitude') } : lieu;
    if (!ici) return setMessage('Choisissez une ville ou utilisez votre position.');
    if (!(Math.abs(ici.latitude) <= 65 && Math.abs(ici.longitude) <= 180)) return setMessage('Ces coordonnées ne sont pas prises en charge. La latitude doit rester entre -65 et 65.');
    try {
      await saisir('reglagePriere', ID_REGLAGE, 'modifier', {
        ...ici, methode: d.get('methode'), asr: d.get('asr'), ete: d.get('ete'), ajustements: Object.fromEntries(PRIERES.map((n) => [n, Math.round(nombre(`ajuster-${n}`))])),
      });
      fermer();
    } catch { setMessage('Un réglage est invalide. Les ajustements vont de -60 à 60 minutes.'); }
  }
  return (
    <Boite titre="Horaires de prière" fermer={fermer}>
      <form onSubmit={(e) => void envoi(e)}>
        <label>Ville la plus proche
          <select value={lieu && VILLES.some(([v]) => v === lieu.lieu) ? lieu.lieu : ''} onChange={(e) => { const v = VILLES.find(([n]) => n === e.target.value); if (v) setLieu({ lieu: v[0], latitude: v[1], longitude: v[2] }); }}>
            <option value="" disabled>{lieu?.lieu ?? 'Choisir'}</option>
            {VILLES.map(([v]) => <option key={v}>{v}</option>)}
          </select>
        </label>
        <button type="button" className="bouton" onClick={situer}>Utiliser ma position</button>
        <p className="discret">Votre position reste dans Siloto. Elle ne sert qu'au calcul.</p>
        <details><summary>Saisir des coordonnées</summary><div className="deux"><label>Latitude<input name="latitude" inputMode="text" placeholder="48,86" /></label><label>Longitude<input name="longitude" inputMode="text" placeholder="2,35" /></label></div></details>
        <label>Méthode de calcul
          <select name="methode" required defaultValue={actuel?.methode ?? ''}><option value="" disabled>Choisir selon votre mosquée</option>{METHODES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
        </label>
        <p className="discret">Siloto n'en recommande aucune : elles donnent des heures différentes pour fajr et isha. Usages français d'après <a href="https://support.muslimpro.com/hc/en-us/articles/204983270-Does-the-Muslim-Pro-application-use-12-15-or-18-angles-for-prayer-times-in-France" target="_blank" rel="noopener noreferrer">Muslim Pro</a>.</p>
        <label>Asr<select name="asr" defaultValue={actuel?.asr ?? 'standard'}><option value="standard">Malikite, chaféite, hanbalite</option><option value="hanafite">Hanafite (plus tard)</option></select></label>
        <details><summary>Ajustements fins</summary><div className="section">
          <label>Quand la nuit est courte, en été
            <select name="ete" defaultValue={actuel?.ete ?? 'proportion'}><option value="proportion">Part de la nuit selon l'angle</option><option value="milieu">Au plus tard au milieu de la nuit</option><option value="septieme">Un septième de la nuit</option></select>
          </label>
          <p className="discret">Minutes à ajouter ou à retirer pour suivre votre mosquée.</p>
          <div className="deux">{PRIERES.map((n) => <label key={n}>{NOMS[n]}<input name={`ajuster-${n}`} type="number" step={1} min={-60} max={60} required defaultValue={actuel?.ajustements[n] ?? 0} /></label>)}</div>
        </div></details>
        {message && <p role="status" className="alerte">{message}</p>}
        <div className="actions"><button className="bouton principal">Enregistrer</button></div>
      </form>
    </Boite>
  );
}
