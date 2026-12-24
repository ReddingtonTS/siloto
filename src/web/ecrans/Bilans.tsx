import { useState, type FormEvent } from 'react';
import { de } from '../../partage/agenda.ts';
import { bornes, calculer, PERIODES, pluriel, repartir, voisine, type Periode } from '../../partage/bilans.ts';
import { estDepense, idReglement } from '../../partage/finances.ts';
import { auNet } from '../../partage/remboursements.ts';
import { dateDe, idFixe, jourDe } from '../../partage/salat.ts';
import type { Activite, Bilan, Mouvement } from '../../partage/types-fiches.ts';
import { euros } from '../composants.tsx';
import { saisir, useToutes } from '../etat.ts';
import { jourLong } from '../formulaire.tsx';
import { Barres } from '../graphiques.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import type { Teinte } from '../modules.ts';
import { PaysageBilans } from './bilans/decor.tsx';
import { kilos, km, useBarreDuBas } from './sport/commun.tsx';

const AUCUN = 'Rien de noté';
const enHeures = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
const THEMES: [string, Teinte, NomIcone, string[]][] = [
  ['Spiritualité', 'religion', 'livre', ['Prières', 'À la mosquée', 'Coran', 'Jeûnes', 'Dons']], ['Sport et poids', 'sport', 'sport', ['Sport', 'Sommeil', 'Poids']],
  ['Argent', 'finances', 'finances', ['Dépenses', 'Revenus', 'Mis de côté']], ['Liens', 'famille', 'famille', ['Proches', 'Moments', 'Idées']],
];
const court = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

export function Bilans() {
  const toutes = useToutes(), aujourdhui = jourDe(new Date());
  const [periode, setPeriode] = useState<Periode>('semaine'), [jour, setJour] = useState(aujourdhui);
  useBarreDuBas();
  if (!toutes) return null;
  const { debut, fin } = bornes(periode, jour), b = calculer(toutes, debut, fin, aujourdhui);
  const nom = periode === 'jour' ? jourLong(debut) : periode === 'semaine' ? `Du ${court.format(dateDe(debut))} au ${court.format(dateDe(fin))}` : periode === 'an' ? debut.slice(0, 4) : dateDe(debut).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const id = idReglement(idFixe(3, PERIODES.findIndex(([p]) => p === periode) + 1), debut);
  const notees = b.prieres.faites + b.prieres.rattrapees;
  const lignes: [string, string, string][] = [
    ['Prières', notees ? `${b.prieres.faites} faite${b.prieres.faites > 1 ? 's' : ''}${b.prieres.rattrapees ? `, ${pluriel(b.prieres.rattrapees, 'rattrapée', 'rattrapées')}` : ''}` : AUCUN, b.prieres.sans ? `${pluriel(b.prieres.sans, 'prière non renseignée', 'prières non renseignées')}` : 'Tout est renseigné'],
    ['À la mosquée', b.prieres.mosquee ? pluriel(b.prieres.mosquee, 'prière', 'prières') : AUCUN, 'Déjà comptées dans les prières'],
    ['Sport', b.sport.activites ? (b.sport.distanceM === null ? pluriel(b.sport.activites, 'activité', 'activités') : km(b.sport.distanceM)) : AUCUN, b.sport.activites ? [b.sport.distanceM !== null && pluriel(b.sport.activites, 'activité', 'activités'), b.sport.dureeS !== null && enHeures(Math.round(b.sport.dureeS / 60)), b.sport.sansDistance > 0 && `${b.sport.sansDistance} sans distance`, b.sport.sansDuree > 0 && `${b.sport.sansDuree} sans durée`].filter(Boolean).join(', ') : ''],
    ['Dépenses', b.finances.depense === null ? AUCUN : euros(b.finances.depense), b.finances.rembourse > 0 ? `Coût net, ${euros(b.finances.rembourse)} de remboursements reçus déduits` : 'Dettes remboursées comprises'],
    ['Revenus', b.finances.revenus === null ? AUCUN : euros(b.finances.revenus), ''],
    ['Mis de côté', b.finances.epargne === null ? AUCUN : euros(b.finances.epargne), ''],
    ['Dons', !b.dons.nombre ? AUCUN : b.dons.montant === null ? pluriel(b.dons.nombre, 'don', 'dons') : euros(b.dons.montant), [b.dons.montant !== null && pluriel(b.dons.nombre, 'don', 'dons'), b.dons.sansMontant > 0 && `${b.dons.sansMontant} sans montant`, b.dons.enDepense > 0 && (b.dons.hors > 0 ? `dont ${euros(b.dons.enDepense)} déjà dans les dépenses` : 'déjà dans les dépenses'), b.dons.hors > 0 && !b.dons.enDepense && 'hors des dépenses'].filter(Boolean).join(', ')],
    ['Poids', b.corps.poids ? kilos(b.corps.poids.dernier) : AUCUN, b.corps.poids && b.corps.poids.nombre > 1 ? `${kilos(b.corps.poids.premier)} au début de la période` : ''],
    ['Coran', b.pagesCoran ? `${pluriel(b.pagesCoran, 'page lue', 'pages lues')}` : b.coran ? b.coran.repere : AUCUN, b.pagesCoran ? (b.coran ? `Dernier repère : ${b.coran.repere}` : 'Pages différentes, confirmées dans le lecteur') : b.coran ? 'Dernier repère noté' : ''],
    ['Jeûnes', b.jeunes ? pluriel(b.jeunes, 'jour', 'jours') : AUCUN, ''],
    ['Proches', b.echanges ? pluriel(b.echanges, 'échange', 'échanges') : AUCUN, ''],
    ['Moments', b.moments ? pluriel(b.moments, 'moment réalisé', 'moments réalisés') : AUCUN, ''],
    // Le sommeil et les idées ne se notent plus : leur ligne ne paraît que pour une période qui en contient.
    ...(b.corps.sommeil ? [['Sommeil', `${enHeures(b.corps.sommeil.moyenne)} en moyenne`, `Sur ${pluriel(b.corps.sommeil.nuits, 'nuit notée', 'nuits notées')} parmi ${pluriel(b.jours, 'jour', 'jours')}`] as [string, string, string]] : []),
    ...(b.idees ? [['Idées', pluriel(b.idees, 'idée notée', 'idées notées'), ''] as [string, string, string]] : []),
  ];
  const nommer = (cle: string) => (periode === 'an' ? dateDe(`${cle}-01`).toLocaleDateString('fr-FR', { month: 'long' }) : periode === 'semaine' ? dateDe(cle).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }) : court.format(dateDe(cle)));
  const graphique = (titre: string, teinte: Teinte, l: { champs: { jour: string } }[], valeur: (c: never) => number | null | undefined, dire: (v: number) => string) => {
    if (periode === 'jour') return null;
    const points = repartir(l, valeur, periode, debut, fin).map((p) => ({ nom: nommer(p.cle), valeur: p.valeur }));
    return points.some((p) => p.valeur) ? <div className="panneau" data-m={teinte}><Barres key={titre + debut + periode} titre={titre} points={points} dire={dire} court={periode === 'semaine' ? (n) => n.slice(0, 3) : undefined} /></div> : null;
  };
  const texte = de<Bilan>(toutes, 'bilan').find((x) => x.id === id)?.champs.texte ?? '';
  return (
    <main className="page page-sport page-bilans">
      <header className="entete-fa"><PaysageBilans /><span className="rond-s"><Icone nom="bilan" taille={30} /></span><h1>Bilans</h1><p>Prendre du recul, sans se juger.</p></header>
      <section className="panneau periode-b" aria-label="Période du bilan">
        <div className="choix-b" role="group" aria-label="Période">{PERIODES.map(([p, n]) => <button type="button" key={p} aria-pressed={p === periode} onClick={() => setPeriode(p)}>{n}</button>)}</div>
        <div className="nom-b"><button type="button" className="rond" aria-label="Période précédente" onClick={() => setJour(voisine(periode, debut, -1))}><Icone nom="avant" /></button><h2 aria-live="polite">{nom[0]!.toUpperCase() + nom.slice(1)}</h2><button type="button" className="rond" aria-label="Période suivante" disabled={fin >= aujourdhui} onClick={() => setJour(voisine(periode, debut, 1))}><Icone nom="apres" /></button></div>
        <p className="discret">Seulement ce que vous avez noté. « Rien de noté » ne veut pas dire zéro.</p>
      </section>
      <div className="themes-b">{THEMES.map(([theme, teinte, icone, noms]) => (
        <section key={theme} className="panneau theme-b" data-m={teinte} aria-label={theme}><div className="titre-s"><Icone nom={icone} taille={26} /><h2>{theme}</h2></div>
          <dl>{lignes.filter(([n]) => noms.includes(n)).map(([n, v, d]) => <div key={n}><dt>{n}</dt><dd className={v === AUCUN ? 'rien' : 'chiffre'}>{v}</dd>{d && v !== AUCUN || n === 'Prières' ? <dd className="discret">{d}</dd> : null}</div>)}</dl></section>
      ))}</div>
      {b.habitudes.length > 0 && <section className="panneau" aria-label="Habitudes"><div className="titre-s"><Icone nom="repeter" taille={26} /><h2>Habitudes</h2></div><ul className="habitudes-b">{b.habitudes.map((h) => <li key={h.nom}><span>{h.nom}</span><strong>{h.fois} fois</strong></li>)}</ul></section>}
      <div className="graphiques-b">
        {graphique('Distance parcourue', 'sport', de<Activite>(toutes, 'activite'), (a: Activite) => a.distanceM, km)}
        {graphique('Dépenses', 'finances', auNet(de<Mouvement>(toutes, 'mouvement')), (m: Mouvement) => (estDepense(m) ? m.montantCentimes : null), (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: c % 100 ? 2 : 0 }))}
      </div>
      <Mots key={id} depart={texte ?? ''} enregistrer={(t) => saisir('bilan', id, 'modifier', { periode, debut, texte: t })} />
    </main>
  );
}

function Mots({ depart, enregistrer }: { depart: string; enregistrer: (t: string | null) => Promise<void> }) {
  const [retour, setRetour] = useState('');
  const envoi = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const t = String(new FormData(e.currentTarget).get('texte')).trim() || null; void enregistrer(t).then(() => setRetour('Enregistré.'), () => setRetour('Le texte n’a pas pu être enregistré. Réessayez.')); };
  return (
    <form className="panneau mots-b" onSubmit={envoi} onChange={() => setRetour('')}>
      <label>Vos mots sur cette période<textarea name="texte" rows={4} maxLength={20000} defaultValue={depart} /></label>
      <p className="discret">Facultatif : ce qui a compté, ce que vous voulez garder pour la suite.</p>
      <button className="bouton principal">Enregistrer</button>{retour && <p role="status">{retour}</p>}
    </form>
  );
}
