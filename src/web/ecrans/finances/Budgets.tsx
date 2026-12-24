import { useState } from 'react';
import { ajustementsDe, etatBudget, reglageDe, type EtatBudget } from '../../../partage/budgets.ts';
import { ICONES_BUDGET, iconeCategorie, plat, type IconeBudget } from '../../../partage/categories.ts';
import { situation } from '../../../partage/finances.ts';
import type { Enveloppe, ReglageBudget } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, euros, texte, useEnvoi, type F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone, type NomIcone } from '../../icones.tsx';
import { Bas, centimes, connu, enTexte, Jauge, jourCourt, jourEntier, LigneOperation, maintenant, nomMois, Pastille, plusRecentes, pour100, type Page, type Tout } from './commun.tsx';

const PERIODES: [NonNullable<ReglageBudget['periode']>, string, NomIcone][] = [['mensuel', 'Mensuel', 'calendrier'], ['hebdomadaire', 'Hebdomadaire', 'calendrier'], ['personnalise', 'Personnalisé', 'repeter']];
const NOMS_ICONES: Record<IconeBudget, string> = { maison: 'Maison', courses: 'Courses', voiture: 'Voiture', sante: 'Santé', passeport: 'Passeport', energie: 'Énergie', internet: 'Internet', telephone: 'Téléphone', loisirs: 'Loisirs', restaurant: 'Restaurant', vetements: 'Vêtements', voyage: 'Voyage', enfant: 'Enfant', ecole: 'Études', cadeau: 'Cadeau', don: 'Don', outil: 'Outils', sport: 'Sport', carburant: 'Carburant', especes: 'Espèces', facture: 'Facture', etiquette: 'Étiquette' };
/** Quatre tons sobres, liés à l'icône : la couleur d'un budget ne change pas quand la liste change. */
const TONS: Partial<Record<IconeBudget, string>> = { courses: 'or', restaurant: 'or', carburant: 'or', cadeau: 'or', energie: 'or', sante: 'corail', enfant: 'corail', passeport: 'prune', voyage: 'prune', loisirs: 'prune', vetements: 'prune', internet: 'petrole', telephone: 'petrole', ecole: 'petrole' };
export const iconeBudget = (e: Enveloppe): IconeBudget => ICONES_BUDGET.find((i) => i === e.icone) ?? iconeCategorie(e.nom);
export const tonBudget = (e: Enveloppe) => TONS[iconeBudget(e)] ?? 'vert';

export const nomPeriode = (x: EtatBudget, aujourdhui: string) => (x.periode === 'mensuel' ? (x.enCours ? 'Ce mois-ci' : nomMois(x.debut.slice(0, 7))) : x.periode === 'hebdomadaire' ? (x.semaines === null ? 'Cette semaine' : `${x.semaines} semaines`) : x.fin < aujourdhui ? `Terminé le ${jourCourt(x.fin)}` : `Jusqu'au ${jourCourt(x.fin)}`);
const resteTexte = (x: EtatBudget) => (x.reste === null ? 'Budget non renseigné' : x.reste < 0 ? `Dépassé de ${euros(-x.reste)}` : `Reste ${euros(x.reste)}`);

/** Une ligne de la vue du mois : le nom, la somme dépensée sur le budget, et ce qu'il reste. */
export function LigneBudget({ e, ouvrir, aujourdhui }: { e: F<Enveloppe> & EtatBudget; ouvrir: Page['ouvrir']; aujourdhui: string }) {
  const depasse = e.reste !== null && e.reste < 0;
  return (
    <li><button type="button" className="ligne-budget" aria-label={`Budget ${e.champs.nom}`} onClick={() => ouvrir({ quoi: 'budget', id: e.id })}>
      <Pastille icone={iconeBudget(e.champs)} ton="or" taille={26} />
      <span className="corps-f"><strong>{e.champs.nom}</strong><span className="consomme">{euros(e.depense)}{e.budget !== null && <> / {euros(e.budget)}</>}</span>{e.periode !== 'mensuel' && <small>{nomPeriode(e, aujourdhui)}</small>}</span>
      <span className={`reste-f${depasse ? ' depasse' : ''}`}>{e.reste === null ? 'Sans montant' : depasse ? `Dépassé : ${euros(-e.reste)}` : `Reste : ${euros(e.reste)}`}</span>
      {e.budget !== null && <Jauge part={e.budget ? e.depense / e.budget : 0} nom={`Part consommée, ${e.champs.nom}`} ton="vert" />}
    </button></li>
  );
}

export function CarteBudget({ e, ouvrir, aujourdhui }: { e: F<Enveloppe> & EtatBudget; ouvrir: Page['ouvrir']; aujourdhui: string }) {
  return (
    <button type="button" className="carte-budget" data-ton={tonBudget(e.champs)} aria-label={`Budget ${e.champs.nom}`} onClick={() => ouvrir({ quoi: 'budget', id: e.id })}>
      <Pastille icone={iconeBudget(e.champs)} ton={tonBudget(e.champs)} taille={24} />
      <span className="corps-f"><strong>{e.champs.nom}</strong><span className="consomme"><b>{euros(e.depense)}</b>{e.budget !== null && <> / {euros(e.budget)}</>}</span></span>
      <Icone nom="apres" />
      {e.budget !== null && <span className="ligne-jauge"><Jauge part={e.depense / e.budget} nom={`Part consommée, ${e.champs.nom}`} ton={tonBudget(e.champs)} /><b>{pour100(e.depense / e.budget)}</b></span>}
      <span className="sous-budget"><span className={e.reste !== null && e.reste < 0 ? 'depasse' : undefined}>{resteTexte(e)}</span><span>{nomPeriode(e, aujourdhui)}{e.ajuste ? ', ajusté' : ''}</span></span>
    </button>
  );
}

export function Budgets({ tout, mois, aujourdhui, ouvrir }: Page) {
  const s = situation(tout, mois, mois === aujourdhui.slice(0, 7) ? aujourdhui : `${mois}-28`), autres = tout.enveloppes.filter((e) => !s.enveloppes.some((x) => x.id === e.id));
  return (
    <section className="section" aria-label="Budgets">
      <div className="actions"><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'budget' })}><Icone nom="plus" />Ajouter un budget</button></div>
      {!tout.enveloppes.length ? <p className="carte rien-f">Trajets, courses, santé, passeport : fixez un montant à ne pas dépasser. Un budget est une limite, jamais une dépense.</p> : <div className="budgets larges">{s.enveloppes.map((e) => <CarteBudget key={e.id} e={{ ...e, ...etatBudget(e, tout.ajustements, tout.mouvements, mois, aujourdhui)! }} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</div>}
      {autres.length > 0 && <><h3>Hors de ce mois</h3><ul className="carte liste-f">{autres.map((e) => <li key={e.id}><button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'budget', id: e.id })}><Pastille icone={iconeBudget(e.champs)} ton={tonBudget(e.champs)} /><span className="corps-f"><strong>{e.champs.nom}</strong><small>{e.champs.debut && e.champs.fin ? `Du ${jourCourt(e.champs.debut)} au ${jourCourt(e.champs.fin)}` : 'Créé plus tard'}</small></span><Icone nom="apres" /></button></li>)}</ul></>}
      <p className="note-f">Seules les opérations rattachées à un budget le font avancer. Une dépense courante que vous ne notez pas n'est jamais devinée : elle arrive avec votre relevé bancaire, si vous l'importez.</p>
    </section>
  );
}

const lireSaisie = (t: string): number | null => { const x = t.replace(/\s/g, '').replace(',', '.'); return /^\d+(\.\d{1,2})?$/.test(x) ? Math.round(Number(x) * 100) : null; };

function ChoixPeriode({ periode, setPeriode, debut, fin }: { periode: NonNullable<ReglageBudget['periode']>; setPeriode: (p: NonNullable<ReglageBudget['periode']>) => void; debut: string; fin: string }) {
  return <>
    <div className="section serre"><h3>Période</h3><div className="periodes" role="group" aria-label="Période">{PERIODES.map(([k, n, i]) => <button type="button" key={k} aria-pressed={periode === k} onClick={() => setPeriode(k)}><Icone nom={i} taille={24} />{n}</button>)}</div></div>
    {periode === 'personnalise' && <div className="deux"><label>Du<input name="debut" type="date" required defaultValue={debut} /></label><label>Au<input name="fin" type="date" required defaultValue={fin} /></label></div>}
  </>;
}
function lirePeriode(d: FormData, periode: NonNullable<ReglageBudget['periode']>) {
  if (periode !== 'personnalise') return { periode, debut: null, fin: null };
  const debut = String(d.get('debut')), fin = String(d.get('fin'));
  if (fin < debut) throw new ErreurSaisie('La fin doit venir après le début.');
  return { periode, debut, fin };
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
        <ChoixPeriode periode={periode} setPeriode={setPeriode} debut={aujourdhui} fin="" />
        <details className="plus-f"><summary>Plus de détails</summary><div className="section"><label>Description<input name="description" maxLength={200} placeholder="Carburant, transports, péages" /></label><ChoixIcone valeur={icone ?? iconeCategorie(nom)} changer={setIcone} /></div></details>
        {erreur}
        <Bas />
      </form>
    </Boite>
  );
}

/** Suivre et ajuster un budget. Les opérations déjà notées ne sont jamais touchées, et chaque période passée garde son montant. */
export function PanneauBudget({ e, tout, aujourdhui, ouvrir, fermer, supprimer }: { e: F<Enveloppe>; tout: Tout; aujourdhui: string; ouvrir: Page['ouvrir']; fermer: () => void; supprimer: () => void }) {
  const mois = aujourdhui.slice(0, 7), actuel = reglageDe(e.champs);
  const x = etatBudget(e, tout.ajustements, tout.mouvements, mois, aujourdhui) ?? etatBudget(e, tout.ajustements, tout.mouvements, (e.champs.fin ?? aujourdhui).slice(0, 7), aujourdhui)!;
  const [montant, setMontant] = useState(enTexte(x.budget)), [periode, setPeriode] = useState(actuel.periode ?? 'mensuel'), [action, setAction] = useState<'plus' | 'moins' | 'exceptionnel' | null>(null), [identite, setIdentite] = useState(false), [icone, setIcone] = useState<IconeBudget>(iconeBudget(e.champs)), [fait, setFait] = useState('');
  const saisi = montant.trim() === '' ? null : lireSaisie(montant), apercu = saisi === null ? (montant.trim() ? x.budget : null) : saisi || null, reste = apercu === null ? null : apercu - x.depense, change = apercu !== x.budget;
  const pas = (n: number) => { setFait(''); setMontant(enTexte(Math.max(100, (saisi ?? 0) + n))); };
  const historique = ajustementsDe(e.id, tout.ajustements).reverse(), ops = tout.mouvements.filter((m) => m.champs.enveloppeId === e.id && m.champs.sens === 'depense' && m.champs.jour >= x.debut && m.champs.jour <= x.fin).sort(plusRecentes);
  const premier = x.debut < aujourdhui ? x.debut : aujourdhui;
  const { envoi, erreur } = useEnvoi(async (d) => {
    if (montant.trim() && saisi === null) throw new ErreurSaisie('Un montant est mal écrit. Exemple attendu : 12,50');
    if (saisi === 0) throw new ErreurSaisie('Indiquez un montant supérieur à zéro, ou laissez vide s’il n’est pas connu.');
    const exceptionnel = action === 'exceptionnel', jour = String(d.get('jour') ?? '') || aujourdhui, p = exceptionnel ? { periode: actuel.periode, debut: actuel.debut, fin: actuel.fin } : lirePeriode(d, periode), apres: ReglageBudget = { budgetCentimes: apercu, ...p };
    if (jour < premier || jour > aujourdhui) throw new ErreurSaisie('La date doit être dans la période en cours. Les périodes passées gardent leur budget.');
    const nom = identite ? texte(d, 'nom') : e.champs.nom;
    if (!nom) throw new ErreurSaisie('Donnez un nom à ce budget.');
    if (identite && tout.enveloppes.some((y) => y.id !== e.id && plat(y.champs.nom) === plat(nom))) throw new ErreurSaisie('Un budget porte déjà ce nom.');
    const memePeriode = p.periode === actuel.periode && p.debut === actuel.debut && p.fin === actuel.fin;
    if (change || !memePeriode) {
      // L'ajustement d'abord : si l'écriture s'arrête là, le budget n'a simplement pas changé.
      await saisir('ajustement', crypto.randomUUID(), 'modifier', { enveloppeId: e.id, jour, avant: exceptionnel ? { ...actuel, budgetCentimes: x.budget } : actuel, apres, ...(exceptionnel ? { exceptionnel: true } : {}), motif: texte(d, 'motif'), creeLe: maintenant() });
      if (!exceptionnel) await saisir('enveloppe', e.id, 'modifier', { ...apres });
    }
    if (identite) await saisir('enveloppe', e.id, 'modifier', { nom, description: texte(d, 'description'), icone });
    setAction(null); setIdentite(false); setFait('Modifications enregistrées.');
  }, () => {});
  const depart = x.budget;
  return (
    <Boite titre="Modifier le budget" fermer={fermer}>
      <form onSubmit={envoi} className="panneau-budget" onChange={() => setFait('')}>
        <div className="carte identite-budget"><Pastille icone={iconeBudget(e.champs)} ton={tonBudget(e.champs)} taille={34} /><div><p className="nom-budget">{e.champs.nom}</p><p className="discret">{e.champs.description || nomPeriode(x, aujourdhui)}</p></div><button type="button" className="rond nu" aria-label="Modifier le nom et l’icône" aria-expanded={identite} onClick={() => setIdentite(!identite)}><Icone nom="modifier" /></button></div>
        {identite && <div className="carte"><label>Nom<input name="nom" required maxLength={100} defaultValue={e.champs.nom} /></label><label>Description<input name="description" maxLength={200} placeholder="Facultatif" defaultValue={e.champs.description ?? ''} /></label><ChoixIcone valeur={icone} changer={setIcone} /></div>}

        <section className="section serre" aria-label="Suivi du budget"><h3>Suivi du budget</h3>
          <div className="carte suivi-budget">
            <p className="gros"><strong>{euros(x.depense)}</strong> {apercu !== null ? `/ ${euros(apercu)}` : 'consommés, budget non renseigné'}</p>
            {apercu !== null && <span className="ligne-jauge"><Jauge part={x.depense / apercu} nom="Part consommée" ton={tonBudget(e.champs)} /><b>{pour100(x.depense / apercu)}</b></span>}
            <dl className="deux-cases"><div><Icone nom="finances" taille={26} /><dt>Dépensé</dt><dd>{euros(x.depense)}</dd></div><div className={reste !== null && reste < 0 ? 'depasse' : 'reste'}><Icone nom="objectif" taille={26} /><dt>{reste !== null && reste < 0 ? 'Dépassement' : 'Reste'}</dt><dd>{reste === null ? 'Non renseigné' : euros(Math.abs(reste))}</dd></div></dl>
            <p className="discret">{x.periode === 'mensuel' ? nomMois(x.debut.slice(0, 7)) : `Du ${jourCourt(x.debut)} au ${jourCourt(x.fin)}`}{x.ajuste && ', budget ajusté pendant cette période'}</p>
          </div>
        </section>

        <section className="section serre" aria-label="Ajuster le budget"><h3>Ajuster le budget</h3>
          <label>Montant du budget<span className="reglage-montant"><button type="button" aria-label="Retirer 10 euros" onClick={() => pas(-1000)}><Icone nom="moins" taille={24} /></button><input value={montant} inputMode="decimal" autoComplete="off" aria-label="Montant du budget" placeholder="Non renseigné" onChange={(ev) => setMontant(ev.target.value)} /><button type="button" aria-label="Ajouter 10 euros" onClick={() => pas(1000)}><Icone nom="plus" taille={24} /></button></span></label>
          {change && <p className="passage" role="status">{connu(depart)} <Icone nom="apres" taille={16} /> <strong>{connu(apercu)}</strong></p>}
        </section>
        {action !== 'exceptionnel' && <ChoixPeriode periode={periode} setPeriode={setPeriode} debut={actuel.debut ?? aujourdhui} fin={actuel.fin ?? ''} />}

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
        <details className="plus-f"><summary>Opérations de la période ({ops.length})</summary>{ops.length ? <ul className="liste-f">{ops.map((m) => <LigneOperation key={m.id} f={m} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="discret">Aucune opération rattachée pour le moment.</p>}</details>
        <details className="plus-f"><summary>Historique des ajustements ({historique.length})</summary>{historique.length ? <ul className="trace-f">{historique.map((a) => { const p = a.champs; return <li key={a.id}><strong>{connu(p.avant.budgetCentimes)} <Icone nom="apres" taille={14} /> {connu(p.apres.budgetCentimes)}</strong><span className="discret">{jourEntier(p.jour)}{p.exceptionnel ? ', exceptionnel' : ''}{p.avant.periode !== p.apres.periode ? `, ${PERIODES.find(([k]) => k === (p.avant.periode ?? 'mensuel'))![1].toLowerCase()} devenu ${PERIODES.find(([k]) => k === (p.apres.periode ?? 'mensuel'))![1].toLowerCase()}` : ''}</span>{p.motif && <span>{p.motif}</span>}</li>; })}</ul> : <p className="discret">Le budget n'a pas encore été modifié.</p>}</details>
        <button type="button" className="bouton discret-b" onClick={supprimer}><Icone nom="corbeille" />Supprimer ce budget</button>
        <p className="discret">Supprimer un budget ne supprime aucune opération.</p>
      </div>
    </Boite>
  );
}
