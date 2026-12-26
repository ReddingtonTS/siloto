import { useState } from 'react';
import { autresMesures } from '../../../partage/archive.ts';
import { jourDe } from '../../../partage/salat.ts';
import { ID_REGLAGE_SPORT, peseeVoisine, poidsInhabituel, suiviPoids } from '../../../partage/sport.ts';
import type { Mesure } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, nombre, texte, useEnvoi, type F } from '../../composants.tsx';
import { style, Vide } from '../../decor.tsx';
import { changer, saisir } from '../../etat.ts';
import { jourLong } from '../../formulaire.tsx';
import { Courbe } from '../../graphiques.tsx';
import { useFeuillets } from '../../feuillets.tsx';
import { Icone } from '../../icones.tsx';
import { enSaisie, kilos, pointsPoids, type Donnees, type Ouvrir, type useEffacer } from './commun.tsx';

/** « 7 kg perdus », depuis la première pesée. */
export const perdus = (g: number) => (g === 0 ? 'Poids stable' : `${kilos(Math.abs(g))} ${g > 0 ? (g >= 2_000 ? 'perdus' : 'perdu') : 'pris'}`);

export function CartePoids({ d, ouvrir }: { d: Donnees; ouvrir: Ouvrir }) {
  const s = suiviPoids(d.mesures, d.objectifG);
  return (
    <section className="carte-s poids-s" aria-label="Mon poids">
      <Icone nom="poids" taille={34} />
      <div><h2><a href="#/sport/poids">Mon poids</a></h2>
        {s ? <><p className="valeur-s">{kilos(s.actuelG)}</p>{s.nombre > 1 && <p className={s.perdusG > 0 ? 'perdus' : undefined}>{perdus(s.perdusG)}</p>}</> : <button type="button" className="petit" onClick={() => ouvrir({ quoi: 'pesee' })}>Noter mon poids</button>}</div>
      <button type="button" className="objectif-s" onClick={() => ouvrir({ quoi: 'objectif' })}>Objectif<strong>{d.objectifG ? kilos(d.objectifG) : 'À définir'}</strong></button>
      {s?.part != null && <span className="progres-s" role="progressbar" aria-label="Progression vers l’objectif" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.part * 100)}><i style={style({ '--p': `${s.part * 100}%` })} /></span>}
    </section>
  );
}

export function EvolutionPoids({ mesures, pret, titre = 'Évolution du poids', detail = false, ajuste = false }: { ajuste?: boolean; mesures: F<Mesure>[]; pret: boolean; titre?: string; detail?: boolean }) {
  return (
    <section className="panneau" aria-label={titre}>
      <div className="titre-s"><Icone nom="poids" taille={26} /><h2>{titre}</h2>{detail && <a className="lien-suite" href="#/sport/poids">Voir le détail<Icone nom="apres" taille={18} /></a>}</div>
      {pret && !mesures.length && <Vide>Aucun poids noté pour le moment.</Vide>}
      {mesures.length === 1 && <><p className="valeur-s">{kilos(mesures[0]!.champs.poidsG!)}</p><p className="discret">Le graphique apparaîtra à partir de deux pesées.</p></>}
      {mesures.length > 1 && <Courbe titre="Évolution" dire={kilos} points={pointsPoids(mesures)} ajuste={ajuste} />}
    </section>
  );
}

export function PagePoids({ d, ouvrir }: { d: Donnees; ouvrir: Ouvrir }) {
  // Tout tient à l'écran : l'historique montre les pesées qui entrent, les autres sont à un appui.
  const l = [...d.mesures].reverse(), f = useFeuillets(l.length, 'Pesées plus récentes', 'Pesées plus anciennes');
  return (
    <>
      <div className="tete-page-s"><CartePoids d={d} ouvrir={ouvrir} /><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'pesee' })}><Icone nom="plus" />Ajouter une pesée</button></div>
      <div className="corps-t">
        <EvolutionPoids mesures={d.mesures} pret={d.pret} ajuste />
        <section className="panneau liste-t" aria-label="Historique des pesées">
          <div className="titre-s"><Icone nom="historique" taille={24} /><h2>Historique<span className="possessif-s"> des pesées</span></h2>{f.commande}</div>
          {d.pret && !l.length && <Vide>Vos pesées apparaîtront ici.</Vide>}
          <ul ref={f.liste} aria-label="Poids notés">{f.vues(l).map((m) => <li key={m.id}><button type="button" className="ligne-s" onClick={() => ouvrir({ quoi: 'pesee', fiche: m })}><span className="corps-s"><strong>{kilos(m.champs.poidsG!)}</strong><small>{jourLong(m.champs.jour)}{m.champs.notePoids ? `, ${m.champs.notePoids}` : ''}</small></span><Icone nom="modifier" taille={18} /></button></li>)}</ul>
        </section>
      </div>
    </>
  );
}

/** Une ancienne fiche peut porter d'autres mesures du jour, archivées : seul son poids est alors retiré. */
export function retirerPesee(m: F<Mesure>, { retirer, effacer }: ReturnType<typeof useEffacer>) {
  if (!autresMesures(m.champs).length) return effacer('mesure', m.id, 'Pesée supprimée');
  const { poidsG, notePoids = null } = m.champs;
  return retirer(m.id, 'Pesée supprimée', () => saisir('mesure', m.id, 'modifier', { poidsG: null, ...(notePoids ? { notePoids: null } : {}) }), () => saisir('mesure', m.id, 'modifier', { poidsG, ...(notePoids ? { notePoids } : {}) }));
}

export function SaisiePesee({ fiche, d, fermer, supprimer }: { fiche?: F<Mesure> | undefined; d: Donnees; fermer: () => void; supprimer: (m: F<Mesure>) => void }) {
  const aujourdhui = jourDe(new Date()), [jour, setJour] = useState(fiche?.champs.jour ?? aujourdhui), [aVerifier, setAVerifier] = useState<number | null>(null);
  const memeJour = d.mesures.filter((m) => m.id !== fiche?.id && m.champs.jour === jour), fixe = !!fiche && autresMesures(fiche.champs).length > 0;
  const { envoi, erreur } = useEnvoi(async (f) => {
    const kg = nombre(f, 'poids');
    if (kg === null || kg < 1 || kg > 500) throw new ErreurSaisie('Indiquez un poids entre 1 et 500 kg.');
    const g = Math.round(kg * 1000), voisine = peseeVoisine(d.mesures, jour, fiche?.id);
    if (g !== fiche?.champs.poidsG && voisine && aVerifier !== g && poidsInhabituel(voisine.champs.poidsG!, g)) {
      setAVerifier(g);
      throw new ErreurSaisie(`Pesée voisine : ${kilos(voisine.champs.poidsG!)}, ${jourLong(voisine.champs.jour)}. Nouvelle valeur : ${kilos(g)}. Vérifiez-la, puis confirmez si elle est exacte.`);
    }
    // Une correction reste sur la même fiche. Une nouvelle pesée a toujours la sienne.
    const note = texte(f, 'note');
    await saisir('mesure', fiche?.id ?? crypto.randomUUID(), 'modifier', { jour, poidsG: g, ...(note === (fiche?.champs.notePoids ?? null) ? {} : { notePoids: note }), ...(fiche ? {} : { noteLe: new Date().toISOString() }) });
  }, fermer);
  return (
    <Boite titre={fiche ? 'Corriger la pesée' : 'Nouvelle pesée'} fermer={fermer}>
      <form onSubmit={envoi} onChange={() => setAVerifier(null)}>
        <label>Poids en kg<input name="poids" inputMode="decimal" required autoComplete="off" defaultValue={enSaisie(fiche && fiche.champs.poidsG! / 1000)} /></label>
        {fixe ? <p className="discret">Pesée du {jourLong(jour)}</p> : <label>Date de la pesée<input name="jour" type="date" required max={aujourdhui} value={jour} onChange={(e) => setJour(e.target.value)} /></label>}
        <label>Commentaire, facultatif<input name="note" maxLength={2000} autoComplete="off" defaultValue={fiche?.champs.notePoids ?? ''} /></label>
        {!fiche && memeJour.length > 0 && <p className="discret" role="status">Déjà noté ce jour : {memeJour.map((m) => kilos(m.champs.poidsG!)).join(', ')}. Cette pesée s’ajoutera sans la remplacer.</p>}
        {erreur}
        <div className="actions"><button className="bouton principal">{aVerifier === null ? 'Enregistrer' : `Confirmer ${kilos(aVerifier)}`}</button>{fiche && <button type="button" className="bouton" onClick={() => supprimer(fiche)}><Icone nom="corbeille" />Supprimer cette pesée</button>}</div>
      </form>
    </Boite>
  );
}

export function SaisieObjectif({ objectifG, fermer }: { objectifG: number | null; fermer: () => void }) {
  const regler = (g: number | null) => changer('reglageSport', ID_REGLAGE_SPORT, () => ({ objectifPoidsG: g }));
  const { envoi, erreur } = useEnvoi(async (f) => {
    const kg = nombre(f, 'objectif');
    if (kg !== null && (kg < 1 || kg > 500)) throw new ErreurSaisie('Indiquez un poids entre 1 et 500 kg.');
    await regler(kg === null ? null : Math.round(kg * 1000));
  }, fermer);
  return (
    <Boite titre="Objectif de poids" fermer={fermer}>
      <form onSubmit={envoi}>
        <label>Objectif en kg<input name="objectif" inputMode="decimal" autoComplete="off" defaultValue={enSaisie(objectifG && objectifG / 1000)} /></label>
        <p className="discret">Facultatif. Laissez vide pour ne pas suivre d’objectif.</p>
        {erreur}
        <div className="actions"><button className="bouton principal">Enregistrer</button></div>
      </form>
    </Boite>
  );
}
