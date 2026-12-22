import { useState, type FormEvent } from 'react';
import { dateDe, dateHegirienne, decaler, horaires, ID_REGLAGE, idJour, jourDe, prochaine } from '../../partage/salat.ts';
import { PRIERES, type NomPriere, type Priere, type ReglagePriere } from '../../partage/types-fiches.ts';
import { Boite, useMaintenant } from '../composants.tsx';
import { changer, saisir, useFiches } from '../etat.ts';
import { ArcJour, Entete, Vide } from '../decor.tsx';
import { Icone } from '../icones.tsx';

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
export const noterPriere = (jour: string, nom: NomPriere, v: 'faite' | 'rattrapee') => void changer('priere', idJour(jour), (actuel) => ({ jour, [nom]: actuel[nom] === v ? null : v }));

export function Salat() {
  const maintenant = useMaintenant();
  const aujourdhui = jourDe(maintenant);
  const [recul, setRecul] = useState(0);
  const jour = decaler(aujourdhui, -recul);
  const { pret, reglage } = useReglagePriere();
  const fiches = useFiches('priere');
  const [reglages, setReglages] = useState(false);
  const parJour = new Map((fiches ?? []).map((f) => [f.id, f.champs as Priere]));
  const suivi = parJour.get(idJour(jour));
  const h = reglage && horaires(reglage, jour);
  const p = reglage && prochaine(reglage, maintenant);

  return (
    <main className="page">
      <Entete plein teinte="salat" icone="salat" titre="Salat" mot={reglage?.lieu ?? 'Horaires et suivi'} actions={reglage && <button type="button" className="bouton" aria-label="Régler les horaires" onClick={() => setReglages(true)}><Icone nom="reglages" />Horaires</button>}>
        {p && h && (
          <section className="ciel-salat" aria-label="Prochaine prière">
            <div><p>Prochaine prière</p><p className="chiffre grand">{NOMS[p.nom]} <span>{heure(p.le)}</span></p><p><strong>{majuscule(delai(p.le, maintenant))}</strong>, {reglage.lieu}</p></div>
            <ArcJour reglage={reglage} jour={jour} maintenant={maintenant} faites={(n) => !!suivi?.[n]} />
          </section>
        )}
      </Entete>
      {pret && !reglage && <Vide action={<button type="button" className="bouton principal" onClick={() => setReglages(true)}>Régler les horaires</button>}>Choisissez votre ville et votre méthode de calcul pour voir les horaires. Le suivi fonctionne déjà sans eux.</Vide>}

      <div className="colonnes deux-tiers">
        <section className="section">
          <div className="ligne jour">
            <div><h2>{recul === 0 ? "Aujourd'hui" : majuscule(dateDe(jour).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</h2><p className="discret">{dateHegirienne(jour)}</p></div>
            <button type="button" className="rond" aria-label="Jour précédent" onClick={() => setRecul(recul + 1)}><Icone nom="avant" /></button>
            <button type="button" className="rond" aria-label="Jour suivant" disabled={!recul} onClick={() => setRecul(recul - 1)}><Icone nom="apres" /></button>
          </div>
          <ul className="prieres">
            {PRIERES.map((nom) => (
              <li key={nom} className={!recul && p?.nom === nom ? 'prochaine' : suivi?.[nom] ? 'notee' : undefined} aria-label={NOMS[nom]}>
                <div><strong>{NOMS[nom]}</strong>{h && <span className="heure">{heure(h[nom])}</span>}</div>
                <div className="choix">
                  <button type="button" aria-pressed={suivi?.[nom] === 'faite'} onClick={() => noterPriere(jour, nom, 'faite')}>Faite</button>
                  <button type="button" aria-pressed={suivi?.[nom] === 'rattrapee'} onClick={() => noterPriere(jour, nom, 'rattrapee')}>Rattrapée</button>
                </div>
              </li>
            ))}
          </ul>
          <p className="discret">{h && <>Lever du soleil à {heure(h.lever)}. </>}Appuyez une seconde fois pour effacer. Ce qui n'est pas noté reste simplement non renseigné.</p>
        </section>

        <section className="section">
          <h2>Les sept derniers jours</h2>
          <div className="semaine" role="table" aria-label="Suivi des sept derniers jours">
            <div role="row"><span role="columnheader">Jour</span>{PRIERES.map((n) => <span role="columnheader" key={n}>{NOMS[n]}</span>)}</div>
            {Array.from({ length: 7 }, (_, i) => decaler(aujourdhui, -i)).map((j) => (
              <div role="row" key={j}>
                <span role="rowheader">{dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })}</span>
                {PRIERES.map((n) => {
                  const v = parJour.get(idJour(j))?.[n];
                  return <span role="cell" key={n}><i className={v ?? 'inconnu'} role="img" aria-label={v === 'faite' ? 'Faite' : v === 'rattrapee' ? 'Rattrapée' : 'Non renseignée'} /></span>;
                })}
              </div>
            ))}
          </div>
          <p className="discret legende"><span><i className="faite" />Faite</span><span><i className="rattrapee" />Rattrapée</span><span><i className="inconnu" />Non renseignée</span></p>
        </section>
      </div>

      <details className="carte creuse">
        <summary>D'où viennent ces informations ?</summary>
        <p>Les horaires sont calculés sur votre appareil par la bibliothèque <a href="https://github.com/batoulapps/adhan-js" target="_blank" rel="noopener noreferrer">adhan</a>, à partir de votre lieu et de l'angle choisi. Les mosquées ajoutent parfois quelques minutes : en cas d'écart, le calendrier de votre mosquée fait foi, et vous pouvez ajuster chaque prière.</p>
        <p>La date hégirienne suit le calendrier Umm al-Qura d'Arabie saoudite. Elle peut différer d'un jour des annonces de votre mosquée, et la journée hégirienne commence au coucher du soleil.</p>
      </details>
      {reglages && <Reglage actuel={reglage} fermer={() => setReglages(false)} />}
    </main>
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
        <button className="bouton principal">Enregistrer</button>
      </form>
    </Boite>
  );
}
