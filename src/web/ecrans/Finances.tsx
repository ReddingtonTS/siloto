import { useState } from 'react';
import { A_CLASSER, iconeCategorie, plat, pourcents, repartition } from '../../partage/categories.ts';
import { creditDe, decalerMois, estDepense, situation } from '../../partage/finances.ts';
import { jourDe } from '../../partage/salat.ts';
import type { TypeFiche } from '../../partage/types-fiches.ts';
import { Annulable, Boite, ErreurSaisie, euros, useEnvoi } from '../composants.tsx';
import { Logo } from '../decor.tsx';
import { saisir, useToutes } from '../etat.ts';
import { Icone } from '../icones.tsx';
import { Groupe, Panneaux, useEtroit } from '../panneaux.tsx';
import { Notifications } from './Notifications.tsx';
import { useBarreDuBas } from './sport/commun.tsx';
import { BoiteConsommation, Budgets, LigneBudget, NouveauBudget, PanneauBudget } from './finances/Budgets.tsx';
import { OngletsFinances, partieDe } from './finances/cadre.tsx';
import { BoiteCoffre, Credits, Epargne, Prets, totalEpargne, totalPrets } from './finances/Coffres.tsx';
import { Bas, centimes, Jauge, jourEntier, maintenant, Montant, nomMois, Pastille, pour100, signes, Titre, useFinances, type Ouvert, type Page, type Tout } from './finances/commun.tsx';
import { DonsEtZakat } from './finances/Dons.tsx';
import { BoiteEcheance, BoiteRecurrent, Echeances } from './finances/Echeances.tsx';
import { Import } from './finances/Import.tsx';
import { BoiteOperation, Operations } from './finances/Operations.tsx';
import { BoiteRevenuFixe, Revenus } from './finances/Revenus.tsx';

const TITRES: Record<string, [string, string]> = {
  budgets: ['Budgets', 'Des limites que vous choisissez, jamais des dépenses'], epargne: ['Épargne', 'Vos projets et vos réserves'], revenus: ['Revenus', 'Votre salaire et vos autres revenus'], prets: ['Prêts', 'Ce que vous avez prêté, dans un carnet à part'], echeances: ['Échéances', 'Ce qui revient, préparé d’avance'],
  operations: ['Historique', 'Toutes vos opérations'], import: ['Import bancaire', 'Vos relevés, lus sur cet appareil'], dons: ['Dons et zakat', 'Un carnet et une estimation'], plus: ['Plus', 'Le reste de vos finances'],
};
const AVEC_MOIS = ['', 'depense', 'revenus', 'budgets', 'echeances', 'operations'];

export function Finances({ adresse }: { adresse: string }) {
  const tout = useFinances(), toutes = useToutes(), aujourdhui = jourDe(new Date()), actuel = aujourdhui.slice(0, 7), partie = partieDe(adresse), titre = TITRES[partie];
  const [mois, setMois] = useState(actuel), [boite, setBoite] = useState<Ouvert | null>(null), [efface, setEfface] = useState<{ fiches: { type: TypeFiche; id: string }[]; texte: string; cle: number } | null>(null);
  // `finances/epargne/<id>` ouvre le détail d'une épargne : un projet y mène directement.
  const visee = partie === 'epargne' ? tout?.coffres.find((c) => c.id === adresse.split('/')[2] && c.champs.genre === 'epargne') : undefined;
  const demande: Ouvert | null = boite ?? (partie === 'depense' ? { quoi: 'operation' } : visee ? { quoi: 'coffre', id: visee.id, genre: 'epargne' } : null);
  useBarreDuBas();
  if (!tout) return null;
  const fermer = () => { setBoite(null); if (partie === 'depense') location.replace('#/finances'); else if (visee) location.replace('#/finances/epargne'); };
  const supprimer: Page['supprimer'] = (fiches, texte) => { void (async () => { for (const f of fiches) await saisir(f.type, f.id, 'supprimer'); })(); fermer(); setEfface({ fiches, texte, cle: Date.now() }); };
  const page: Page = { tout, mois, aujourdhui, ouvrir: setBoite, supprimer };
  const ecran = () => {
    switch (partie) {
      case 'budgets': return <Budgets {...page} />;
      case 'epargne': return <Epargne {...page} />;
      case 'prets': return <Prets {...page} />;
      case 'revenus': return <Revenus {...page} />;
      case 'echeances': return <><Echeances {...page} /><Credits {...page} /></>;
      case 'operations': return <Operations key={adresse} {...page} depart={adresse.split('/').slice(2)} />;
      case 'import': return <Import {...page} />;
      case 'dons': return <DonsEtZakat />;
      case 'plus': return <Plus {...page} />;
      default: return <Mois {...page} />;
    }
  };
  const boites = () => {
    if (!demande) return null;
    // La mensualité d'un crédit se règle dans la fiche du crédit.
    const credit = demande.quoi === 'recurrent' && demande.id ? creditDe(demande.id, tout.coffres) : undefined, consommee = demande.quoi === 'operation' && demande.fiche?.champs.consommation;
    const ouvert: Ouvert = credit ? { quoi: 'coffre', id: credit.id, genre: 'dette' } : consommee ? { quoi: 'consommation', budget: demande.fiche!.champs.enveloppeId ?? '', fiche: demande.fiche! } : demande;
    switch (ouvert.quoi) {
      case 'operation': { const f = ouvert.fiche && tout.mouvements.find((m) => m.id === ouvert.fiche!.id); return ouvert.fiche && !f ? null : <BoiteOperation key={f?.id ?? ouvert.achat?.id.concat('r') ?? 'nouvelle'} fiche={f} achat={ouvert.achat} ouvrir={setBoite} coffre={ouvert.coffre} sens={ouvert.sens} tout={tout} aujourdhui={aujourdhui} fermer={fermer} supprimer={() => supprimer([{ type: 'mouvement', id: f!.id }], 'Opération supprimée')} />; }
      case 'echeance': return <BoiteEcheance key={ouvert.cle + ouvert.jour} cle={ouvert.cle} jour={ouvert.jour} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} />;
      case 'recurrent': { const f = tout.recurrents.find((r) => r.id === ouvert.id); if (f ? f.champs.genre === 'revenu' && f.champs.frequence === 'mensuel' : ouvert.genre === 'revenu') return <BoiteRevenuFixe key={`v${ouvert.id}`} fiche={f} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} supprimer={() => supprimer([{ type: 'recurrent', id: f!.id }], 'Revenu supprimé')} />; return <BoiteRecurrent key={`r${ouvert.id}`} fiche={f} genre={ouvert.genre} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} supprimer={() => supprimer([{ type: 'recurrent', id: f!.id }], 'Échéance supprimée')} />; }
      case 'budget': { const e = tout.enveloppes.find((x) => x.id === ouvert.id); return e ? <PanneauBudget key={e.id} e={e} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} supprimer={() => supprimer([{ type: 'enveloppe', id: e.id }], 'Budget supprimé')} /> : <NouveauBudget tout={tout} aujourdhui={aujourdhui} fermer={fermer} />; }
      case 'consommation': { const f = ouvert.fiche && tout.mouvements.find((m) => m.id === ouvert.fiche!.id); return ouvert.fiche && !f ? null : <BoiteConsommation key={`n${f?.id ?? ouvert.budget}`} budget={ouvert.budget} fiche={f} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} fini={() => (ouvert.retour ? setBoite({ quoi: 'budget', id: ouvert.budget }) : fermer())} supprimer={() => supprimer([{ type: 'mouvement', id: f!.id }], 'Consommation supprimée')} />; }
      case 'coffre': { const f = tout.coffres.find((c) => c.id === ouvert.id); return <BoiteCoffre key={`c${ouvert.id}`} fiche={f} genre={ouvert.genre} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} supprimer={(l) => supprimer(l, ouvert.genre === 'pret' ? 'Prêt supprimé, avec ses mouvements' : ouvert.genre === 'dette' ? 'Crédit supprimé, ses paiements sont conservés' : 'Suivi supprimé')} />; }
      case 'solde': return <SaisieSolde fermer={fermer} />;
    }
  };
  return (
    <main className={`page page-finances${titre ? ' sous-f' : ''}`}>
      <header className="entete-f">
        <div className="haut-f"><a className="bouton-menu" href="#/plus" aria-label="Menu"><Icone nom="tiroir" taille={25} /></a><a className="enseigne" href="#/" aria-label="Siloto"><Logo taille={30} /><span>Siloto</span></a>
          <a className="rond" href="#/recherche" aria-label="Recherche"><Icone nom="recherche" taille={22} /></a><Notifications t={toutes} aujourdhui={aujourdhui} /><a className="rond" href="#/reglages" aria-label="Réglages"><Icone nom="roue" taille={22} /></a></div>
        <div className="bas-f"><Pieces /><div className="nom-f"><h1>{titre?.[0] ?? 'Finances'}</h1><p>{titre?.[1] ?? 'Gérer mes revenus, dépenses, budgets et projets sereinement'}</p></div>
          {AVEC_MOIS.includes(partie) && <div className="outils-f"><label className="mois-f"><Icone nom="calendrier" taille={21} /><select aria-label="Mois affiché" value={mois} onChange={(e) => setMois(e.target.value)}>{moisProposes(tout, actuel, mois).map((m) => <option key={m} value={m}>{nomMois(m)}</option>)}</select><Icone nom="bas" taille={20} /></label>
            <a className="rond" href="#/bilans" aria-label="Voir les bilans"><Icone nom="bilan" taille={23} /></a></div>}</div>
        {titre && <OngletsFinances adresse={adresse} />}
      </header>
      {ecran()}
      {boites()}
      {efface && <Annulable key={efface.cle} texte={efface.texte} annuler={() => void (async () => { for (const f of efface.fiches) await saisir(f.type, f.id, 'restaurer'); })()} fin={() => setEfface(null)} />}
    </main>
  );
}

/** De quoi remonter jusqu'à la première opération, deux ans au moins, et préparer l'année qui vient. */
function moisProposes(t: Tout, actuel: string, choisi: string): string[] {
  const debut = [decalerMois(actuel, -24), choisi, ...t.mouvements.map((m) => m.champs.jour.slice(0, 7))].sort()[0]!, fin = [decalerMois(actuel, 12), choisi].sort()[1]!, l: string[] = [];
  for (let m = debut; m <= fin; m = decalerMois(m, 1)) l.push(m);
  return l;
}

/** Deux piles de pièces, comme sur la maquette. */
function Pieces() {
  const pile = (x: number, bas: number, n: number) => Array.from({ length: n }, (_, i) => { const y = bas - i * 7; return <g key={`${x}${y}`}><path d={`M${x - 15} ${y}v6a15 6 0 0 0 30 0v-6z`} fill="#8a5f12" /><path d={`M${x - 9} ${y + 4.6}v6M${x - 3} ${y + 5.8}v6M${x + 3} ${y + 5.8}v6M${x + 9} ${y + 4.6}v6`} stroke="#c9962f" strokeWidth="1.2" /><ellipse cx={x} cy={y} rx="15" ry="6" fill="#e3b54e" /><ellipse cx={x} cy={y} rx="10.500" ry="3.800" fill="#c08f2b" /></g>; });
  return <svg className="pieces-f" viewBox="0 0 64 64" aria-hidden="true">{pile(46, 43, 6)}{pile(18, 50, 5)}</svg>;
}

/** L'essentiel du mois : revenus, dépenses, budgets, répartition, épargne, prêts. Sans saisie, tout s'affiche à zéro, et rien n'est à valider. */
function Mois(p: Page) {
  const { tout, mois, aujourdhui, ouvrir } = p, ceMois = mois === aujourdhui.slice(0, 7), s = situation(tout, mois, aujourdhui), epargne = totalEpargne(tout), prets = totalPrets(tout), bilan = s.revenus.total - (s.depense ?? 0);
  const budgets = [...s.enveloppes].sort((a, b) => (b.budget ?? 0) - (a.budget ?? 0));
  return <Panneaux page="finances">
    <Groupe>
    <div className="tuiles-f">
      <a className="carte flux" data-ton="revenu" href="#/finances/revenus" aria-label="Revenus du mois"><span className="rond-f"><Icone nom="descend" taille={28} /></span><span><span>Revenus</span><strong>{euros(s.revenus.total)}</strong>{!tout.recurrents.some((r) => r.champs.genre === 'revenu') && <small>Configurer mon salaire</small>}</span></a>
      <a className="carte flux" data-ton="depense" href="#/finances/operations/depenses" aria-label="Dépenses du mois"><span className="rond-f"><Icone nom="monte" taille={28} /></span><span><span>Dépenses</span><strong>{euros(s.depense ?? 0)}</strong>{s.rembourse > 0 && <small>{euros(s.rembourse)} remboursés, déjà déduits</small>}</span></a>
      <section className="carte flux" data-ton="or" aria-label="Solde du mois"><span className="rond-f"><Icone nom="balance" taille={28} /></span><span><span>Solde du mois</span><strong data-ton={bilan < 0 ? 'depense' : 'revenu'}>{bilan ? signes(bilan) : euros(0)}</strong></span></section>
    </div>
    <button type="button" className="bouton principal ajout-haut" onClick={() => ouvrir({ quoi: 'operation' })}><Icone nom="plus" />Ajouter une opération</button>
    {/* Les budgets d'abord, tous visibles : c'est ce que l'on vient suivre. Les prêts viennent en dernier. */}
    <section className="carte budgets-mois" aria-label="Budgets du mois"><Titre nom="Budgets du mois" icone="objectif" lien="finances/budgets" mot="Gérer" />
      {budgets.length ? <ul>{budgets.map((e) => <LigneBudget key={e.id} e={e} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="rien-f">Aucun budget pour le moment. Fixez un montant à ne pas dépasser, et suivez ce qu’il reste.</p>}
      <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'budget' })}><Icone nom="plus" />Ajouter un budget</button>
    </section>
    </Groupe>
    <div className="grille-f">
      <Anneau {...p} />
      <div className="pile-f">
        <section className="carte sable bloc-f"><a href="#/finances/epargne" aria-label="Épargne"><span className="nom-carte"><Icone nom="epargne" taille={44} />Épargne</span><strong className="chiffre">{euros(epargne.montant ?? 0)}</strong><span className="objectif-f"><span>Objectif : {euros(epargne.but ?? 0)}</span><b>{pour100(epargne.part ?? 0)}</b></span><Jauge part={epargne.part ?? 0} nom="Progression de l’épargne" ton="or" />{epargne.sansDepart > 0 && <small>Une somme de départ manque</small>}</a>
          <button type="button" className="rond" aria-label="Ajouter un objectif d’épargne" onClick={() => ouvrir({ quoi: 'coffre', genre: 'epargne' })}><Icone nom="objectif" taille={34} /></button></section>
        <section className="carte azur bloc-f"><a href="#/finances/prets" aria-label="Prêts"><span className="nom-carte"><Icone nom="pret" taille={44} />Prêts</span><strong className="chiffre">{euros(prets.montant ?? 0)}</strong><span>Reste à récupérer</span><Jauge part={prets.prete ? Math.min(1, prets.rendu / prets.prete) : 0} nom="Part remboursée des prêts" ton="petrole" /><span className="objectif-f"><span>Prêté : <b>{euros(prets.prete)}</b></span><span>Remboursé : <b>{euros(prets.rendu)}</b></span></span></a>
          <button type="button" className="rond" aria-label="Ajouter un prêt" onClick={() => ouvrir({ quoi: 'coffre', genre: 'pret' })}><Icone nom="plus" taille={30} /></button></section>
      </div>
    </div>
    <Groupe>
    {ceMois && <Solde {...p} s={s} />}
    <div className="raccourcis-f" role="group" aria-label="Autres outils de Finances">{([['operations', 'historique', 'Historique'], ['import', 'importer', 'Import bancaire'], ['dons', 'don', 'Dons et zakat']] as const).map(([a, i, n]) => <a key={a} className="bouton" href={`#/finances/${a}`}><Icone nom={i} />{n}</a>)}</div>
    </Groupe>
  </Panneaux>;
}

/** Le solde relevé, plus ce qui a vraiment été noté depuis. Un budget, une échéance à venir ou un prêt ne le changent pas. */
function Solde({ ouvrir, aujourdhui, s }: Page & { s: ReturnType<typeof situation> }) {
  const vieux = s.releve ? Math.round((Date.parse(aujourdhui) - Date.parse(s.releve.jour)) / 86_400_000) : 0;
  const Ligne = ({ nom, v, aide }: { nom: string; v: string; aide: string }) => <div><dt>{nom}<small>{aide}</small></dt><dd>{v}</dd></div>;
  return (
    <section className="carte solde-f" aria-label="Solde disponible">
      <Pastille icone="finances" ton="vert" taille={24} />
      <div><p>Solde disponible</p>
        <p className="chiffre grand">{s.solde === null ? <span className="attente">Non renseigné</span> : euros(s.solde)}</p>
        {s.releve ? <p>Votre solde relevé, plus vos opérations notées depuis.{vieux > 31 && ` Relevé il y a ${vieux} jours.`}</p> : <p>Facultatif : indiquez le solde de votre compte pour le suivre ici.</p>}</div>
      <div className="actions"><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'solde' })}>{s.releve ? 'Mettre à jour mon solde' : 'Indiquer mon solde'}</button></div>
      {s.releve && <details className="plus-f"><summary><span><Icone nom="info" taille={18} />Comprendre ce montant</span></summary>
        <dl className="calcul-f"><Ligne nom="Solde relevé" v={euros(s.releve.montantCentimes)} aide={`Le ${jourEntier(s.releve.jour)}`} />
          <Ligne nom="Plus : entrées notées" v={euros(s.entrees)} aide="Versements reçus, remboursements, retraits d’épargne" />
          <Ligne nom="Moins : sorties notées" v={euros(s.sorties)} aide="Dépenses, consommations, versements d’épargne" />
          <Ligne nom="Solde disponible" v={euros(s.solde!)} aide="Les seuls mouvements notés" /></dl>
        <p>Un budget, une échéance à venir ou un prêt ne changent pas ce montant. Votre salaire fixe s’y ajoute seulement si vous notez son versement, ou quand vous mettez votre solde à jour.{s.prevu.nombre > 0 && ` À titre d’information, ${s.prevu.nombre > 1 ? `${s.prevu.nombre} échéances restent prévues` : 'une échéance reste prévue'} ce mois-ci${s.prevu.montant ? `, pour ${euros(s.prevu.montant)}` : ''}.`}</p>
      </details>}
    </section>
  );
}

const R = 70, TOUR = 2 * Math.PI * R;
/** Dépenses réelles du mois. Les cinq premières catégories, puis le reste réuni : la liste complète s'ouvre en dessous. */
function Anneau({ tout, mois }: Page) {
  const [vise, setVise] = useState<string | null>(null), [entier, setEntier] = useState(false);
  const depenses = tout.nets.filter((m) => estDepense(m.champs)), parts = repartition(depenses.filter((m) => m.champs.jour.startsWith(mois)), tout.enveloppes, tout.recurrents), total = parts.reduce((t, p) => t + p.montant, 0);
  // La couleur suit la catégorie d'un mois à l'autre : elle vient du classement de tout l'historique.
  const rangs = repartition(depenses, tout.enveloppes, tout.recurrents).filter((p) => p.nom !== A_CLASSER).map((p) => plat(p.nom)), pris = new Set<number>();
  const tete = (parts.length > 6 ? parts.slice(0, 5) : parts).map((p) => { const r = rangs.indexOf(plat(p.nom)); if (r < 0 || r > 4 || p.nom === A_CLASSER) return { ...p, serie: p.nom === A_CLASSER ? 0 : -1 }; pris.add(r); return { ...p, serie: r + 1 }; });
  for (const p of tete) if (p.serie < 0) { const libre = [0, 1, 2, 3, 4].find((i) => !pris.has(i)); if (libre === undefined) p.serie = 0; else { pris.add(libre); p.serie = libre + 1; } }
  const reste = parts.slice(tete.length), segments = reste.length ? [...tete, { nom: 'Autres catégories', montant: reste.reduce((t, p) => t + p.montant, 0), nombre: 0, part: reste.reduce((t, p) => t + p.part, 0), serie: 0 }] : tete, pc = pourcents(segments.map((p) => p.part));
  let debut = 0;
  const montre = segments.find((p) => p.nom === vise), lien = (nom: string) => `#/finances/operations/categorie/${encodeURIComponent(nom)}`;
  return (
    <section className="carte" aria-label="Répartition des dépenses"><Titre nom="Répartition des dépenses" {...(parts.length ? { lien: 'finances/operations/depenses', mot: 'Voir le détail' } : {})} />
      <div className="repartition-f">
        <div className="anneau-f"><svg viewBox="0 0 180 180" role="img" aria-label={!segments.length ? 'Dépenses du mois : aucune' : `Dépenses du mois : ${segments.map((p, i) => `${p.nom} ${pc[i]} %`).join(', ')}`}>{!segments.length && <circle className="vide" cx="90" cy="90" r={R} />}{segments.map((p) => { const l = p.part * TOUR, ecart = segments.length > 1 ? Math.min(2.5, l / 2) : 0, d = debut; debut += l; return <circle key={p.nom} cx="90" cy="90" r={R} className={`serie-${p.serie}${vise && vise !== p.nom ? ' estompe' : ''}`} strokeDasharray={`${l - ecart} ${TOUR - l + ecart}`} strokeDashoffset={-d} onPointerEnter={() => setVise(p.nom)} onPointerLeave={() => setVise(null)} onClick={() => { location.hash = p.nom === 'Autres catégories' && reste.length ? '#/finances/operations/depenses' : lien(p.nom); }} />; })}</svg>
          <p><strong>{euros(montre?.montant ?? total)}</strong><span>{montre?.nom ?? 'Dépenses'}</span></p></div>
        {!parts.length ? <p className="rien-f">{depenses.some((m) => m.champs.jour.startsWith(mois)) ? 'Les dépenses de ce mois ont été entièrement remboursées.' : 'Aucune dépense notée ce mois-ci. Elles se rangeront ici par catégorie.'}</p> : <ul className="legende-f">{segments.map((p, i) => { const autres = p.nom === 'Autres catégories' && reste.length > 0, contenu = <><i className={`serie-${p.serie}`}><Icone nom={autres ? 'suite' : iconeCategorie(p.nom, tout.enveloppes)} taille={18} /></i><span>{p.nom}</span><span className="pc">{pc[i]} %</span><b>{euros(p.montant)}</b></>; return <li key={p.nom} onPointerEnter={() => setVise(p.nom)} onPointerLeave={() => setVise(null)}>{autres ? <button type="button" aria-expanded={entier} onClick={() => setEntier(!entier)}>{contenu}</button> : <a href={lien(p.nom)}>{contenu}</a>}</li>; })}
          {entier && reste.map((p) => <li key={p.nom} className="sous-part"><a href={lien(p.nom)}><i /><Icone nom={iconeCategorie(p.nom, tout.enveloppes)} taille={19} /><span>{p.nom}</span><span className="pc">{pour100(p.part)}</span><b>{euros(p.montant)}</b></a></li>)}</ul>}
      </div>
    </section>
  );
}

function Plus({ ouvrir }: Page) {
  const etroit = useEtroit();
  const lien = (href: string, icone: 'pret' | 'calendrier' | 'historique' | 'importer' | 'don' | 'menu', nom: string, mot: string, ton: string) => <li><a className="ligne-f" href={href}><Pastille icone={icone} ton={ton} /><span className="corps-f"><strong>{nom}</strong><small>{mot}</small></span><Icone nom="apres" /></a></li>;
  return <section className="section" aria-label="Plus"><ul className="carte liste-f">
    {/* Sur téléphone, ces deux parties ne sont pas dans la barre du bas. */}
    {etroit && lien('#/finances/prets', 'pret', 'Prêts', 'Ce que vous avez prêté et ce qui vous est rendu', 'petrole')}
    {etroit && lien('#/finances/echeances', 'calendrier', 'Échéances', 'Ce qui revient, et vos crédits', 'or')}
    {lien('#/finances/operations', 'historique', 'Historique et recherche', 'Retrouver, filtrer et corriger une opération', 'vert')}
    {lien('#/finances/import', 'importer', 'Import bancaire', 'Ajouter les opérations d’un relevé CSV', 'petrole')}
    {lien('#/finances/dons', 'don', 'Dons et zakat', 'Votre carnet de dons et une estimation de la zakat', 'or')}
    <li><button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'solde' })}><Pastille icone="finances" ton="vert" /><span className="corps-f"><strong>Solde de mon compte</strong><small>Indiquer celui que votre banque affiche</small></span><Icone nom="apres" /></button></li>
    {lien('#/plus', 'menu', 'Tous vos espaces', 'Le reste de Siloto', 'neutre')}
  </ul></section>;
}

function SaisieSolde({ fermer }: { fermer: () => void }) {
  const { envoi, erreur } = useEnvoi(async (d) => {
    const c = centimes(d, 'montant');
    if (c === null) throw new ErreurSaisie('Indiquez le solde affiché par votre banque.');
    await saisir('solde', crypto.randomUUID(), 'modifier', { montantCentimes: d.get('decouvert') && c ? -c : c, jour: jourDe(new Date()), creeLe: maintenant() });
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
