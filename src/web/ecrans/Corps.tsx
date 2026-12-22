import { useState } from 'react';
import { joursEntre } from '../../partage/agenda.ts';
import { dateDe, decaler, idJour, jourDe } from '../../partage/salat.ts';
import type { Mesure } from '../../partage/types-fiches.ts';
import { visibles, type F } from '../composants.tsx';
import { useFiches } from '../etat.ts';
import { jourLong, useEditeur, Vide, type Champ } from '../formulaire.tsx';
import { Entete } from '../decor.tsx';
import { Barres, Courbe } from '../graphiques.tsx';
import { Icone } from '../icones.tsx';

const TAILLES = [['tailleMm', 'Tour de taille'], ['hanchesMm', 'Hanches'], ['poitrineMm', 'Poitrine'], ['brasMm', 'Bras'], ['cuisseMm', 'Cuisse']] as const;
const RECUPERATION = [['1', '1, grande fatigue'], ['2', '2'], ['3', '3, moyenne'], ['4', '4'], ['5', '5, en pleine forme']] as const;
export const kilos = (g: number) => `${(g / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kg`;
const cm = (mm: number) => `${(mm / 10).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} cm`;
export const dureeSommeil = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
const CHAMPS: Champ[] = [
  { cle: 'poidsG', nom: 'Poids en kg', genre: 'nombre', echelle: 1000, min: 1, max: 500 }, { cle: 'sommeilMin', nom: 'Sommeil en heures', genre: 'nombre', echelle: 60, max: 24, aide: 'Par exemple 7,5 pour 7 h 30.' }, { cle: 'recuperation', nom: 'Récupération', genre: 'choix', choix: RECUPERATION },
  ...TAILLES.map(([cle, nom]): Champ => ({ cle, nom: `${nom} en cm`, genre: 'nombre', echelle: 10, min: 1, max: 500 })), { cle: 'note', nom: 'Note', genre: 'long' },
];
const contenu = (m: Mesure) => [
  m.poidsG != null && kilos(m.poidsG), m.sommeilMin != null && `${dureeSommeil(m.sommeilMin)} de sommeil`, m.recuperation && `récupération ${m.recuperation} sur 5`,
  ...TAILLES.map(([k, n]) => m[k] != null && `${n.toLowerCase()} ${cm(m[k])}`), m.note,
].filter(Boolean).join(', ');

export function Corps() {
  const mesures = visibles<Mesure>(useFiches('mesure')).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour));
  const { rendu, ouvrir } = useEditeur();
  const [combien, setCombien] = useState(20), [quoi, setQuoi] = useState<'poidsG' | (typeof TAILLES)[number][0]>('poidsG');
  const aujourdhui = jourDe(new Date());
  const [jour, setJour] = useState(aujourdhui);
  const noter = (j: string, fiche?: F<Mesure>) => ouvrir({ type: 'mesure', titre: jourLong(j), id: idJour(j, 4), fixe: { jour: j }, sansDate: true, sansSuppression: true, champs: CHAMPS, fiche });
  const pleines = mesures.filter((m) => contenu(m.champs));
  const suivis = ([['poidsG', 'Poids'], ...TAILLES] as const).filter(([k]) => pleines.filter((m) => m.champs[k] != null).length > 1);
  const actif = suivis.find(([k]) => k === quoi) ?? suivis[0];
  const points = actif ? [...pleines].reverse().filter((m) => m.champs[actif[0]] != null) : [];
  const etendue = points.length > 1 ? joursEntre(points[0]!.champs.jour, points.at(-1)!.champs.jour) : 1;
  const nuits = Array.from({ length: 14 }, (_, i) => decaler(aujourdhui, i - 13)).map((j) => ({ nom: dateDe(j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }), valeur: mesures.find((m) => m.champs.jour === j)?.champs.sommeilMin ?? null })), dormies = nuits.filter((n) => n.valeur !== null);
  const poids = pleines.find((m) => m.champs.poidsG != null), forme = pleines.find((m) => m.champs.recuperation);
  return (
    <main className="page">
      <Entete teinte="corps" icone="corps" titre="Corps et sommeil" mot="Tout est facultatif. Remplissez seulement ce qui vous est utile.">
        <form className="saisie-jour" onSubmit={(e) => { e.preventDefault(); noter(jour, mesures.find((m) => m.champs.jour === jour)); }}>
          <label>Jour<input type="date" required max={aujourdhui} value={jour} onChange={(e) => setJour(e.target.value)} /></label>
          <button className="bouton principal"><Icone nom="plus" />Noter mes mesures</button>
        </form>
      </Entete>
      {pleines.length > 0 && <dl className="chiffres">
        <div><dt>Poids</dt><dd className={poids ? 'chiffre' : 'rien'}>{poids ? kilos(poids.champs.poidsG!) : 'Non renseigné'}</dd>{poids && <dd className="discret">Noté le {jourLong(poids.champs.jour)}</dd>}</div>
        <div><dt>Sommeil moyen</dt><dd className={dormies.length ? 'chiffre' : 'rien'}>{dormies.length ? dureeSommeil(Math.round(dormies.reduce((t, n) => t + n.valeur!, 0) / dormies.length)) : 'Non renseigné'}</dd>{dormies.length > 0 && <dd className="discret">Sur {dormies.length > 1 ? `${dormies.length} nuits notées` : 'une nuit notée'} parmi 14</dd>}</div>
        <div><dt>Récupération</dt><dd className={forme ? 'chiffre' : 'rien'}>{forme ? `${forme.champs.recuperation} sur 5` : 'Non renseignée'}</dd>{forme && <dd className="forme" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= Number(forme.champs.recuperation) ? 'ok' : undefined} />)}</dd>}</div>
      </dl>}
      {(actif || dormies.length > 0) && <div className="colonnes moities">
        {actif && <section className="section" aria-label="Évolution"><h2>Évolution</h2>
          {suivis.length > 1 && <div className="filtres" role="group" aria-label="Mesure affichée">{suivis.map(([k, n]) => <button type="button" key={k} className="bouton" aria-pressed={k === actif[0]} onClick={() => setQuoi(k)}>{n}</button>)}</div>}
          <div className="carte"><Courbe titre={actif[1]} dire={actif[0] === 'poidsG' ? kilos : cm} points={points.map((m) => ({ nom: dateDe(m.champs.jour).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' }), valeur: m.champs[actif[0]]!, x: joursEntre(points[0]!.champs.jour, m.champs.jour) / etendue }))} /></div></section>}
        {dormies.length > 0 && <section className="section" aria-label="Sommeil"><h2>Vos nuits</h2><div className="carte"><Barres titre="Sommeil, deux semaines" points={nuits} unite={60} dire={dureeSommeil} court={(n) => n.split(' ')[1]!} /></div></section>}
      </div>}
      <section className="section" aria-label="Mesures notées"><h2>Mesures notées</h2>
        {!pleines.length ? <Vide>Rien de noté pour le moment.</Vide> : <ul className="carte">{pleines.slice(0, combien).map((m) => <li key={m.id}><button type="button" className="fiche" onClick={() => noter(m.champs.jour, m)}><span className="tuile"><Icone nom={m.champs.poidsG == null && m.champs.sommeilMin != null ? 'sommeil' : 'corps'} /></span><span><strong>{jourLong(m.champs.jour)}</strong><span className="discret">{contenu(m.champs)}</span></span></button></li>)}</ul>}
        {pleines.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 40)}>Voir plus</button>}
      </section>
      {rendu}
    </main>
  );
}
