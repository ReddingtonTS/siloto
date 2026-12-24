import { useState } from 'react';
import { iconeCategorie } from '../../../partage/categories.ts';
import { creditDe, decalerMois, echeances, enPause, etatCoffre, idReglement, reglement, type Echeance } from '../../../partage/finances.ts';
import { decaler } from '../../../partage/salat.ts';
import type { Mouvement, Recurrent } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, euros, texte, useEnvoi, type F } from '../../composants.tsx';
import { changer, saisir } from '../../etat.ts';
import { Icone, type NomIcone } from '../../icones.tsx';
import { Bas, centimes, ChoixCategorie, jourCourt, jourEntier, LigneOperation, lireCategorie, maintenant, Montant, Pastille, plusRecentes, positif, Titre, type Page, type Tout } from './commun.tsx';

const GENRES: Record<Recurrent['genre'], string> = { charge: 'Charge fixe', abonnement: 'Abonnement', facture: 'Facture', revenu: 'Revenu régulier' };
const FREQUENCES: Record<Recurrent['frequence'], string> = { hebdomadaire: 'Chaque semaine', mensuel: 'Chaque mois', bimestriel: 'Tous les deux mois', trimestriel: 'Tous les trois mois', semestriel: 'Tous les six mois', annuel: 'Chaque année', unique: 'Une seule fois' };
const RAPPELS = [[0, 'Le jour même'], [1, 'La veille'], [3, 'Trois jours avant'], [7, 'Une semaine avant'], [14, 'Deux semaines avant'], [30, 'Un mois avant']] as const;

/** Un dessin d'après le nom du crédit, sinon celui des crédits. */
export const iconeCredit = (nom: string): NomIcone => (/voiture|auto|moto|vehicule|véhicule/i.test(nom) ? 'voiture' : /immo|maison|appart|logement/i.test(nom) ? 'maison' : 'dette');
export function iconeEcheance({ id, champs: r }: F<Recurrent>, t: Tout): NomIcone {
  if (creditDe(id, t.coffres)) return iconeCredit(r.nom);
  if (r.genre === 'revenu') return 'finances';
  const i = iconeCategorie(r.categorie ?? r.nom, t.enveloppes);
  return i === 'etiquette' ? 'facture' : i;
}

/** Une échéance confirmée devient une opération, une seule fois : son identifiant vient de l'échéance et du jour. */
export async function enregistrerReglement(e: Echeance, montantCentimes: number, jour: string, t: Tout, plus: Partial<Mouvement> = {}) {
  const id = idReglement(e.recurrent.id, e.jour);
  if (t.corbeille.has(id)) await saisir('mouvement', id, 'restaurer');
  await saisir('mouvement', id, 'modifier', { ...reglement(e.recurrent, t.coffres, t.enveloppes), montantCentimes, jour, recurrentId: e.recurrent.id, echeance: e.jour, banque: null, ...plus, creeLe: maintenant() });
}
const pauses = (l: unknown) => (l ?? []) as NonNullable<Recurrent['pauses']>;
/** Met fin à la suspension en cours, et garde les anciennes. */
export const sansPause = (l: unknown, aujourdhui: string) => pauses(l).flatMap((p) => (p.debut <= aujourdhui && (!p.fin || p.fin >= aujourdhui) ? (p.debut === aujourdhui ? [] : [{ ...p, fin: decaler(aujourdhui, -1) }]) : [p]));
const etat = (e: Echeance, aujourdhui: string) => (e.recurrent.champs.genre === 'revenu' ? (e.reglee ? 'Reçu' : 'Versement habituel') : e.reglee ? 'Payée' : e.jour < aujourdhui ? 'À confirmer' : 'Prévue');

export function LigneEcheance({ e, tout, ouvrir, aujourdhui }: { e: Echeance; tout: Tout; ouvrir: Page['ouvrir']; aujourdhui: string }) {
  const c = e.recurrent.champs, revenu = c.genre === 'revenu', montant = e.reglee?.champs.montantCentimes ?? c.montantCentimes;
  return (
    <li aria-label={c.nom}><button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'echeance', cle: e.recurrent.id, jour: e.jour })}>
      <Pastille icone={iconeEcheance(e.recurrent, tout)} ton={revenu ? 'revenu' : 'or'} />
      <span className="corps-f"><strong>{c.nom}</strong><small className={etat(e, aujourdhui) === 'À confirmer' ? 'a-confirmer' : undefined}>{jourCourt(e.jour)}{e.reglee || e.jour < aujourdhui ? ` · ${etat(e, aujourdhui)}` : ''}</small></span>
      {montant == null ? <span className="somme inconnue">Montant inconnu</span> : <span className="somme" data-ton={revenu ? 'revenu' : 'depense'}>{revenu ? '+ ' : '− '}{euros(montant)}</span>}
    </button></li>
  );
}

/** Ce qui se paie. Les revenus ont leur propre page, et ne sont jamais à confirmer. */
export function Echeances({ tout, mois, aujourdhui, ouvrir }: Page) {
  const suivies = tout.recurrents.filter((r) => r.champs.genre !== 'revenu'), liste = echeances(suivies, tout.mouvements, mois), precedentes = mois === aujourdhui.slice(0, 7) ? echeances(suivies, tout.mouvements, decalerMois(mois, -1)).filter((e) => !e.reglee) : [];
  const attente = liste.filter((e) => !e.reglee), reglees = liste.filter((e) => e.reglee), tri = [...suivies].sort((a, b) => a.champs.nom.localeCompare(b.champs.nom, 'fr'));
  const statut = (r: Recurrent) => (r.fin && r.fin < aujourdhui ? 'Arrêtée' : enPause(r, aujourdhui) ? 'Suspendue' : r.debut > aujourdhui ? `Commence le ${jourCourt(r.debut)}` : FREQUENCES[r.frequence]);
  const bloc = (nom: string, l: Echeance[], aide?: string) => l.length > 0 && <section className="section serre" aria-label={nom}><h2>{nom}</h2>{aide && <p className="note-f">{aide}</p>}<ul className="carte liste-f">{l.map((e) => <LigneEcheance key={e.recurrent.id + e.jour} e={e} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul></section>;
  return (
    <div className="section" role="region" aria-label="Échéances">
      <div className="actions"><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'recurrent' })}><Icone nom="plus" />Ajouter une échéance</button></div>
      <div className="colonnes moities">
        <div className="section">
          {bloc('Du mois dernier, sans règlement noté', precedentes)}
          {bloc('Prévues', attente, 'Rien n’est compté tant que vous n’avez pas confirmé le paiement, ou importé le relevé qui le contient.')}
          {bloc('Confirmées', reglees)}
          {!liste.length && !precedentes.length && <p className="carte rien-f">{suivies.length ? 'Aucune échéance ce mois-ci.' : 'Loyer, factures, abonnements : ajoutez-les une fois, Siloto les prépare chaque mois.'}</p>}
        </div>
        {tri.length > 0 && <section className="section serre" aria-label="Opérations récurrentes"><Titre nom="Toutes vos opérations récurrentes" /><ul className="carte liste-f">{tri.map((r) => <li key={r.id}><button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'recurrent', id: r.id })}><Pastille icone={iconeEcheance(r, tout)} ton={r.champs.genre === 'revenu' ? 'revenu' : 'or'} /><span className="corps-f"><strong>{r.champs.nom}</strong><small>{statut(r.champs)}</small></span><span className={`somme${r.champs.montantCentimes == null ? ' inconnue' : ''}`}>{r.champs.montantCentimes == null ? 'Montant inconnu' : euros(r.champs.montantCentimes)}</span></button></li>)}</ul></section>}
      </div>
    </div>
  );
}

/** Confirmer un paiement prévu, au montant et à la date réels. */
export function BoiteEcheance({ cle, jour, tout, aujourdhui, ouvrir, fermer }: { cle: string; jour: string; tout: Tout; aujourdhui: string; ouvrir: Page['ouvrir']; fermer: () => void }) {
  const e = echeances(tout.recurrents.filter((r) => r.id === cle), tout.mouvements, jour.slice(0, 7)).find((x) => x.jour === jour), c = e?.recurrent.champs, revenu = c?.genre === 'revenu';
  const { envoi, erreur } = useEnvoi(async (d) => {
    const montant = positif(d, 'montant'), le = String(d.get('jour'));
    if (le > aujourdhui) throw new ErreurSaisie('Un paiement se confirme une fois fait. Choisissez une date passée ou aujourd’hui.');
    await enregistrerReglement(e!, montant, le, tout);
  }, fermer);
  if (!e || !c) return null;
  // Le dernier paiement d'un crédit ne dépasse pas ce qu'il reste à rembourser.
  const credit = creditDe(cle, tout.coffres), du = credit ? etatCoffre(credit, tout.mouvements).montant : null, propose = du !== null && c.montantCentimes != null ? Math.min(du, c.montantCentimes) : c.montantCentimes;
  return (
    <Boite titre={c.nom} fermer={fermer}>
      <div className="section">
        <div className="resume-f"><Pastille icone={iconeEcheance(e.recurrent, tout)} ton={revenu ? 'revenu' : 'or'} /><span><strong className="chiffre">{c.montantCentimes == null && !e.reglee ? 'Montant inconnu' : euros(e.reglee?.champs.montantCentimes ?? c.montantCentimes!)}</strong><span className="discret">{etat(e, aujourdhui)}, {jourEntier(e.jour)}</span></span></div>
        {e.reglee ? <button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'operation', fiche: e.reglee! })}>Voir l’opération</button> : (
          <form onSubmit={envoi}>
            <Montant titre={revenu ? 'Montant reçu, en euros' : 'Montant payé, en euros'} valeur={propose} requis />
            <label>Date<input name="jour" type="date" required max={aujourdhui} defaultValue={e.jour < aujourdhui ? e.jour : aujourdhui} /></label>
            {erreur}
            <Bas mot={revenu ? 'Noter ce versement' : 'Confirmer le paiement'} />
          </form>
        )}
        <button type="button" className="bouton discret-b" onClick={() => ouvrir({ quoi: 'recurrent', id: e.recurrent.id })}><Icone nom="modifier" />{credit ? 'Voir le crédit' : revenu ? 'Modifier ce revenu' : 'Modifier l’échéance'}</button>
      </div>
    </Boite>
  );
}

export function BoiteRecurrent({ fiche, genre, tout, aujourdhui, ouvrir, fermer, supprimer }: { fiche?: F<Recurrent> | undefined; genre?: Recurrent['genre'] | undefined; tout: Tout; aujourdhui: string; ouvrir: Page['ouvrir']; fermer: () => void; supprimer: () => void }) {
  const r = fiche?.champs, [type, setType] = useState<Recurrent['genre']>(r?.genre ?? genre ?? 'charge'), [cat, setCat] = useState(r?.categorie ? `c:${r.categorie}` : ''), [libre, setLibre] = useState('');
  const pause = r ? enPause(r, aujourdhui) : false, arretee = !!r?.fin && r.fin < aujourdhui, paiements = tout.mouvements.filter((m) => m.champs.recurrentId === fiche?.id).sort(plusRecentes);
  const { envoi, erreur } = useEnvoi(async (d) => {
    const c = centimes(d, 'montant'), fin = texte(d, 'fin'), rappel = String(d.get('rappel') ?? '');
    if (c === 0) throw new ErreurSaisie('Laissez le montant vide s’il est inconnu.');
    if (fin && fin < String(d.get('debut'))) throw new ErreurSaisie('La fin doit venir après la première échéance.');
    const nom = lireCategorie(cat, libre, tout), categorie = nom.categorie ?? tout.enveloppes.find((e) => e.id === nom.enveloppeId)?.champs.nom ?? null;
    await saisir('recurrent', fiche?.id ?? crypto.randomUUID(), 'modifier', { nom: texte(d, 'nom'), genre: type, montantCentimes: c, debut: d.get('debut'), frequence: d.get('frequence'), fin, categorie: type === 'revenu' ? null : categorie, rappelJours: rappel === '' ? null : Number(rappel), ...(fiche ? {} : { creeLe: maintenant() }) });
  }, fermer);
  const suspendre = () => void changer('recurrent', fiche!.id, (a) => ({ pauses: [...pauses(a.pauses), { debut: aujourdhui, fin: null }] }));
  const reprendre = () => void changer('recurrent', fiche!.id, (a) => ({ pauses: sansPause(a.pauses, aujourdhui) }));
  const arreter = () => void changer('recurrent', fiche!.id, () => ({ fin: decaler(aujourdhui, -1) })).then(fermer);
  return (
    <Boite titre={r ? r.nom : type === 'revenu' ? 'Nouveau revenu régulier' : 'Nouvelle échéance'} fermer={fermer}>
      {r && (pause || arretee) && <p className="avis-f"><Icone nom={pause ? 'pause' : 'info'} />{arretee ? `Arrêtée depuis le ${jourEntier(r.fin!)}.` : 'Suspendue : aucune échéance n’est prévue. Les paiements passés sont conservés.'}</p>}
      <form onSubmit={envoi}>
        <label>Nom<input name="nom" required maxLength={100} placeholder={type === 'revenu' ? 'Salaire' : 'Loyer'} defaultValue={r?.nom} /></label>
        <label>Type<select value={type} onChange={(e) => setType(e.target.value as Recurrent['genre'])}>{Object.entries(GENRES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <Montant titre="Montant en euros" valeur={r?.montantCentimes} />
        <p className="discret">Laissez vide si vous ne le connaissez pas encore.</p>
        {type !== 'revenu' && <ChoixCategorie tout={tout} valeur={cat} changer={setCat} budgets={false} titre="Catégorie" nomLibre={libre} changerNom={setLibre} />}
        <label>Première échéance à suivre<input name="debut" type="date" required defaultValue={r?.debut ?? aujourdhui} /></label>
        <label>Répétition<select name="frequence" defaultValue={r?.frequence ?? 'mensuel'}>{Object.entries(FREQUENCES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <label>Rappel<select name="rappel" defaultValue={r?.rappelJours ?? ''}><option value="">Aucun</option>{RAPPELS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}{r?.rappelJours != null && !RAPPELS.some(([v]) => v === r.rappelJours) && <option value={r.rappelJours}>{r.rappelJours} jours avant</option>}</select></label>
        <p className="discret">Le rappel s’affiche sous la cloche de Siloto. Le téléphone n’envoie rien quand Siloto est fermé.</p>
        <label>Dernier jour<input name="fin" type="date" defaultValue={r?.fin ?? ''} /></label>
        {erreur}
        <Bas supprimer={fiche && supprimer} />
      </form>
      {r && <div className="section suite-budget">
        {!arretee && <div className="actions">{pause ? <button type="button" className="bouton" onClick={reprendre}><Icone nom="lire" />Réactiver</button> : <button type="button" className="bouton" onClick={suspendre}><Icone nom="pause" />Suspendre</button>}<button type="button" className="bouton" onClick={arreter}><Icone nom="fermer" />Arrêter définitivement</button></div>}
        <details className="plus-f"><summary>Paiements confirmés ({paiements.length})</summary>{paiements.length ? <ul className="liste-f">{paiements.map((m) => <LigneOperation key={m.id} f={m} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="discret">Aucun paiement confirmé pour le moment.</p>}</details>
      </div>}
    </Boite>
  );
}
