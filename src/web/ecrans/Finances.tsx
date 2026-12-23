import { useState } from 'react';
import { decalerMois, echeances, effet, etatCoffre, idReglement, situation, type Echeance } from '../../partage/finances.ts';
import { dateDe, decaler, jourDe } from '../../partage/salat.ts';
import type { Coffre, Enveloppe, Mouvement, Recurrent, Solde, TypeFiche } from '../../partage/types-fiches.ts';
import { Annulable, Boite, ErreurSaisie, euros, nombre, texte, useEnvoi, visibles, type F } from '../composants.tsx';
import { saisir, useFiches } from '../etat.ts';
import { Entete } from '../decor.tsx';
import { Courbe, Repartition } from '../graphiques.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import { nomDon } from './finances/Dons.tsx';

const SENS: Record<Mouvement['sens'], string> = { depense: 'Dépense', revenu: 'Revenu', epargne: 'Mise de côté', retrait: "Retrait d'épargne", remboursement: 'Remboursement' };
const GENRES: Record<Recurrent['genre'], string> = { charge: 'Charge fixe', abonnement: 'Abonnement', facture: 'Facture', revenu: 'Revenu attendu' };
const FREQUENCES: Record<Recurrent['frequence'], string> = { mensuel: 'Chaque mois', trimestriel: 'Tous les trois mois', annuel: 'Chaque année', unique: 'Une seule fois' };
const ICONES_SENS: Record<Mouvement['sens'], NomIcone> = { depense: 'finances', revenu: 'pieces', epargne: 'epargne', retrait: 'epargne', remboursement: 'dette' };
const jourCourt = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const connu = (c: number | null | undefined) => (c == null ? 'Non renseigné' : euros(c));
const enTexte = (c: number | null | undefined) => (c == null ? '' : (c / 100).toFixed(2).replace(/\.00$/, '').replace('.', ','));
const maintenant = () => new Date().toISOString();

/** Vide : non renseigné. Au centime près, sans arrondi silencieux. */
function centimes(d: FormData, k: string): number | null {
  const n = nombre(d, k);
  if (n === null) return null;
  const c = Math.round(n * 100);
  if (Math.abs(c - n * 100) > 1e-6) throw new ErreurSaisie('Un montant a trop de décimales. Exemple attendu : 12,50');
  return c;
}
function positif(d: FormData, k: string): number {
  const c = centimes(d, k);
  if (!c) throw new ErreurSaisie('Indiquez un montant supérieur à zéro.');
  return c;
}

export function useFinances() {
  const m = useFiches('mouvement'), r = useFiches('recurrent'), e = useFiches('enveloppe'), s = useFiches('solde'), c = useFiches('coffre');
  if (!m || !r || !e || !s || !c) return null;
  const parNom = <T extends { nom: string }>(l: F<T>[]) => l.sort((a, b) => a.champs.nom.localeCompare(b.champs.nom, 'fr'));
  return { mouvements: visibles<Mouvement>(m), recurrents: visibles<Recurrent>(r), enveloppes: parNom(visibles<Enveloppe>(e)), soldes: visibles<Solde>(s), coffres: parNom(visibles<Coffre>(c)), corbeille: new Set(m.filter((x) => x.supprimee).map((x) => x.id)) };
}
type Tout = NonNullable<ReturnType<typeof useFinances>>;

type Ouvert =
  | { quoi: 'mouvement'; fiche?: F<Mouvement>; echeance?: Echeance; coffre?: F<Coffre> }
  | { quoi: 'recurrent'; fiche?: F<Recurrent> } | { quoi: 'enveloppe'; fiche?: F<Enveloppe> } | { quoi: 'coffre'; fiche?: F<Coffre> } | { quoi: 'solde' };

export function Finances({ saisieRapide }: { saisieRapide: boolean }) {
  const tout = useFinances();
  const [ouvert, setOuvert] = useState<Ouvert | null>(saisieRapide ? { quoi: 'mouvement' } : null);
  const [efface, setEfface] = useState<{ type: TypeFiche; id: string; texte: string } | null>(null);
  const actuel = jourDe(new Date()).slice(0, 7);
  const [mois, setMois] = useState(actuel);
  if (!tout) return null;

  const s = situation(tout, mois);
  const liste = echeances(tout.recurrents, tout.mouvements, mois);
  const oubliees = mois === actuel ? echeances(tout.recurrents, tout.mouvements, decalerMois(actuel, -1)).filter((e) => !e.reglee).length : 0;
  const ceMois = mois === actuel;
  const fermer = () => { setOuvert(null); if (location.hash !== '#/finances') history.replaceState(null, '', '#/finances'); };
  const supprimer = (type: TypeFiche, id: string, t: string) => { void saisir(type, id, 'supprimer'); fermer(); setEfface({ type, id, texte: t }); };
  const regler = (e: Echeance) => {
    const c = e.recurrent.champs.montantCentimes;
    if (c == null) return setOuvert({ quoi: 'mouvement', echeance: e });
    void enregistrerReglement(e, c, jourDe(new Date()), tout.corbeille);
  };
  const historique = [...s.duMois].sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe));
  const parJour = [...new Set(historique.map((m) => m.champs.jour))];
  const sorties = s.duMois.filter((m) => m.champs.sens === 'depense' || m.champs.sens === 'remboursement');
  const finMois = decaler(`${decalerMois(mois, 1)}-01`, -1), dernier = ceMois ? jourDe(new Date()) : finMois, etendue = Math.max(1, Number(finMois.slice(8)) - 1);
  let cumul = 0;
  const rythme = Array.from({ length: Number(dernier.slice(8)) }, (_, i) => decaler(`${mois}-01`, i)).map((j, i) => { cumul += sorties.filter((m) => m.champs.jour === j).reduce((t, m) => t + m.champs.montantCentimes, 0); return { nom: jourCourt(j), valeur: cumul, x: i / etendue }; });
  const nomMois = dateDe(`${mois}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <main className="page">
      <Entete plein teinte="finances" icone="finances" titre="Finances" actions={<>
        <button type="button" className="bouton principal" onClick={() => setOuvert({ quoi: 'mouvement' })}><Icone nom="plus" />Ajouter une dépense ou un revenu</button>
        {ceMois && <button type="button" className="bouton" onClick={() => setOuvert({ quoi: 'solde' })}>Indiquer mon solde</button>}
      </>}>
        <div className="ligne jour mois-actif">
          <h2>{nomMois[0]!.toUpperCase() + nomMois.slice(1)}</h2>
          <button type="button" className="rond" aria-label="Mois précédent" onClick={() => setMois(decalerMois(mois, -1))}><Icone nom="avant" /></button>
          <button type="button" className="rond" aria-label="Mois suivant" onClick={() => setMois(decalerMois(mois, 1))}><Icone nom="apres" /></button>
        </div>
        {ceMois ? (
          <section className="solde" aria-label="Disponible">
            <p>Disponible</p>
            <p className="chiffre grand">{s.disponible === null ? <span className="attente">Non renseigné</span> : euros(s.disponible)}</p>
            <p>{s.disponible === null ? "Indiquez le solde de votre compte, ou notez un revenu ce mois-ci."
              : `${s.solde !== null ? 'Votre solde' : 'Vos revenus notés, moins vos sorties'}, moins ce qui est prévu et réservé.`}
              {s.disponible !== null && s.prevu.inconnus > 0 && ` Sans compter ${s.prevu.inconnus > 1 ? `${s.prevu.inconnus} échéances` : 'une échéance'} au montant inconnu.`}</p>
          </section>
        ) : <section className="solde" aria-label="Dépensé ce mois-là"><p>Dépensé</p><p className="chiffre grand">{s.depense === null ? <span className="attente">Rien de noté</span> : euros(s.depense)}</p></section>}
      </Entete>

      <dl className="chiffres">
        {ceMois && <Chiffre nom="Solde réel" valeur={s.solde === null ? null : euros(s.solde)} detail={s.releve ? `Relevé le ${jourCourt(s.releve.jour)}, plus vos saisies depuis` : 'Aucun solde relevé'} />}
        <Chiffre nom="Prévu" valeur={s.prevu.nombre ? euros(s.prevu.montant) : null} sans="Rien à payer" detail={s.prevu.inconnus ? `Dont ${s.prevu.inconnus} au montant inconnu` : 'Échéances pas encore réglées'} />
        {ceMois && <Chiffre nom="Réservé" valeur={s.enveloppes.some((e) => e.reste !== null) ? euros(s.reserve) : null} sans="Rien de réservé" detail="Reste de vos enveloppes" />}
        <Chiffre nom="Dépensé" valeur={s.depense === null ? null : euros(s.depense)} sans="Aucune dépense notée" detail="Dépenses et remboursements" />
        <Chiffre nom="Revenus reçus" valeur={s.revenus === null ? null : euros(s.revenus)} sans="Aucun revenu noté" detail={s.attendu.nombre ? `Encore attendu : ${s.attendu.inconnus === s.attendu.nombre ? 'montant inconnu' : euros(s.attendu.montant)}` : 'Notés ce mois-ci'} />
      </dl>

      {(cumul > 0 && rythme.length > 1 || ceMois && s.disponible !== null && s.disponible > 0 && s.prevu.montant + s.reserve > 0) && <div className="colonnes moities">
        {cumul > 0 && rythme.length > 1 && <div className="carte"><Courbe key={mois} zero titre="Dépenses cumulées" points={rythme} dire={(c) => euros(c).replace(',00', '')} /></div>}
        {ceMois && s.disponible !== null && s.disponible > 0 && s.prevu.montant + s.reserve > 0 && <div className="carte"><Repartition titre={s.solde !== null ? 'Ce que devient votre solde' : 'Ce que deviennent vos revenus'} dire={euros} parts={[{ nom: 'Prévu', valeur: s.prevu.montant, serie: 1 }, { nom: 'Libre', valeur: s.disponible, serie: 2 }, { nom: 'Réservé', valeur: s.reserve, serie: 3 }]} /></div>}
      </div>}

      <div className="colonnes moities">
      <section className="section" aria-label="Échéances">
        <div className="ligne"><h2>Échéances</h2><button type="button" className="bouton" onClick={() => setOuvert({ quoi: 'recurrent' })}>Ajouter</button></div>
        {oubliees > 0 && <button type="button" className="bouton" onClick={() => setMois(decalerMois(actuel, -1))}>{oubliees > 1 ? `${oubliees} échéances` : 'Une échéance'} du mois dernier sans règlement noté</button>}
        {!liste.length ? <p className="discret">Loyer, assurance, téléphone, factures ou salaire : ajoutez-les une fois, Siloto les replace chaque mois.</p> : (
          <ul className="carte echeancier">{liste.map((e) => {
            const c = e.recurrent.champs, revenu = c.genre === 'revenu';
            return (
              <li key={e.recurrent.id} className="ligne" aria-label={c.nom}>
                <span className={`jour-bloc${!e.reglee && e.jour < jourDe(new Date()) ? ' passe' : ''}`} aria-hidden="true"><strong>{Number(e.jour.slice(8))}</strong>{dateDe(e.jour).toLocaleDateString('fr-FR', { month: 'short' })}</span>
                <button type="button" className="fiche" onClick={() => setOuvert({ quoi: 'recurrent', fiche: e.recurrent })}><span><strong>{c.nom}</strong><span className="discret">{jourCourt(e.jour)}, {e.reglee ? euros(e.reglee.champs.montantCentimes) : c.montantCentimes == null ? 'montant inconnu' : euros(c.montantCentimes)}</span></span></button>
                {e.reglee ? <span className="fait"><Icone nom="coche" taille={18} />{revenu ? 'Reçu' : 'Payée'}</span>
                  : <button type="button" className="bouton" onClick={() => regler(e)}>{revenu ? 'Noter reçu' : 'Noter payée'}</button>}
              </li>
            );
          })}</ul>
        )}
      </section>

      <section className="section" aria-label="Enveloppes">
        <div className="ligne"><h2>Enveloppes</h2><button type="button" className="bouton" onClick={() => setOuvert({ quoi: 'enveloppe' })}>Ajouter</button></div>
        {!s.enveloppes.length && <p className="discret">Courses, sorties, essence : fixez un budget par mois et suivez ce qu'il reste.</p>}
        <div className="grille">{s.enveloppes.map((e) => (
          <button type="button" key={e.id} className={`carte enveloppe${e.reste !== null && e.reste < 0 ? ' au-dela' : ''}`} onClick={() => setOuvert({ quoi: 'enveloppe', fiche: e })}>
            <span className="ligne"><strong>{e.champs.nom}</strong>{e.reste !== null && <span className="montant">{Math.round((e.depense / e.champs.budgetCentimes!) * 100)} %</span>}</span>
            {e.reste === null ? <span className="discret">{euros(e.depense)} dépensés, budget non renseigné</span> : <>
              <progress max={e.champs.budgetCentimes!} value={Math.min(e.depense, e.champs.budgetCentimes!)} aria-label={`Part dépensée, ${e.champs.nom}`} />
              <span className="discret">{e.reste >= 0 ? `Reste ${euros(e.reste)} sur ${euros(e.champs.budgetCentimes!)}` : `${euros(-e.reste)} au-delà des ${euros(e.champs.budgetCentimes!)} prévus`}</span></>}
          </button>
        ))}</div>
      </section>

      </div>
      <section className="section" aria-label="Épargne et dettes">
        <div className="ligne"><h2>Épargne et dettes</h2><button type="button" className="bouton" onClick={() => setOuvert({ quoi: 'coffre' })}>Ajouter</button></div>
        {!tout.coffres.length && <p className="discret">Suivez un projet d'épargne ou ce qu'il reste à rembourser.</p>}
        <div className="grille">{tout.coffres.map((c) => {
          const etat = etatCoffre(c, tout.mouvements), but = c.champs.objectifCentimes, epargne = c.champs.genre === 'epargne';
          return (
            <article className={`carte${epargne ? ' teinte' : ''}`} key={c.id} aria-label={c.champs.nom}>
              <button type="button" className="fiche" onClick={() => setOuvert({ quoi: 'coffre', fiche: c })}><span className="tuile"><Icone nom={epargne ? 'epargne' : 'dette'} /></span><span><strong>{c.champs.nom}</strong><span className="discret">{epargne ? 'Épargne' : 'Dette, reste à rembourser'}</span></span></button>
              <p className="chiffre">{connu(etat.montant)}</p>
              {epargne && but != null && <><progress max={but} value={Math.min(Math.max(0, etat.montant ?? 0), but)} aria-label={`Progression, ${c.champs.nom}`} /><p className="discret">Objectif : {euros(but)}</p></>}
              {epargne && c.champs.departCentimes == null && <p className="discret">Somme de départ non renseignée</p>}
              {!epargne && etat.verse > 0 && <p className="discret">Déjà remboursé dans Siloto : {euros(etat.verse)}</p>}
              <button type="button" className="bouton" onClick={() => setOuvert({ quoi: 'mouvement', coffre: c })}>{epargne ? 'Mettre de côté ou retirer' : 'Noter un remboursement'}</button>
            </article>
          );
        })}</div>
      </section>

      <section className="section" aria-label="Dons et zakat">
        <h2>Dons et zakat</h2>
        <div className="carte"><a className="fiche" href="#/finances/dons"><span className="tuile"><Icone nom="don" /></span><span><strong>Vos dons et le calcul de la zakat</strong><span className="discret">Un don compte aussi comme une dépense</span></span><Icone nom="apres" /></a></div>
      </section>

      <section className="section" aria-label="Historique">
        <h2>Historique du mois</h2>
        {!historique.length ? <p className="discret">Rien de noté pour ce mois.</p> : (
          <div className="journal">{parJour.map((j) => <div key={j}><h3>{dateDe(j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</h3><ul className="carte">{historique.filter((m) => m.champs.jour === j).map((m) => {
            const lie = tout.recurrents.find((r) => r.id === m.champs.recurrentId)?.champs.nom ?? tout.coffres.find((c) => c.id === m.champs.coffreId)?.champs.nom;
            const env = tout.enveloppes.find((e) => e.id === m.champs.enveloppeId)?.champs.nom;
            return <li key={m.id}><button type="button" className="fiche" onClick={() => setOuvert({ quoi: 'mouvement', fiche: m })}>
              <span className="tuile"><Icone nom={m.champs.don ? 'don' : m.champs.recurrentId ? 'facture' : ICONES_SENS[m.champs.sens]} /></span>
              <span><strong>{m.champs.libelle || lie || env || nomDon(m.champs.don) || SENS[m.champs.sens]}</strong><span className="discret">{env ?? SENS[m.champs.sens]}</span></span>
              <span className={`montant${effet(m.champs) > 0 ? ' entree' : ''}`}>{effet(m.champs) > 0 ? '+ ' : '− '}{euros(m.champs.montantCentimes)}</span></button></li>;
          })}</ul></div>)}</div>
        )}
      </section>

      {ouvert?.quoi === 'mouvement' && <SaisieMouvement {...ouvert} tout={tout} fermer={fermer} supprimer={(id) => supprimer('mouvement', id, 'Mouvement supprimé')} />}
      {ouvert?.quoi === 'recurrent' && <SaisieRecurrent fiche={ouvert.fiche} fermer={fermer} supprimer={(id) => supprimer('recurrent', id, 'Échéance supprimée')} />}
      {ouvert?.quoi === 'enveloppe' && <SaisieEnveloppe fiche={ouvert.fiche} fermer={fermer} supprimer={(id) => supprimer('enveloppe', id, 'Enveloppe supprimée')} />}
      {ouvert?.quoi === 'coffre' && <SaisieCoffre fiche={ouvert.fiche} fermer={fermer} supprimer={(id) => supprimer('coffre', id, 'Suivi supprimé')} />}
      {ouvert?.quoi === 'solde' && <SaisieSolde fermer={fermer} />}
      {efface && <Annulable key={efface.id} texte={efface.texte} annuler={() => void saisir(efface.type, efface.id, 'restaurer')} fin={() => setEfface(null)} />}
    </main>
  );
}

function Chiffre({ nom, valeur, sans = 'Non renseigné', detail }: { nom: string; valeur: string | null; sans?: string; detail: string }) {
  return <div><dt>{nom}</dt><dd className={valeur === null ? 'rien' : 'chiffre'}>{valeur ?? sans}</dd><dd className="discret">{detail}</dd></div>;
}

async function enregistrerReglement(e: Echeance, montantCentimes: number, jour: string, corbeille: Set<string>) {
  const id = idReglement(e.recurrent.id, e.jour);
  if (corbeille.has(id)) await saisir('mouvement', id, 'restaurer');
  await saisir('mouvement', id, 'modifier', { sens: e.recurrent.champs.genre === 'revenu' ? 'revenu' : 'depense', montantCentimes, jour, recurrentId: e.recurrent.id, echeance: e.jour, creeLe: maintenant() });
}

const Bas = ({ supprimer }: { supprimer?: () => void }) => (
  <div className="actions"><button className="bouton principal">Enregistrer</button>{supprimer && <button type="button" className="bouton" onClick={supprimer}><Icone nom="corbeille" />Supprimer</button>}</div>
);
const Montant = ({ nom = 'montant', titre, valeur, requis }: { nom?: string; titre: string; valeur?: number | null; requis?: boolean }) => (
  <label>{titre}<input name={nom} inputMode="decimal" autoComplete="off" required={requis} defaultValue={enTexte(valeur)} /></label>
);

function SaisieMouvement({ fiche, echeance, coffre, tout, fermer, supprimer }: { fiche?: F<Mouvement>; echeance?: Echeance; coffre?: F<Coffre>; tout: Tout; fermer: () => void; supprimer: (id: string) => void }) {
  const m = fiche?.champs;
  const duCoffre = coffre ?? tout.coffres.find((c) => c.id === m?.coffreId);
  const choix: Mouvement['sens'][] = duCoffre ? (duCoffre.champs.genre === 'epargne' ? ['epargne', 'retrait'] : ['remboursement']) : m && !['depense', 'revenu'].includes(m.sens) ? [m.sens] : ['depense', 'revenu'];
  const [sens, setSens] = useState<Mouvement['sens']>(m?.sens ?? choix[0]!);
  const aujourdhui = jourDe(new Date());
  const { envoi, erreur } = useEnvoi(async (d) => {
    const montantCentimes = positif(d, 'montant'), jour = String(d.get('jour'));
    if (jour > aujourdhui) throw new ErreurSaisie('Cette date est à venir. Ajoutez plutôt une échéance.');
    if (echeance) return enregistrerReglement(echeance, montantCentimes, jour, tout.corbeille);
    await saisir('mouvement', fiche?.id ?? crypto.randomUUID(), 'modifier', {
      sens, montantCentimes, jour, libelle: texte(d, 'libelle'), enveloppeId: sens === 'depense' ? texte(d, 'enveloppe') : null,
      ...(fiche ? {} : { coffreId: coffre?.id ?? null, creeLe: maintenant() }),
    });
  }, fermer);
  return (
    <Boite titre={echeance?.recurrent.champs.nom ?? duCoffre?.champs.nom ?? (fiche ? SENS[m!.sens] : 'Nouveau mouvement')} fermer={fermer}>
      <form onSubmit={envoi}>
        {!echeance && !m?.recurrentId && choix.length > 1 && <div className="filtres" role="group" aria-label="Sens">{choix.map((x) => <button key={x} type="button" className="bouton" aria-pressed={sens === x} onClick={() => setSens(x)}>{SENS[x]}</button>)}</div>}
        <Montant titre="Montant en euros" valeur={m?.montantCentimes} requis />
        {!echeance && <label>Libellé<input name="libelle" maxLength={200} placeholder="Facultatif" defaultValue={m?.libelle ?? ''} /></label>}
        {!echeance && !m?.recurrentId && sens === 'depense' && tout.enveloppes.length > 0 && <label>Enveloppe<select name="enveloppe" defaultValue={m?.enveloppeId ?? ''}><option value="">Aucune</option>{tout.enveloppes.map((e) => <option key={e.id} value={e.id}>{e.champs.nom}</option>)}</select></label>}
        <label>Date<input name="jour" type="date" required max={aujourdhui} defaultValue={m?.jour ?? aujourdhui} /></label>
        {erreur}
        <Bas supprimer={fiche && (() => supprimer(fiche.id))} />
      </form>
    </Boite>
  );
}

function SaisieRecurrent({ fiche, fermer, supprimer }: { fiche?: F<Recurrent>; fermer: () => void; supprimer: (id: string) => void }) {
  const r = fiche?.champs;
  const { envoi, erreur } = useEnvoi(async (d) => {
    const c = centimes(d, 'montant'), fin = texte(d, 'fin');
    if (c === 0) throw new ErreurSaisie('Laissez le montant vide s’il est inconnu.');
    if (fin && fin < String(d.get('debut'))) throw new ErreurSaisie('La fin doit venir après la première échéance.');
    await saisir('recurrent', fiche?.id ?? crypto.randomUUID(), 'modifier', { nom: texte(d, 'nom'), genre: d.get('genre'), montantCentimes: c, debut: d.get('debut'), frequence: d.get('frequence'), fin, ...(fiche ? {} : { creeLe: maintenant() }) });
  }, fermer);
  return (
    <Boite titre={fiche ? 'Échéance' : 'Nouvelle échéance'} fermer={fermer}>
      <form onSubmit={envoi}>
        <label>Nom<input name="nom" required maxLength={100} defaultValue={r?.nom} /></label>
        <label>Type<select name="genre" defaultValue={r?.genre ?? 'charge'}>{Object.entries(GENRES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <Montant titre="Montant en euros" valeur={r?.montantCentimes} />
        <p className="discret">Laissez vide si vous ne le connaissez pas encore.</p>
        <label>Première échéance à suivre<input name="debut" type="date" required defaultValue={r?.debut ?? jourDe(new Date())} /></label>
        <label>Répétition<select name="frequence" defaultValue={r?.frequence ?? 'mensuel'}>{Object.entries(FREQUENCES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <label>Dernier jour<input name="fin" type="date" defaultValue={r?.fin ?? ''} /></label>
        <p className="discret">Facultatif. Pour un abonnement résilié, indiquez la date de fin plutôt que de le supprimer.</p>
        {erreur}
        <Bas supprimer={fiche && (() => supprimer(fiche.id))} />
      </form>
    </Boite>
  );
}

function SaisieEnveloppe({ fiche, fermer, supprimer }: { fiche?: F<Enveloppe>; fermer: () => void; supprimer: (id: string) => void }) {
  const { envoi, erreur } = useEnvoi(async (d) => {
    await saisir('enveloppe', fiche?.id ?? crypto.randomUUID(), 'modifier', { nom: texte(d, 'nom'), budgetCentimes: centimes(d, 'montant') || null, ...(fiche ? {} : { creeLe: maintenant() }) });
  }, fermer);
  return (
    <Boite titre={fiche ? 'Enveloppe' : 'Nouvelle enveloppe'} fermer={fermer}>
      <form onSubmit={envoi}>
        <label>Nom<input name="nom" required maxLength={100} defaultValue={fiche?.champs.nom} /></label>
        <Montant titre="Budget par mois, en euros" valeur={fiche?.champs.budgetCentimes} />
        <p className="discret">Si vous changez le budget, il change aussi dans les mois passés.</p>
        {erreur}
        <Bas supprimer={fiche && (() => supprimer(fiche.id))} />
      </form>
    </Boite>
  );
}

function SaisieCoffre({ fiche, fermer, supprimer }: { fiche?: F<Coffre>; fermer: () => void; supprimer: (id: string) => void }) {
  const c = fiche?.champs;
  const [genre, setGenre] = useState<Coffre['genre']>(c?.genre ?? 'epargne');
  const { envoi, erreur } = useEnvoi(async (d) => {
    await saisir('coffre', fiche?.id ?? crypto.randomUUID(), 'modifier', { nom: texte(d, 'nom'), genre, departCentimes: centimes(d, 'depart'), objectifCentimes: genre === 'epargne' ? centimes(d, 'objectif') || null : null, ...(fiche ? {} : { creeLe: maintenant() }) });
  }, fermer);
  return (
    <Boite titre={fiche ? fiche.champs.nom : 'Épargne ou dette'} fermer={fermer}>
      <form onSubmit={envoi}>
        {!fiche && <div className="filtres" role="group" aria-label="Type">{([['epargne', 'Épargne'], ['dette', 'Dette']] as const).map(([v, n]) => <button key={v} type="button" className="bouton" aria-pressed={genre === v} onClick={() => setGenre(v)}>{n}</button>)}</div>}
        <label>Nom<input name="nom" required maxLength={100} defaultValue={c?.nom} /></label>
        <Montant nom="depart" titre={genre === 'epargne' ? 'Déjà épargné avant Siloto, en euros' : 'Reste à rembourser au départ, en euros'} valeur={c?.departCentimes} />
        {genre === 'epargne' && <Montant nom="objectif" titre="Objectif en euros" valeur={c?.objectifCentimes} />}
        <p className="discret">Les montants sont facultatifs.</p>
        {erreur}
        <Bas supprimer={fiche && (() => supprimer(fiche.id))} />
      </form>
    </Boite>
  );
}

function SaisieSolde({ fermer }: { fermer: () => void }) {
  const { envoi, erreur } = useEnvoi(async (d) => {
    const c = centimes(d, 'montant');
    if (c === null) throw new ErreurSaisie('Indiquez le solde affiché par votre banque.');
    await saisir('solde', crypto.randomUUID(), 'modifier', { montantCentimes: d.get('decouvert') ? -c : c, jour: jourDe(new Date()), creeLe: maintenant() });
  }, fermer);
  return (
    <Boite titre="Solde de mon compte" fermer={fermer}>
      <form onSubmit={envoi}>
        <Montant titre="Solde affiché par votre banque, en euros" requis />
        <label className="case"><input type="checkbox" name="decouvert" />Le compte est à découvert</label>
        <p className="discret">Siloto ne se connecte pas à votre banque. Vos prochaines saisies feront évoluer ce solde, et vous pourrez le corriger à tout moment.</p>
        {erreur}
        <Bas />
      </form>
    </Boite>
  );
}
