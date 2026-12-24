import { useRef, useState } from 'react';
import { jourDe } from '../../../partage/salat.ts';
import { echeances, estVelo, kilometrage } from '../../../partage/sport.ts';
import type { Entretien, PlanEntretien, Velo } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, euros, nombre, texte, useEnvoi, type F } from '../../composants.tsx';
import { Vide } from '../../decor.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { LigneActivite } from './Activites.tsx';
import { enSaisie, km, NOMS_SPORT, pluriel, quand, Reste, type Donnees, type Ouvrir } from './commun.tsx';
import { reduirePhoto } from './fichiers.ts';

const metres = (x: number | null) => (x === null ? null : Math.round(x * 1000));

const Photo = ({ v }: { v: Velo }) => (v.photo ? <img className="photo-s" src={v.photo} alt="" /> : <span className="photo-s sans"><Icone nom="sport" taille={34} /></span>);

/** Pour un vélo d'avant, dont le type manque. La personne le dit elle-même ; rien d'autre ne change sur sa fiche ni sur ses sorties. */
function ChoixGenre({ v }: { v: F<Velo> }) {
  if (v.champs.genre) return null;
  return <div className="genre-s" role="group" aria-label={`Type de ${v.champs.nom}`}><span>Quel type de vélo ?</span>{(['vtt', 'veloRoute'] as const).map((g) => <button key={g} type="button" className="bouton" onClick={() => void saisir('velo', v.id, 'modifier', { genre: g })}><Icone nom={g} taille={20} />{NOMS_SPORT[g]}</button>)}</div>;
}

export function LigneVelo({ v, d }: { v: F<Velo>; d: Donnees }) {
  const k = kilometrage(v, d.activites);
  return (
    <li aria-label={v.champs.nom}><a className="ligne-velo" href={`#/sport/velos/${v.id}`}>
      <Photo v={v.champs} />
      <span className="corps-s"><strong>{v.champs.nom}</strong><span className="jauges">
        <span className="total-s">{k.totalM === null ? 'Non renseigné' : km(k.totalM)}</span><Reste e={echeances(v, d.plans, d.entretiens, k.totalM)[0]} /></span></span>
      <Icone nom="apres" taille={20} />
    </a><ChoixGenre v={v} /></li>
  );
}

export function ListeVelos({ d, ouvrir }: { d: Donnees; ouvrir: Ouvrir }) {
  return (
    <section className="panneau" aria-label="Mes vélos">
      <div className="titre-s"><Icone nom="sport" taille={26} /><h2>Mes vélos</h2><button type="button" className="bouton or-s" onClick={() => ouvrir({ quoi: 'velo' })}><Icone nom="plus" taille={18} />Ajouter un vélo</button></div>
      {d.pret && !d.velos.length ? <Vide>Ajoutez un vélo pour suivre son kilométrage et ses entretiens.</Vide> : <ul>{d.velos.map((v) => <LigneVelo key={v.id} v={v} d={d} />)}</ul>}
    </section>
  );
}

export function FicheVelo({ id, d, ouvrir }: { id: string; d: Donnees; ouvrir: Ouvrir }) {
  const [combien, setCombien] = useState(10), v = d.velos.find((x) => x.id === id);
  if (!v) return d.pret ? <Vide action={<a className="bouton" href="#/sport/velos">Voir mes vélos</a>}>Ce vélo n’est plus dans Siloto.</Vide> : null;
  const c = v.champs, k = kilometrage(v, d.activites), l = echeances(v, d.plans, d.entretiens, k.totalM), sorties = d.activites.filter((a) => a.champs.veloId === v.id && estVelo(a.champs.sport));
  const faits = d.entretiens.filter((e) => e.champs.veloId === v.id).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe));
  const infos: [string, string | null | undefined][] = [
    ['Type', c.genre && NOMS_SPORT[c.genre]], ['Marque', c.marque], ['Modèle', c.modele], ['Date d’achat', c.acheteLe && quand(c.acheteLe)], ['Première utilisation', c.utiliseLe && quand(c.utiliseLe)], ['Kilométrage initial', c.departM == null ? null : km(c.departM)],
  ];
  return (
    <>
      <a className="lien-suite retour-s" href="#/sport/velos"><Icone nom="avant" taille={20} />Mes vélos</a>
      <section className="panneau fiche-velo" aria-label={c.nom}>
        <Photo v={c} />
        <div className="section">
          <div className="titre-s"><h2>{c.nom}</h2><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'velo', fiche: v })}><Icone nom="modifier" taille={18} />Modifier</button></div>
          <p className="total-s grand">{k.totalM === null ? 'Kilométrage non renseigné' : km(k.totalM)}</p>
          <p className="discret">{pluriel(k.sorties, 'sortie')}{k.sansDistance ? `, dont ${k.sansDistance} sans distance` : ''}</p>
          <p><Reste e={l[0]} /></p>
          <ChoixGenre v={v} />
        </div>
        <dl className="infos-s">{infos.map(([n, x]) => <div key={n}><dt>{n}</dt><dd className={x ? undefined : 'discret'}>{x || 'Non renseigné'}</dd></div>)}</dl>
      </section>
      <div className="colonnes moities">
        <section className="panneau" aria-label="Entretiens suivis">
          <div className="titre-s"><Icone nom="outil" taille={24} /><h2>Entretiens suivis</h2><button type="button" className="bouton or-s" onClick={() => ouvrir({ quoi: 'plan', velo: v })}><Icone nom="plus" taille={18} />Régler un entretien</button></div>
          {!l.length ? <Vide>Réglez un entretien tous les tant de kilomètres : Siloto calcule la prochaine échéance.</Vide> : <ul>{l.map((e) => (
            <li key={e.plan.id} aria-label={e.plan.champs.nom} className="plan-s"><button type="button" className="ligne-s" onClick={() => ouvrir({ quoi: 'plan', velo: v, fiche: e.plan })}><span className="corps-s"><strong>{e.plan.champs.nom}</strong><Reste e={e} /><small>Tous les {km(e.plan.champs.intervalleM)}{e.dueM !== null ? `, prochaine échéance à ${km(e.dueM)}` : ''}</small></span><Icone nom="modifier" taille={18} /></button>
              <button type="button" className="bouton" aria-label={`${e.plan.champs.nom} : noter comme fait`} onClick={() => ouvrir({ quoi: 'entretien', velo: v, planId: e.plan.id })}><Icone nom="coche" taille={18} />Fait</button></li>
          ))}</ul>}
        </section>
        <section className="panneau" aria-label="Historique des entretiens">
          <div className="titre-s"><Icone nom="historique" taille={24} /><h2>Historique des entretiens</h2><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'entretien', velo: v })}><Icone nom="plus" taille={18} />Noter un entretien</button></div>
          {!faits.length ? <Vide>Aucun entretien noté.</Vide> : <ul>{faits.map((e) => (
            <li key={e.id}><button type="button" className="ligne-s" onClick={() => ouvrir({ quoi: 'entretien', velo: v, fiche: e })}><span className="corps-s"><strong>{e.champs.quoi}</strong><small>{quand(e.champs.jour)}{e.champs.coutCentimes != null ? `, ${euros(e.champs.coutCentimes)}` : ''}</small></span><span className="mesure-s">{e.champs.compteurM != null ? <strong>{km(e.champs.compteurM)}</strong> : <small>Kilométrage non renseigné</small>}</span><Icone nom="apres" taille={20} /></button></li>
          ))}</ul>}
        </section>
      </div>
      <section className="panneau" aria-label="Sorties de ce vélo">
        <div className="titre-s"><Icone nom="sport" taille={24} /><h2>Sorties de ce vélo</h2></div>
        {!sorties.length ? <Vide>Aucune sortie liée à ce vélo.</Vide> : <ul>{sorties.slice(0, combien).map((a) => <LigneActivite key={a.id} a={a} ouvrir={ouvrir} />)}</ul>}
        {sorties.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 40)}>Voir plus</button>}
      </section>
    </>
  );
}

export function SaisieVelo({ fiche, fermer, supprimer }: { fiche?: F<Velo> | undefined; fermer: () => void; supprimer: (id: string) => void }) {
  const c = fiche?.champs, aujourdhui = jourDe(new Date()), [photo, setPhoto] = useState(c?.photo ?? null), [souci, setSouci] = useState(''), entree = useRef<HTMLInputElement>(null);
  const { envoi, erreur } = useEnvoi(async (d) => {
    await saisir('velo', fiche?.id ?? crypto.randomUUID(), 'modifier', {
      nom: texte(d, 'nom'), genre: texte(d, 'genre'), marque: texte(d, 'marque'), modele: texte(d, 'modele'), acheteLe: texte(d, 'acheteLe'), utiliseLe: texte(d, 'utiliseLe'), departM: metres(nombre(d, 'depart')), photo,
      ...(fiche ? {} : { creeLe: new Date().toISOString() }),
    });
  }, fermer);
  const choisir = async (f: File | undefined) => { if (!f) return; setSouci(''); try { setPhoto(await reduirePhoto(f)); } catch (e) { setSouci(e instanceof Error ? e.message : 'Image illisible.'); } if (entree.current) entree.current.value = ''; };
  return (
    <Boite titre={fiche ? 'Vélo' : 'Nouveau vélo'} fermer={fermer}>
      <form onSubmit={envoi}>
        <label>Nom du vélo<input name="nom" required maxLength={100} defaultValue={c?.nom} /></label>
        <label>Type de vélo<select name="genre" required defaultValue={c?.genre ?? ''}><option value="" disabled>Choisir</option><option value="vtt">VTT</option><option value="veloRoute">Vélo de route</option></select></label>
        <label>Kilomètres déjà parcourus avant Siloto<input name="depart" inputMode="decimal" autoComplete="off" defaultValue={c?.departM == null ? '' : enSaisie(c.departM / 1000)} /></label>
        <p className="discret">Tout le reste est facultatif. Les sorties liées à ce vélo s’ajoutent à ce kilométrage.</p>
        <div className="deux"><label>Marque<input name="marque" maxLength={100} defaultValue={c?.marque ?? ''} /></label><label>Modèle<input name="modele" maxLength={100} defaultValue={c?.modele ?? ''} /></label></div>
        <div className="deux"><label>Date d’achat<input name="acheteLe" type="date" max={aujourdhui} defaultValue={c?.acheteLe ?? ''} /></label><label>Première utilisation<input name="utiliseLe" type="date" max={aujourdhui} defaultValue={c?.utiliseLe ?? ''} /></label></div>
        <label>Photographie<input ref={entree} type="file" accept="image/*" onChange={(e) => void choisir(e.target.files?.[0])} /></label>
        {photo && <div className="apercu-s"><img className="photo-s" src={photo} alt="Photographie du vélo" /><button type="button" className="bouton" onClick={() => setPhoto(null)}>Retirer la photographie</button></div>}
        {souci && <p role="alert" className="alerte">{souci}</p>}
        {erreur}
        <div className="actions"><button className="bouton principal">Enregistrer</button>{fiche && <button type="button" className="bouton" onClick={() => supprimer(fiche.id)}><Icone nom="corbeille" />Supprimer</button>}</div>
      </form>
    </Boite>
  );
}

const TYPES = ['Révision générale', 'Chaîne', 'Freins', 'Pneus'], PERSO = 'autre';

export function SaisiePlan({ velo, fiche, d, fermer, supprimer }: { velo: F<Velo>; fiche?: F<PlanEntretien> | undefined; d: Donnees; fermer: () => void; supprimer: (id: string) => void }) {
  const c = fiche?.champs, k = kilometrage(velo, d.activites).totalM ?? 0;
  const [genre, setGenre] = useState(c ? (TYPES.includes(c.nom) ? c.nom : PERSO) : ''), [tous, setTous] = useState(enSaisie(c && c.intervalleM / 1000)), [dernier, setDernier] = useState(enSaisie(c?.departM == null ? null : c.departM / 1000));
  const lire = (t: string) => { const n = Number(t.replace(/\s/g, '').replace(',', '.')); return t.trim() && Number.isFinite(n) && n >= 0 ? n * 1000 : null; };
  const essai: F<PlanEntretien> = { id: fiche?.id ?? 'essai', champs: { veloId: velo.id, nom: 'x', intervalleM: lire(tous) ?? 0, departM: lire(dernier), creeLe: '' } }, e = essai.champs.intervalleM ? echeances(velo, [essai], d.entretiens, k)[0] : undefined;
  const { envoi, erreur } = useEnvoi(async (f) => {
    const n = nombre(f, 'intervalle'), nom = genre === PERSO ? texte(f, 'nom') : genre;
    if (n === null || n < 1 || n > 100_000) throw new ErreurSaisie('Indiquez un intervalle entre 1 et 100 000 km.');
    if (!nom) throw new ErreurSaisie('Indiquez le nom de l’entretien.');
    if (d.plans.some((p) => p.id !== fiche?.id && p.champs.veloId === velo.id && p.champs.nom.toLowerCase() === nom.toLowerCase())) throw new ErreurSaisie('Cet entretien est déjà suivi pour ce vélo.');
    await saisir('planEntretien', fiche?.id ?? crypto.randomUUID(), 'modifier', { veloId: velo.id, nom, intervalleM: metres(n), departM: metres(nombre(f, 'dernier')), ...(fiche ? {} : { creeLe: new Date().toISOString() }) });
  }, fermer);
  return (
    <Boite titre={`Entretien suivi, ${velo.champs.nom}`} fermer={fermer}>
      <form onSubmit={envoi}>
        <label>Type d’entretien<select required value={genre} onChange={(x) => setGenre(x.target.value)}><option value="" disabled>Choisir</option>{TYPES.map((t) => <option key={t}>{t}</option>)}<option value={PERSO}>Autre opération</option></select></label>
        {genre === PERSO && <label>Nom de l’opération<input name="nom" required maxLength={100} defaultValue={c && !TYPES.includes(c.nom) ? c.nom : ''} /></label>}
        <label>Tous les (km)<input name="intervalle" inputMode="decimal" required autoComplete="off" value={tous} onChange={(x) => setTous(x.target.value)} /></label>
        <label>Kilométrage du vélo au dernier entretien, avant Siloto<input name="dernier" inputMode="decimal" autoComplete="off" value={dernier} onChange={(x) => setDernier(x.target.value)} /></label>
        <p className="discret">Facultatif. Vide, l’intervalle est compté depuis le kilomètre 0 du vélo. Un entretien noté dans l’historique prend ensuite le relais.</p>
        {e && e.dueM !== null && <p role="status">Prochaine échéance à {km(e.dueM)}. <Reste e={e} /></p>}
        {erreur}
        <div className="actions"><button className="bouton principal">Enregistrer</button>{fiche && <button type="button" className="bouton" onClick={() => supprimer(fiche.id)}><Icone nom="corbeille" />Ne plus suivre</button>}</div>
      </form>
    </Boite>
  );
}

export function SaisieEntretien({ velo, fiche, planId, d, fermer, supprimer }: { velo: F<Velo>; fiche?: F<Entretien> | undefined; planId?: string | undefined; d: Donnees; fermer: () => void; supprimer: (id: string) => void }) {
  const c = fiche?.champs, plans = d.plans.filter((p) => p.champs.veloId === velo.id), aujourdhui = jourDe(new Date());
  const [plan, setPlan] = useState(plans.some((p) => p.id === (c?.planId ?? planId)) ? (c?.planId ?? planId)! : ''), [jour, setJour] = useState(c?.jour ?? aujourdhui);
  // Proposé d'après les sorties notées jusqu'à ce jour, tant que la personne n'a rien écrit.
  const [compteur, setCompteur] = useState<string | null>(fiche ? enSaisie(c!.compteurM == null ? null : c!.compteurM / 1000) : null);
  const calcule = jour ? kilometrage(velo, d.activites, jour).totalM : null, valeur = compteur ?? enSaisie(calcule === null ? null : Math.round(calcule / 100) / 10);
  const { envoi, erreur } = useEnvoi(async (f) => {
    const cout = nombre(f, 'cout'), km_ = nombre(f, 'compteur'), quoi = plans.find((p) => p.id === plan)?.champs.nom ?? texte(f, 'quoi');
    if (!quoi) throw new ErreurSaisie('Indiquez l’intervention.');
    if (plan && km_ === null) throw new ErreurSaisie('Indiquez le kilométrage du vélo : la prochaine échéance en dépend.');
    const compteurM = compteur === null && calcule !== null ? calcule : c?.compteurM != null && km_ === c.compteurM / 1000 ? c.compteurM : metres(km_);
    await saisir('entretien', fiche?.id ?? crypto.randomUUID(), 'modifier', { veloId: velo.id, jour, quoi, planId: plan || null, compteurM, coutCentimes: cout === null ? null : Math.round(cout * 100), ...(fiche ? {} : { creeLe: new Date().toISOString() }) });
  }, fermer);
  return (
    <Boite titre={`Entretien, ${velo.champs.nom}`} fermer={fermer}>
      <form onSubmit={envoi}>
        {plans.length > 0 && <label>Entretien suivi<select value={plan} onChange={(x) => setPlan(x.target.value)}>{plans.map((p) => <option key={p.id} value={p.id}>{p.champs.nom}</option>)}<option value="">Autre intervention</option></select></label>}
        {!plan && <label>Intervention<input name="quoi" required maxLength={200} placeholder="Chaîne, freins, pneus" defaultValue={c?.quoi ?? ''} /></label>}
        <label>Date<input name="jour" type="date" required max={aujourdhui} value={jour} onChange={(x) => setJour(x.target.value)} /></label>
        <label>Kilométrage du vélo ce jour-là<input name="compteur" inputMode="decimal" autoComplete="off" required={!!plan} value={valeur} onChange={(x) => setCompteur(x.target.value)} /></label>
        {compteur === null && calcule !== null && <p className="discret">Calculé d’après vos sorties jusqu’à cette date. Corrigez-le si besoin.</p>}
        <label>Coût en euros, facultatif<input name="cout" inputMode="decimal" autoComplete="off" defaultValue={enSaisie(c?.coutCentimes == null ? null : c.coutCentimes / 100)} /></label>
        {erreur}
        <div className="actions"><button className="bouton principal">Enregistrer</button>{fiche && <button type="button" className="bouton" onClick={() => supprimer(fiche.id)}><Icone nom="corbeille" />Supprimer</button>}</div>
      </form>
    </Boite>
  );
}
