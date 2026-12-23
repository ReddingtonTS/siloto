import { useState } from 'react';
import { A_CLASSER, categorieDe, plat } from '../../../partage/categories.ts';
import { carnet } from '../../../partage/dons.ts';
import { decalerMois, entre, estDepense } from '../../../partage/finances.ts';
import { finDeMois } from '../../../partage/budgets.ts';
import { dateDe } from '../../../partage/salat.ts';
import type { Coffre, Mouvement } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, euros, texte, useEnvoi, visibles, type F } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { Bas, ChoixCategorie, corriger, jourEntier, LigneOperation, lireCategorie, maintenant, Montant, NATURE, nomMois, nomOperation, Pastille, plusRecentes, positif, type Page, type Tout } from './commun.tsx';

const FILTRES = [['tout', 'Tout'], ['revenus', 'Revenus'], ['depenses', 'Dépenses'], ['epargne', 'Épargne'], ['prets', 'Prêts'], ['dons', 'Dons'], ['autres', 'Virements et remboursements'], ['import', 'Relevé bancaire'], ['classer', A_CLASSER]] as const;
type Filtre = (typeof FILTRES)[number][0];
const GARDE: Record<Filtre, (m: Mouvement, t: Tout) => boolean> = {
  tout: () => true, revenus: (m) => m.sens === 'revenu', depenses: estDepense, epargne: (m) => m.sens === 'epargne' || m.sens === 'retrait', prets: (m) => m.sens === 'pret' || m.sens === 'rendu', dons: (m) => !!m.don,
  autres: (m) => ['avoir', 'virementEntrant', 'virementSortant'].includes(m.sens), import: (m) => !!m.banque, classer: (m, t) => estDepense(m) && !categorieDe(m, t.enveloppes, t.recurrents),
};
const PERIODES = [['mois', 'Mois affiché'], ['trimestre', 'Trois derniers mois'], ['annee', 'Année affichée'], ['toutes', 'Tout l’historique'], ['dates', 'Dates choisies']] as const;

/** `depart` vient de l'adresse : « operations/depenses » ou « operations/categorie/Courses ». */
export function Operations({ tout, mois, aujourdhui, ouvrir, depart }: Page & { depart: string[] }) {
  const [filtre, setFiltre] = useState<Filtre>(() => FILTRES.find(([f]) => f === depart[0])?.[0] ?? (depart[0] === 'categorie' ? 'depenses' : 'tout'));
  const [categorie, setCategorie] = useState(() => (depart[0] === 'categorie' ? decodeURIComponent(depart[1] ?? '') : ''));
  const [periode, setPeriode] = useState<(typeof PERIODES)[number][0]>('mois'), [dates, setDates] = useState({ debut: `${mois}-01`, fin: finDeMois(mois) }), [mot, setMot] = useState(''), [combien, setCombien] = useState(60);
  const dons = visibles<never>(useFiches('don'));
  const [debut, fin] = periode === 'mois' ? [`${mois}-01`, finDeMois(mois)] : periode === 'trimestre' ? [`${decalerMois(mois, -2)}-01`, finDeMois(mois)] : periode === 'annee' ? [`${mois.slice(0, 4)}-01-01`, `${mois.slice(0, 4)}-12-31`] : periode === 'toutes' ? ['', '9'] : [dates.debut, dates.fin];
  const dedans = tout.mouvements.filter((m) => m.champs.jour >= debut && m.champs.jour <= fin), cat = (m: Mouvement) => (estDepense(m) ? categorieDe(m, tout.enveloppes, tout.recurrents) ?? A_CLASSER : m.categorie ?? '');
  const categories = [...new Map(tout.mouvements.map((m) => cat(m.champs)).filter(Boolean).map((c) => [plat(c), c])).values()].sort((a, b) => a.localeCompare(b, 'fr'));
  const vues = dedans.filter((m) => GARDE[filtre](m.champs, tout) && (!categorie || plat(cat(m.champs)) === plat(categorie)) && plat(mot).split(' ').every((x) => plat(`${nomOperation(m.champs, tout)} ${cat(m.champs)} ${m.champs.commentaire ?? ''} ${m.champs.banque?.libelle ?? ''} ${(m.champs.montantCentimes / 100).toFixed(2).replace('.', ',')}`).includes(x))).sort(plusRecentes);
  const total = (e: boolean) => vues.filter((m) => entre(m.champs.sens) === e).reduce((t, m) => t + m.champs.montantCentimes, 0), entrees = total(true), sorties = total(false), montrees = vues.slice(0, combien), jours = [...new Set(montrees.map((m) => m.champs.jour))];
  const horsDepenses = filtre === 'dons' ? carnet({ don: dons, mouvement: [] }).filter((d) => !d.jour || (d.jour >= debut && d.jour <= fin)).length : 0;
  return (
    <section className="section" aria-label="Historique">
      <div className="carte filtres-f">
        <div className="filtres defile" role="group" aria-label="Type d’opération">{FILTRES.map(([f, n]) => <button key={f} type="button" className="bouton" aria-pressed={filtre === f} onClick={() => setFiltre(f)}>{n}</button>)}</div>
        <div className="trois">
          <label>Période<select value={periode} onChange={(e) => setPeriode(e.target.value as typeof periode)}>{PERIODES.map(([k, n]) => <option key={k} value={k}>{k === 'mois' ? nomMois(mois) : n}</option>)}</select></label>
          <label>Catégorie<select value={categories.find((c) => plat(c) === plat(categorie)) ?? categorie} onChange={(e) => setCategorie(e.target.value)}><option value="">Toutes</option>{categorie && !categories.some((c) => plat(c) === plat(categorie)) && <option>{categorie}</option>}{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Rechercher<input type="search" value={mot} placeholder="Nom, note, montant" onChange={(e) => setMot(e.target.value)} /></label>
        </div>
        {periode === 'dates' && <div className="deux"><label>Du<input type="date" value={dates.debut} onChange={(e) => setDates({ ...dates, debut: e.target.value })} /></label><label>Au<input type="date" value={dates.fin} onChange={(e) => setDates({ ...dates, fin: e.target.value })} /></label></div>}
      </div>
      {horsDepenses > 0 && <a className="carte renvoi" href="#/finances/dons"><Icone nom="don" /><span>{horsDepenses > 1 ? `${horsDepenses} dons notés` : 'Un don noté'} seulement dans votre carnet, hors dépenses</span><Icone nom="apres" /></a>}
      {!vues.length ? <p className="carte rien-f">Aucune opération ne correspond.</p> : <>
        <p className="total-f" role="status">{vues.length > 1 ? `${vues.length} opérations` : 'Une opération'}{entrees > 0 && <>, entrées <strong>{euros(entrees)}</strong></>}{sorties > 0 && <>, sorties <strong>{euros(sorties)}</strong></>}</p>
        <div className="journal-f">{jours.map((j) => <div key={j}><h3>{dateDe(j).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(j.slice(0, 4) === aujourdhui.slice(0, 4) ? {} : { year: 'numeric' }) })}</h3><ul className="carte liste-f">{montrees.filter((m) => m.champs.jour === j).map((m) => <LigneOperation key={m.id} f={m} tout={tout} ouvrir={ouvrir} avecJour={false} aujourdhui={aujourdhui} />)}</ul></div>)}</div>
        {vues.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 100)}>Voir plus</button>}
      </>}
    </section>
  );
}

const NOMS_CHAMPS: Record<string, string> = { sens: 'Nature', montantCentimes: 'Montant', jour: 'Date', libelle: 'Libellé', enveloppeId: 'Budget', categorie: 'Catégorie', commentaire: 'Commentaire', horsSolde: 'Autre compte', don: 'Type de don', coffreId: 'Épargne ou prêt' };
function dire(champ: string, v: string | number | boolean | null, t: Tout): string {
  if (v === null) return 'non renseigné';
  if (champ === 'montantCentimes') return euros(Number(v));
  if (champ === 'jour') return jourEntier(String(v));
  if (champ === 'sens') return NATURE[v as Mouvement['sens']]?.nom ?? String(v);
  if (champ === 'enveloppeId') return t.enveloppes.find((e) => e.id === v)?.champs.nom ?? 'budget supprimé';
  return typeof v === 'boolean' ? (v ? 'oui' : 'non') : String(v);
}

/** Saisie rapide : un montant suffit. Sert aussi à consulter et à corriger une opération. */
export function BoiteOperation({ fiche, coffre, sens: voulu, tout, aujourdhui, fermer, supprimer }: { fiche?: F<Mouvement> | undefined; coffre?: F<Coffre> | undefined; sens?: Mouvement['sens'] | undefined; tout: Tout; aujourdhui: string; fermer: () => void; supprimer: () => void }) {
  const m = fiche?.champs, lie = coffre ?? tout.coffres.find((c) => c.id === m?.coffreId), echeance = tout.recurrents.find((r) => r.id === m?.recurrentId);
  const sortie = m ? !entre(m.sens) : null, permis: Mouvement['sens'][] = m?.recurrentId ? [m.sens]
    : lie ? (lie.champs.genre === 'epargne' ? ['epargne', 'retrait'] : lie.champs.genre === 'pret' ? (m ? [m.sens] : ['rendu']) : ['remboursement'])
    : m?.sens === 'remboursement' ? ['remboursement', 'depense']
    // Une ligne de relevé garde son sens : un débit ne devient pas un crédit.
    : (['depense', 'virementSortant', 'revenu', 'avoir', 'virementEntrant'] as const).filter((s) => !m?.banque || !entre(s) === sortie);
  const [sens, setSens] = useState<Mouvement['sens']>(m?.sens ?? voulu ?? permis[0]!), choix = permis.includes(sens) ? permis : [sens, ...permis];
  const [cat, setCat] = useState(() => (m?.enveloppeId && tout.enveloppes.some((e) => e.id === m.enveloppeId) ? `e:${m.enveloppeId}` : m?.categorie ? `c:${m.categorie}` : '')), [libre, setLibre] = useState('');
  const corrections = tout.corrections.filter((c) => c.champs.mouvementId === fiche?.id).sort((a, b) => b.champs.creeLe.localeCompare(a.champs.creeLe));
  const { envoi, erreur } = useEnvoi(async (d) => {
    const montantCentimes = positif(d, 'montant'), jour = String(d.get('jour'));
    if (jour > aujourdhui) throw new ErreurSaisie('Cette date est à venir. Ajoutez plutôt une échéance.');
    const classe = sens === 'depense' ? lireCategorie(cat, libre, tout) : sens === 'revenu' ? { categorie: m?.categorie ?? null, enveloppeId: null } : { categorie: null, enveloppeId: null };
    const champs: Partial<Mouvement> = { sens, montantCentimes, jour, libelle: texte(d, 'libelle'), commentaire: texte(d, 'commentaire'), horsSolde: d.get('autreCompte') !== null ? true : m?.horsSolde ? false : null, ...classe };
    if (fiche) return corriger(fiche, champs);
    await saisir('mouvement', crypto.randomUUID(), 'modifier', { ...champs, coffreId: coffre?.id ?? null, creeLe: maintenant() });
  }, fermer);
  const chips = !m && !lie ? choix.filter((s) => s === 'depense' || s === 'revenu') : [], b = m?.banque;
  return (
    <Boite titre={m ? nomOperation(m, tout) : lie ? lie.champs.nom : 'Nouvelle opération'} fermer={fermer}>
      <form onSubmit={envoi}>
        {m && <div className="resume-f"><Pastille icone={NATURE[m.sens].icone} ton={NATURE[m.sens].ton} /><span><strong className="chiffre">{euros(m.montantCentimes)}</strong><span className="discret">{NATURE[m.sens].nom}, {jourEntier(m.jour)}</span></span></div>}
        {lie?.champs.genre === 'epargne' && !m && <div className="filtres" role="group" aria-label="Sens"><button type="button" className="bouton" aria-pressed={sens === 'epargne'} onClick={() => setSens('epargne')}>Versement</button><button type="button" className="bouton" aria-pressed={sens === 'retrait'} onClick={() => setSens('retrait')}>Retrait</button></div>}
        {chips.length > 1 && <div className="filtres" role="group" aria-label="Sens">{chips.map((x) => <button key={x} type="button" className="bouton" aria-pressed={sens === x} onClick={() => setSens(x)}>{NATURE[x].nom}</button>)}</div>}
        <Montant titre="Montant en euros" valeur={m?.montantCentimes} requis />
        {!lie && <label>Libellé<input name="libelle" maxLength={200} placeholder={echeance?.champs.nom ?? 'Facultatif'} defaultValue={m?.libelle ?? ''} /></label>}
        {sens === 'depense' && <ChoixCategorie tout={tout} valeur={cat} changer={setCat} nomLibre={libre} changerNom={setLibre} />}
        <label>Date<input name="jour" type="date" required max={aujourdhui} defaultValue={m?.jour ?? aujourdhui} /></label>
        <details className="plus-f" open={!!(m?.commentaire || m?.horsSolde) || undefined}><summary>Plus de détails</summary><div className="section">
          {choix.length > 1 && (m || lie?.champs.genre !== 'epargne') && <label>Nature<select value={sens} onChange={(e) => setSens(e.target.value as Mouvement['sens'])}>{choix.map((x) => <option key={x} value={x}>{NATURE[x].nom}</option>)}</select></label>}
          {lie && <label>Libellé<input name="libelle" maxLength={200} placeholder="Facultatif" defaultValue={m?.libelle ?? ''} /></label>}
          <label>Commentaire<textarea name="commentaire" rows={2} maxLength={2000} defaultValue={m?.commentaire ?? ''} /></label>
          <label className="case"><input type="checkbox" name="autreCompte" defaultChecked={!!m?.horsSolde} />Payé ou reçu sur un autre compte que celui dont je suis le solde</label>
        </div></details>
        {erreur}
        <Bas supprimer={fiche && supprimer} />
      </form>
      {b && <details className="plus-f"><summary>Ligne du relevé bancaire</summary><dl className="fiche-f"><div><dt>Libellé d’origine</dt><dd>{b.libelle || 'Non renseigné'}</dd></div><div><dt>Montant</dt><dd>{b.montantCentimes < 0 ? '− ' : '+ '}{euros(Math.abs(b.montantCentimes))}</dd></div><div><dt>Date d’opération</dt><dd>{jourEntier(b.jour)}</dd></div><div><dt>Date de valeur</dt><dd>{b.jourValeur ? jourEntier(b.jourValeur) : 'Non renseigné'}</dd></div><div><dt>Compte</dt><dd>{b.compte}</dd></div><div><dt>Référence</dt><dd>{b.reference ?? 'Non renseigné'}</dd></div></dl></details>}
      {corrections.length > 0 && <details className="plus-f"><summary>Corrections ({corrections.length})</summary><ul className="trace-f">{corrections.map((c) => <li key={c.id}><span className="discret">{jourEntier(c.champs.creeLe.slice(0, 10))}</span>{c.champs.changements.map((x) => <span key={x.champ}>{NOMS_CHAMPS[x.champ] ?? x.champ} : {dire(x.champ, x.avant, tout)}, devenu {dire(x.champ, x.apres, tout)}</span>)}</li>)}</ul></details>}
    </Boite>
  );
}

