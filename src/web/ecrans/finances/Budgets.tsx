import { useState } from 'react';
import { ajustementsDe, etatBudget, periodeAu, periodesPassees, reglageDe, type EtatBudget } from '../../../partage/budgets.ts';
import { ICONES_BUDGET, iconeCategorie, plat, type IconeBudget } from '../../../partage/categories.ts';
import { situation } from '../../../partage/finances.ts';
import { coutAchat } from '../../../partage/remboursements.ts';
import { decaler } from '../../../partage/salat.ts';
import type { Enveloppe, Mouvement, ReglageBudget } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, euros, texte, useEnvoi, type F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone, type NomIcone } from '../../icones.tsx';
import { Corrections } from './Operations.tsx';
import { Bas, centimes, connu, corriger, coutDe, enTexte, Jauge, jourCourt, jourEntier, LigneOperation, maintenant, Montant, nomMois, Pastille, plusRecentes, positif, pour100, type Page, type Tout } from './commun.tsx';

const PERIODES: [NonNullable<ReglageBudget['periode']>, string, NomIcone][] = [['mensuel', 'Mensuel', 'calendrier'], ['hebdomadaire', 'Hebdomadaire', 'calendrier'], ['personnalise', 'Personnalisé', 'repeter']];
const NOMS_ICONES: Record<IconeBudget, string> = { maison: 'Maison', courses: 'Courses', voiture: 'Voiture', sante: 'Santé', passeport: 'Passeport', energie: 'Énergie', internet: 'Internet', telephone: 'Téléphone', loisirs: 'Loisirs', restaurant: 'Restaurant', vetements: 'Vêtements', voyage: 'Voyage', enfant: 'Enfant', ecole: 'Études', cadeau: 'Cadeau', don: 'Don', outil: 'Outils', sport: 'Sport', carburant: 'Carburant', especes: 'Espèces', facture: 'Facture', etiquette: 'Étiquette' };
/** Quatre tons sobres, liés à l'icône : la couleur d'un budget ne change pas quand la liste change. */
const TONS: Partial<Record<IconeBudget, string>> = { courses: 'or', restaurant: 'or', carburant: 'or', cadeau: 'or', energie: 'or', sante: 'corail', enfant: 'corail', passeport: 'prune', voyage: 'prune', loisirs: 'prune', vetements: 'prune', internet: 'petrole', telephone: 'petrole', ecole: 'petrole' };
export const iconeBudget = (e: Enveloppe): IconeBudget => ICONES_BUDGET.find((i) => i === e.icone) ?? iconeCategorie(e.nom);
export const tonBudget = (e: Enveloppe) => TONS[iconeBudget(e)] ?? 'vert';

export const nomPeriode = (x: EtatBudget, aujourdhui: string) => (x.periode === 'mensuel' ? (x.enCours ? 'Ce mois-ci' : nomMois(x.debut.slice(0, 7))) : x.periode === 'hebdomadaire' ? (x.semaines === null ? 'Cette semaine' : `${x.semaines} semaines`) : x.semaines !== null ? `${x.semaines} périodes` : x.fin < aujourdhui ? `Terminé le ${jourCourt(x.fin)}` : `Jusqu'au ${jourCourt(x.fin)}`);
const resteTexte = (x: EtatBudget) => (x.reste === null ? 'Budget non renseigné' : x.reste < 0 ? `Dépassé de ${euros(-x.reste)}` : `Reste ${euros(x.reste)}`);

/** Une ligne de la vue du mois : le nom, la somme dépensée sur le budget, et ce qu'il reste. */
export function LigneBudget({ e, ouvrir, aujourdhui }: { e: F<Enveloppe> & EtatBudget; ouvrir: Page['ouvrir']; aujourdhui: string }) {
  const depasse = e.reste !== null && e.reste < 0;
  return (
    <li className="rang-budget"><button type="button" className="ligne-budget" aria-label={`Budget ${e.champs.nom}`} onClick={() => ouvrir({ quoi: 'budget', id: e.id })}>
      <Pastille icone={iconeBudget(e.champs)} ton="or" taille={26} />
      <span className="corps-f"><strong>{e.champs.nom}</strong><span className={`reste-f${depasse ? ' depasse' : ''}`}>{e.reste === null ? 'Sans montant' : depasse ? `Dépassé : ${euros(-e.reste)}` : `Reste : ${euros(e.reste)}`}</span>
        <span className="consomme">{euros(e.depense)}{e.budget !== null && <> / {euros(e.budget)}</>}</span>{e.periode !== 'mensuel' && <small>{nomPeriode(e, aujourdhui)}</small>}
        {e.budget !== null && <Jauge part={e.budget ? e.depense / e.budget : 0} nom={`Part consommée, ${e.champs.nom}`} ton="vert" />}</span>
    </button><button type="button" className="rond ajout-conso" aria-label={`Ajouter une consommation, ${e.champs.nom}`} onClick={() => ouvrir({ quoi: 'consommation', budget: e.id })}><Icone nom="plus" /></button></li>
  );
}

export function CarteBudget({ e, ouvrir, aujourdhui }: { e: F<Enveloppe> & EtatBudget; ouvrir: Page['ouvrir']; aujourdhui: string }) {
  return (
    <article className="bloc-budget" aria-label={e.champs.nom}><button type="button" className="carte-budget" data-ton={tonBudget(e.champs)} aria-label={`Budget ${e.champs.nom}`} onClick={() => ouvrir({ quoi: 'budget', id: e.id })}>
      <Pastille icone={iconeBudget(e.champs)} ton={tonBudget(e.champs)} taille={24} />
      <span className="corps-f"><strong>{e.champs.nom}</strong><span className="consomme"><b>{euros(e.depense)}</b>{e.budget !== null && <> / {euros(e.budget)}</>}</span></span>
      <Icone nom="apres" />
      {e.budget !== null && <span className="ligne-jauge"><Jauge part={e.depense / e.budget} nom={`Part consommée, ${e.champs.nom}`} ton={tonBudget(e.champs)} /><b>{pour100(e.depense / e.budget)}</b></span>}
      <span className="sous-budget"><span className={e.reste !== null && e.reste < 0 ? 'depasse' : undefined}>{resteTexte(e)}</span><span>{nomPeriode(e, aujourdhui)}{e.ajuste ? ', ajusté' : ''}</span></span>
    </button><button type="button" className="bouton" aria-label={`Ajouter une consommation, ${e.champs.nom}`} onClick={() => ouvrir({ quoi: 'consommation', budget: e.id })}><Icone nom="plus" />Ajouter une consommation</button></article>
  );
}

export function Budgets({ tout, mois, aujourdhui, ouvrir }: Page) {
  const s = situation(tout, mois, aujourdhui), autres = tout.enveloppes.filter((e) => !s.enveloppes.some((x) => x.id === e.id));
  return (
    <section className="section" aria-label="Budgets">
      <div className="actions"><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'budget' })}><Icone nom="plus" />Ajouter un budget</button></div>
      {!tout.enveloppes.length ? <p className="carte rien-f">Trajets, courses, santé, passeport : fixez un montant à ne pas dépasser. Un budget est une limite, jamais une dépense.</p> : <div className="budgets larges">{s.enveloppes.map((e) => <CarteBudget key={e.id} e={e} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</div>}
      {autres.length > 0 && <><h3>Hors de ce mois</h3><ul className="carte liste-f">{autres.map((e) => <li key={e.id}><button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'budget', id: e.id })}><Pastille icone={iconeBudget(e.champs)} ton={tonBudget(e.champs)} /><span className="corps-f"><strong>{e.champs.nom}</strong><small>{e.champs.debut && e.champs.fin ? `Du ${jourCourt(e.champs.debut)} au ${jourCourt(e.champs.fin)}` : 'Créé plus tard'}</small></span><Icone nom="apres" /></button></li>)}</ul></>}
      <p className="note-f">Une consommation est une dépense : elle est comptée une seule fois, dans ce budget, dans vos dépenses et dans leur répartition. Vous pouvez noter une somme globale, par exemple les courses de la semaine.</p>
    </section>
  );
}

const lireSaisie = (t: string): number | null => { const x = t.replace(/\s/g, '').replace(',', '.'); return /^\d+(\.\d{1,2})?$/.test(x) ? Math.round(Number(x) * 100) : null; };

function ChoixPeriode({ periode, setPeriode, debut, fin, renouvele }: { renouvele: boolean; periode: NonNullable<ReglageBudget['periode']>; setPeriode: (p: NonNullable<ReglageBudget['periode']>) => void; debut: string; fin: string }) {
  return <>
    <div className="section serre"><h3>Période</h3><div className="periodes" role="group" aria-label="Période">{PERIODES.map(([k, n, i]) => <button type="button" key={k} aria-pressed={periode === k} onClick={() => setPeriode(k)}><Icone nom={i} taille={24} />{n}</button>)}</div></div>
    {periode === 'personnalise' && <div className="deux"><label>Du<input name="debut" type="date" required defaultValue={debut} /></label><label>Au<input name="fin" type="date" required defaultValue={fin} /></label></div>}
    {periode === 'personnalise' && <label className="case"><input type="checkbox" name="renouvele" defaultChecked={renouvele} />Recommencer automatiquement après la fin</label>}
    {periode === 'personnalise' && <p className="discret">Du 5 janvier au 4 février, par exemple : le cycle suivant commence le 5 février. Les consommations passées restent dans l’historique.</p>}
  </>;
}
function lirePeriode(d: FormData, periode: NonNullable<ReglageBudget['periode']>) {
  if (periode !== 'personnalise') return { periode, debut: null, fin: null, renouvele: null };
  const debut = String(d.get('debut')), fin = String(d.get('fin'));
  if (fin < debut) throw new ErreurSaisie('La fin doit venir après le début.');
  return { periode, debut, fin, renouvele: d.get('renouvele') !== null ? true : null };
}
const ChoixIcone = ({ valeur, changer: c }: { valeur: IconeBudget; changer: (i: IconeBudget) => void }) => <div className="icones-f" role="group" aria-label="Icône">{ICONES_BUDGET.map((i) => <button type="button" key={i} aria-label={NOMS_ICONES[i]} aria-pressed={i === valeur} onClick={() => c(i)}><Icone nom={i} taille={22} /></button>)}</div>;

export function NouveauBudget({ tout, aujourdhui, fermer }: { tout: Tout; aujourdhui: string; fermer: () => void }) {
  const [nom, setNom] = useState(''), [icone, setIcone] = useState<IconeBudget | null>(null), [periode, setPeriode] = useState<NonNullable<ReglageBudget['periode']>>('mensuel');
  const { envoi, erreur } = useEnvoi(async (d) => {
    if (!nom.trim()) throw new ErreurSaisie('Donnez un nom à ce budget.');
    if (tout.enveloppes.some((e) => plat(e.champs.nom) === plat(nom))) throw new ErreurSaisie('Un budget porte déjà ce nom.');
    await saisir('enveloppe', crypto.randomUUID(), 'modifier', { nom: nom.trim(), budgetCentimes: centimes(d, 'montant') || null, ...lirePeriode(d, periode), description: texte(d, 'description'), icone, creeLe: maintenant() });
  }, fermer);
  const idees = ['Trajets', 'Courses', 'Santé', 'Passeport'].filter((n) => !tout.enveloppes.some((e) => plat(e.champs.nom) === plat(n)));
  return (
    <Boite titre="Nouveau budget" fermer={fermer}>
      <form onSubmit={envoi}>
        {idees.length > 0 && <div className="filtres" role="group" aria-label="Idées de noms">{idees.map((n) => <button type="button" key={n} className="bouton" aria-pressed={nom === n} onClick={() => setNom(n)}>{n}</button>)}</div>}
        <label>Nom<input value={nom} required maxLength={100} onChange={(e) => setNom(e.target.value)} /></label>
        <label>Montant du budget, en euros<input name="montant" inputMode="decimal" autoComplete="off" /></label>
        <ChoixPeriode periode={periode} setPeriode={setPeriode} debut={aujourdhui} fin="" renouvele />
        <details className="plus-f"><summary>Plus de détails</summary><div className="section"><label>Description<input name="description" maxLength={200} placeholder="Carburant, transports, péages" /></label><ChoixIcone valeur={icone ?? iconeCategorie(nom)} changer={setIcone} /></div></details>
        {erreur}
        <Bas />
      </form>
    </Boite>
  );
}

/** « décembre 2026 », ou « du 5 janv. au 4 févr. ». */
function nomEtendue(periode: EtatBudget['periode'] | null, debut: string, fin: string): string {
  return periode === 'mensuel' || (!periode && debut.endsWith('-01') && debut.slice(0, 7) === fin.slice(0, 7) && decaler(fin, 1).endsWith('-01')) ? nomMois(debut.slice(0, 7)) : `Du ${jourCourt(debut)} au ${jourCourt(fin)}`;
}
/** Une consommation de ce budget, ou une opération individuelle qui lui est rattachée. */
function LigneConsommation({ f, budget, tout, ouvrir, aujourdhui }: { f: F<Mouvement>; budget: F<Enveloppe>; tout: Tout; ouvrir: Page['ouvrir']; aujourdhui: string }) {
  if (!f.champs.consommation) return <LigneOperation f={f} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />;
  return <li><button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'consommation', budget: budget.id, fiche: f, retour: true })}><Pastille icone={iconeBudget(budget.champs)} ton={tonBudget(budget.champs)} /><span className="corps-f"><strong>{f.champs.commentaire || 'Consommation'}</strong><small>{f.champs.jour === aujourdhui ? "Aujourd'hui" : jourCourt(f.champs.jour)}</small>{tout.remboursements.has(f.id) && <small className="net-f">Coût net {euros(coutDe(f, tout).net)} après remboursement</small>}</span><span className="somme">{euros(f.champs.montantCentimes)}</span></button></li>;
}

/** Noter ce qui a été consommé : un montant, une date, un commentaire si l'on veut. C'est une dépense ordinaire, comptée une seule fois. */
export function BoiteConsommation({ budget, fiche, tout, aujourdhui, ouvrir, fermer, fini, supprimer }: { budget: string; fiche?: F<Mouvement> | undefined; tout: Tout; aujourdhui: string; ouvrir: Page['ouvrir']; fermer: () => void; fini: () => void; supprimer: () => void }) {
  const m = fiche?.champs, [id] = useState(() => crypto.randomUUID()), [choisi, setChoisi] = useState(m ? m.enveloppeId ?? '' : budget), e = tout.enveloppes.find((x) => x.id === choisi);
  const recus = (fiche && tout.remboursements.get(fiche.id)) ?? [], cout = fiche && recus.length ? coutDe(fiche, tout) : null;
  const { envoi, erreur } = useEnvoi(async (d) => {
    const montantCentimes = positif(d, 'montant'), jour = String(d.get('jour'));
    if (jour > aujourdhui) throw new ErreurSaisie('Cette date est à venir. Notez une consommation une fois qu’elle a eu lieu.');
    if (e && (!m || jour !== m.jour || e.id !== m.enveloppeId) && !periodeAu(e, tout.ajustements, jour)) throw new ErreurSaisie('Cette date est hors de la période de ce budget. Choisissez une autre date, ou modifiez la période du budget.');
    if (cout && montantCentimes < coutAchat(fiche!, recus).rembourse && montantCentimes !== m!.montantCentimes) throw new ErreurSaisie(`${euros(cout.rembourse)} ont déjà été remboursés. Le montant ne peut pas être plus petit.`);
    const champs: Partial<Mouvement> = { montantCentimes, jour, commentaire: texte(d, 'commentaire'), ...(e ? { enveloppeId: e.id, categorie: e.champs.nom } : {}) };
    if (fiche) return corriger(fiche, champs);
    await saisir('mouvement', id, 'modifier', { ...champs, sens: 'depense', consommation: true, creeLe: maintenant() });
  }, fini);
  return (
    <Boite titre={fiche ? 'Modifier la consommation' : 'Nouvelle consommation'} fermer={fermer}>
      <form onSubmit={envoi}>
        {fiche ? <label>Budget<select value={e ? choisi : ''} onChange={(x) => setChoisi(x.target.value)}>{!e && <option value="">{m!.categorie ?? 'Budget supprimé'}</option>}{tout.enveloppes.map((x) => <option key={x.id} value={x.id}>{x.champs.nom}</option>)}</select></label> : <p className="resume-f">{e && <><Pastille icone={iconeBudget(e.champs)} ton={tonBudget(e.champs)} /><strong>{e.champs.nom}</strong></>}</p>}
        <Montant titre="Montant consommé, en euros" valeur={m?.montantCentimes} requis />
        <label>Date<input name="jour" type="date" required max={aujourdhui} defaultValue={m?.jour ?? aujourdhui} /></label>
        <label>Commentaire<input name="commentaire" maxLength={2000} placeholder="Facultatif, par exemple : courses de la semaine" defaultValue={m?.commentaire ?? ''} /></label>
        {cout && <p className="discret">{euros(cout.rembourse)} remboursés. Coût net : {euros(cout.net)}.</p>}
        {erreur}
        <Bas supprimer={fiche && supprimer} />
      </form>
      {fiche && !(cout && cout.net === 0) && <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', achat: fiche })}><Icone nom="repeter" />Noter un remboursement reçu</button>}
      {recus.length > 0 && <section className="section serre" aria-label="Remboursements reçus"><h3>Remboursements reçus</h3><ul className="liste-f">{[...recus].sort(plusRecentes).map((r) => <LigneOperation key={r.id} f={r} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul></section>}
      {fiche && <Corrections id={fiche.id} tout={tout} />}
    </Boite>
  );
}

/** Suivre et ajuster un budget. Les opérations déjà notées ne sont jamais touchées, et chaque période passée garde son montant. */
export function PanneauBudget({ e, tout, aujourdhui, ouvrir, fermer, supprimer }: { e: F<Enveloppe>; tout: Tout; aujourdhui: string; ouvrir: Page['ouvrir']; fermer: () => void; supprimer: () => void }) {
  const mois = aujourdhui.slice(0, 7), actuel = reglageDe(e.champs);
  const x = etatBudget(e, tout.ajustements, tout.mouvements, mois, aujourdhui) ?? etatBudget(e, tout.ajustements, tout.mouvements, (e.champs.debut ?? aujourdhui).slice(0, 7), aujourdhui)!;
  const [montant, setMontant] = useState(enTexte(x.budget)), [periode, setPeriode] = useState(actuel.periode ?? 'mensuel'), [action, setAction] = useState<'plus' | 'moins' | 'exceptionnel' | null>(null), [identite, setIdentite] = useState(false), [icone, setIcone] = useState<IconeBudget>(iconeBudget(e.champs)), [fait, setFait] = useState(''), [reglages, setReglages] = useState(false);
  const saisi = montant.trim() === '' ? null : lireSaisie(montant), apercu = saisi === null ? (montant.trim() ? x.budget : null) : saisi || null, reste = apercu === null ? null : apercu - x.depense, change = apercu !== x.budget;
  const pas = (n: number) => { setFait(''); setMontant(enTexte(Math.max(100, (saisi ?? 0) + n))); };
  const historique = ajustementsDe(e.id, tout.ajustements).reverse(), ops = tout.mouvements.filter((m) => m.champs.enveloppeId === e.id && m.champs.sens === 'depense' && m.champs.jour >= x.debut && m.champs.jour <= x.fin).sort(plusRecentes), individuelles = ops.filter((m) => !m.champs.consommation).length, passees = periodesPassees(e, tout.ajustements, tout.mouvements, x.debut);
  const premier = x.debut < aujourdhui ? x.debut : aujourdhui;
  const { envoi, erreur } = useEnvoi(async (d) => {
    if (montant.trim() && saisi === null) throw new ErreurSaisie('Un montant est mal écrit. Exemple attendu : 12,50');
    if (saisi === 0) throw new ErreurSaisie('Indiquez un montant supérieur à zéro, ou laissez vide s’il n’est pas connu.');
    const exceptionnel = action === 'exceptionnel', jour = String(d.get('jour') ?? '') || aujourdhui, p = exceptionnel ? { periode: actuel.periode, debut: actuel.debut, fin: actuel.fin, renouvele: actuel.renouvele } : lirePeriode(d, periode), apres: ReglageBudget = { budgetCentimes: apercu, ...p };
    if (jour < premier || jour > aujourdhui) throw new ErreurSaisie('La date doit être dans la période en cours. Les périodes passées gardent leur budget.');
    const nom = identite ? texte(d, 'nom') : e.champs.nom;
    if (!nom) throw new ErreurSaisie('Donnez un nom à ce budget.');
    if (identite && tout.enveloppes.some((y) => y.id !== e.id && plat(y.champs.nom) === plat(nom))) throw new ErreurSaisie('Un budget porte déjà ce nom.');
    const memePeriode = p.periode === actuel.periode && p.debut === actuel.debut && p.fin === actuel.fin && !!p.renouvele === !!actuel.renouvele;
    if (change || !memePeriode) {
      // L'ajustement d'abord : si l'écriture s'arrête là, le budget n'a simplement pas changé.
      await saisir('ajustement', crypto.randomUUID(), 'modifier', { enveloppeId: e.id, jour, avant: exceptionnel ? { ...actuel, budgetCentimes: x.budget } : actuel, apres, ...(exceptionnel ? { exceptionnel: true } : {}), motif: texte(d, 'motif'), creeLe: maintenant() });
      if (!exceptionnel) await saisir('enveloppe', e.id, 'modifier', { ...apres });
    }
    if (identite) await saisir('enveloppe', e.id, 'modifier', { nom, description: texte(d, 'description'), icone });
    setAction(null); setIdentite(false); setFait('Modifications enregistrées.');
  }, () => {});
  const depart = x.budget, chrono = nomEtendue(x.periode, x.debut, x.fin), suite = x.periode !== 'personnalise' || actuel.renouvele ? decaler(x.fin, 1) : null;
  const lignes = (l: F<Mouvement>[]) => <ul className="liste-f">{l.map((m) => <LigneConsommation key={m.id} f={m} budget={e} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul>;
  if (!reglages) return (
    <Boite titre={`Budget ${e.champs.nom}`} fermer={fermer}>
      <div className="section panneau-budget">
        <section className="carte suivi-budget" aria-label="Suivi du budget">
          <div className="identite-budget"><Pastille icone={iconeBudget(e.champs)} ton={tonBudget(e.champs)} taille={30} /><div><p className="gros"><strong>{euros(x.depense)}</strong> {x.budget !== null ? `/ ${euros(x.budget)}` : 'consommés, budget non renseigné'}</p><p className="discret">{chrono}{x.ajuste && ', budget ajusté'}</p></div></div>
          {x.budget !== null && <span className="ligne-jauge"><Jauge part={x.depense / x.budget} nom="Part consommée" ton={tonBudget(e.champs)} /><b>{pour100(x.depense / x.budget)}</b></span>}
          <dl className="deux-cases"><div><Icone nom="finances" taille={26} /><dt>Total consommé</dt><dd>{euros(x.depense)}</dd></div><div className={x.reste !== null && x.reste < 0 ? 'depasse' : 'reste'}><Icone nom="objectif" taille={26} /><dt>{x.reste !== null && x.reste < 0 ? 'Dépassement' : 'Reste'}</dt><dd>{x.reste === null ? 'Non renseigné' : euros(Math.abs(x.reste))}</dd></div></dl>
          {suite && x.enCours && <p className="discret">Nouvelle période le {jourEntier(suite)}, avec {actuel.budgetCentimes ? euros(actuel.budgetCentimes) : 'un montant non renseigné'}.</p>}
        </section>
        <button type="button" className="bouton principal grand-b" onClick={() => ouvrir({ quoi: 'consommation', budget: e.id, retour: true })}><Icone nom="plus" />Ajouter une consommation</button>
        <section className="section serre" aria-label="Consommations de la période"><h3>Consommations de la période ({ops.length})</h3>
          {ops.length ? lignes(ops) : <p className="discret">Aucune consommation notée pour cette période.</p>}
          {individuelles > 0 && <p className="note-f">{individuelles > 1 ? `${individuelles} opérations individuelles, notées ou importées à part, font` : 'Une opération individuelle, notée ou importée à part, fait'} aussi avancer ce budget. Ne les reprenez pas dans une consommation globale.</p>}
        </section>
        {passees.length > 0 && <section className="section serre" aria-label="Périodes précédentes"><h3>Périodes précédentes</h3>{passees.map((p) => { const ids = new Set(p.mouvements.map((m) => m.id)), l = tout.mouvements.filter((m) => ids.has(m.id)).sort(plusRecentes); return <details className="plus-f" key={p.debut}><summary><span className="periode-passee"><span>{nomEtendue(null, p.debut, p.fin)}</span><b>{euros(p.depense)}{p.budget !== null && ` / ${euros(p.budget)}`}</b></span></summary>{l.length ? lignes(l) : <p className="discret">Aucune consommation notée.</p>}</details>; })}</section>}
        <div className="actions"><button type="button" className="bouton" onClick={() => { setFait(''); setReglages(true); }}><Icone nom="modifier" />Modifier le budget</button></div>
      </div>
    </Boite>
  );
  return (
    <Boite titre="Modifier le budget" fermer={fermer}>
      <button type="button" className="bouton" onClick={() => setReglages(false)}><Icone nom="avant" />Retour au suivi</button>
      <form onSubmit={envoi} className="panneau-budget" onChange={() => setFait('')}>
        <div className="carte identite-budget"><Pastille icone={iconeBudget(e.champs)} ton={tonBudget(e.champs)} taille={34} /><div><p className="nom-budget">{e.champs.nom}</p><p className="discret">{e.champs.description || nomPeriode(x, aujourdhui)}</p></div><button type="button" className="rond nu" aria-label="Modifier le nom et l’icône" aria-expanded={identite} onClick={() => setIdentite(!identite)}><Icone nom="modifier" /></button></div>
        {identite && <div className="carte"><label>Nom<input name="nom" required maxLength={100} defaultValue={e.champs.nom} /></label><label>Description<input name="description" maxLength={200} placeholder="Facultatif" defaultValue={e.champs.description ?? ''} /></label><ChoixIcone valeur={icone} changer={setIcone} /></div>}

        <section className="section serre" aria-label="Suivi du budget"><h3>Suivi du budget</h3>
          <div className="carte suivi-budget">
            <p className="gros"><strong>{euros(x.depense)}</strong> {apercu !== null ? `/ ${euros(apercu)}` : 'consommés, budget non renseigné'}</p>
            {apercu !== null && <span className="ligne-jauge"><Jauge part={x.depense / apercu} nom="Part consommée" ton={tonBudget(e.champs)} /><b>{pour100(x.depense / apercu)}</b></span>}
            <dl className="deux-cases"><div><Icone nom="finances" taille={26} /><dt>Consommé</dt><dd>{euros(x.depense)}</dd></div><div className={reste !== null && reste < 0 ? 'depasse' : 'reste'}><Icone nom="objectif" taille={26} /><dt>{reste !== null && reste < 0 ? 'Dépassement' : 'Reste'}</dt><dd>{reste === null ? 'Non renseigné' : euros(Math.abs(reste))}</dd></div></dl>
            <p className="discret">{x.periode === 'mensuel' ? nomMois(x.debut.slice(0, 7)) : `Du ${jourCourt(x.debut)} au ${jourCourt(x.fin)}`}{x.ajuste && ', budget ajusté pendant cette période'}</p>
          </div>
        </section>

        <section className="section serre" aria-label="Ajuster le budget"><h3>Ajuster le budget</h3>
          <label>Montant du budget<span className="reglage-montant"><button type="button" aria-label="Retirer 10 euros" onClick={() => pas(-1000)}><Icone nom="moins" taille={24} /></button><input value={montant} inputMode="decimal" autoComplete="off" aria-label="Montant du budget" placeholder="Non renseigné" onChange={(ev) => setMontant(ev.target.value)} /><button type="button" aria-label="Ajouter 10 euros" onClick={() => pas(1000)}><Icone nom="plus" taille={24} /></button></span></label>
          {change && <p className="passage" role="status">{connu(depart)} <Icone nom="apres" taille={16} /> <strong>{connu(apercu)}</strong></p>}
        </section>
        {action !== 'exceptionnel' && <ChoixPeriode periode={periode} setPeriode={setPeriode} debut={actuel.debut ?? aujourdhui} fin={actuel.fin ?? ''} renouvele={actuel.periode !== 'personnalise' || !!actuel.renouvele} />}

        <section className="section serre" aria-label="Actions rapides"><h3>Actions rapides</h3>
          <ul className="actions-f">
            {([['plus', 'monte', 'vert', 'Augmenter le budget', 1], ['moins', 'descend', 'corail', 'Diminuer le budget', -1]] as const).map(([k, i, ton, n, s]) => <li key={k} className="carte"><button type="button" aria-expanded={action === k} onClick={() => setAction(action === k ? null : k)}><Pastille icone={i} ton={ton} /><span className="corps-f"><strong>{n}</strong><small>{depart === null ? 'Indiquez d’abord un montant' : `Par exemple, passer de ${euros(depart)} à ${euros(Math.max(100, s > 0 ? depart + 5000 : Math.round(depart * 0.8)))}`}</small></span><Icone nom={action === k ? 'bas' : 'apres'} /></button>
              {action === k && <div className="filtres">{[1000, 2000, 5000, 10000].map((c) => <button type="button" className="bouton" key={c} disabled={s < 0 && (saisi ?? 0) <= c} onClick={() => pas(s * c)}>{s > 0 ? '+' : '−'} {c / 100} €</button>)}</div>}</li>)}
            <li className="carte"><button type="button" aria-expanded={action === 'exceptionnel'} onClick={() => setAction(action === 'exceptionnel' ? null : 'exceptionnel')}><Pastille icone="coche" ton="or" /><span className="corps-f"><strong>Ajustement exceptionnel</strong><small>Seulement pour la période en cours</small></span><Icone nom={action === 'exceptionnel' ? 'bas' : 'apres'} /></button>
              {action === 'exceptionnel' && <p className="discret">Le montant choisi ne vaudra que pour {x.periode === 'mensuel' ? 'ce mois' : x.periode === 'hebdomadaire' ? 'cette semaine' : 'cette période'}. Ensuite, le budget habituel{actuel.budgetCentimes ? ` de ${euros(actuel.budgetCentimes)}` : ''} revient de lui-même.</p>}</li>
          </ul>
        </section>
        {(change || action === 'exceptionnel') && <div className="carte"><label>Date de modification<input name="jour" type="date" required min={premier} max={aujourdhui} defaultValue={aujourdhui} /></label><label>Motif<input name="motif" maxLength={300} placeholder="Facultatif" /></label></div>}
        {erreur}{fait && <p role="status" className="fait"><Icone nom="coche" />{fait}</p>}
        <button className="bouton principal grand-b">Enregistrer les modifications</button>
      </form>

      <div className="section suite-budget">
        <details className="plus-f"><summary>Historique des ajustements ({historique.length})</summary>{historique.length ? <ul className="trace-f">{historique.map((a) => { const p = a.champs; return <li key={a.id}><strong>{connu(p.avant.budgetCentimes)} <Icone nom="apres" taille={14} /> {connu(p.apres.budgetCentimes)}</strong><span className="discret">{jourEntier(p.jour)}{p.exceptionnel ? ', exceptionnel' : ''}{p.avant.periode !== p.apres.periode ? `, ${PERIODES.find(([k]) => k === (p.avant.periode ?? 'mensuel'))![1].toLowerCase()} devenu ${PERIODES.find(([k]) => k === (p.apres.periode ?? 'mensuel'))![1].toLowerCase()}` : ''}</span>{p.motif && <span>{p.motif}</span>}</li>; })}</ul> : <p className="discret">Le budget n'a pas encore été modifié.</p>}</details>
        <button type="button" className="bouton discret-b" onClick={supprimer}><Icone nom="corbeille" />Supprimer ce budget</button>
        <p className="discret">Supprimer un budget ne supprime aucune opération.</p>
      </div>
    </Boite>
  );
}
