import { useState } from 'react';
import { A_CLASSER, iconeCategorie, plat, pourcents, repartition } from '../../partage/categories.ts';
import { decalerMois, estDepense, prochaines, creditDe, situation } from '../../partage/finances.ts';
import { jourDe } from '../../partage/salat.ts';
import type { TypeFiche } from '../../partage/types-fiches.ts';
import { Annulable, Boite, ErreurSaisie, euros, useEnvoi } from '../composants.tsx';
import { Logo } from '../decor.tsx';
import { saisir, useToutes } from '../etat.ts';
import { Icone } from '../icones.tsx';
import { Notifications } from './Notifications.tsx';
import { Budgets, LigneBudget, NouveauBudget, PanneauBudget } from './finances/Budgets.tsx';
import { OngletsFinances, partieDe } from './finances/cadre.tsx';
import { BoiteCoffre, credits, Epargne, Prets, totalEpargne, totalPrets } from './finances/Coffres.tsx';
import { Bas, centimes, Jauge, jourEntier, LigneOperation, maintenant, Montant, nomMois, Pastille, plusRecentes, pour100, signes, Titre, useFinances, type Ouvert, type Page, type Tout } from './finances/commun.tsx';
import { DonsEtZakat } from './finances/Dons.tsx';
import { BoiteEcheance, BoiteRecurrent, Echeances, LigneEcheance } from './finances/Echeances.tsx';
import { Import } from './finances/Import.tsx';
import { BoiteOperation, Operations } from './finances/Operations.tsx';

const TITRES: Record<string, [string, string]> = {
  budgets: ['Budgets', 'Des limites que vous choisissez, jamais des dépenses'], epargne: ['Épargne', 'Vos projets et vos réserves'], prets: ['Prêts', 'Ce que vous remboursez, et ce que l’on vous doit'], echeances: ['Échéances', 'Ce qui revient, préparé d’avance'],
  operations: ['Historique', 'Toutes vos opérations'], import: ['Import bancaire', 'Vos relevés, lus sur cet appareil'], dons: ['Dons et zakat', 'Un carnet et une estimation'], plus: ['Plus', 'Le reste de vos finances'],
};
const AVEC_MOIS = ['', 'depense', 'budgets', 'echeances', 'operations'];

export function Finances({ adresse }: { adresse: string }) {
  const tout = useFinances(), toutes = useToutes(), aujourdhui = jourDe(new Date()), actuel = aujourdhui.slice(0, 7), partie = partieDe(adresse), titre = TITRES[partie];
  const [mois, setMois] = useState(actuel), [boite, setBoite] = useState<Ouvert | null>(null), [efface, setEfface] = useState<{ fiches: { type: TypeFiche; id: string }[]; texte: string; cle: number } | null>(null);
  const demande: Ouvert | null = boite ?? (partie === 'depense' ? { quoi: 'operation' } : null);
  if (!tout) return null;
  const fermer = () => { setBoite(null); if (partie === 'depense') location.replace('#/finances'); };
  const supprimer: Page['supprimer'] = (fiches, texte) => { void (async () => { for (const f of fiches) await saisir(f.type, f.id, 'supprimer'); })(); fermer(); setEfface({ fiches, texte, cle: Date.now() }); };
  const page: Page = { tout, mois, aujourdhui, ouvrir: setBoite, supprimer };
  const ecran = () => {
    switch (partie) {
      case 'budgets': return <Budgets {...page} />;
      case 'epargne': return <Epargne {...page} />;
      case 'prets': return <Prets {...page} />;
      case 'echeances': return <Echeances {...page} />;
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
    const credit = demande.quoi === 'recurrent' && demande.id ? creditDe(demande.id, tout.coffres) : undefined, ouvert: Ouvert = credit ? { quoi: 'coffre', id: credit.id, genre: 'dette' } : demande;
    switch (ouvert.quoi) {
      case 'operation': { const f = ouvert.fiche && tout.mouvements.find((m) => m.id === ouvert.fiche!.id); return ouvert.fiche && !f ? null : <BoiteOperation key={f?.id ?? ouvert.achat?.id.concat('r') ?? 'nouvelle'} fiche={f} achat={ouvert.achat} ouvrir={setBoite} coffre={ouvert.coffre} sens={ouvert.sens} tout={tout} aujourdhui={aujourdhui} fermer={fermer} supprimer={() => supprimer([{ type: 'mouvement', id: f!.id }], 'Opération supprimée')} />; }
      case 'echeance': return <BoiteEcheance key={ouvert.cle + ouvert.jour} cle={ouvert.cle} jour={ouvert.jour} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} />;
      case 'recurrent': { const f = tout.recurrents.find((r) => r.id === ouvert.id); return <BoiteRecurrent key={`r${ouvert.id}`} fiche={f} genre={ouvert.genre} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} supprimer={() => supprimer([{ type: 'recurrent', id: f!.id }], 'Échéance supprimée')} />; }
      case 'budget': { const e = tout.enveloppes.find((x) => x.id === ouvert.id); return e ? <PanneauBudget key={e.id} e={e} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} supprimer={() => supprimer([{ type: 'enveloppe', id: e.id }], 'Budget supprimé')} /> : <NouveauBudget tout={tout} aujourdhui={aujourdhui} fermer={fermer} />; }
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

/** La vue du mois, dans l'ordre de la maquette fournie le 24 décembre 2026. Sans saisie, tout s'affiche à zéro. */
function Mois(p: Page) {
  const { tout, mois, aujourdhui, ouvrir } = p, ceMois = mois === aujourdhui.slice(0, 7), s = situation(tout, mois, ceMois ? aujourdhui : `${mois}-28`), epargne = totalEpargne(tout), prets = totalPrets(tout), dus = credits(tout), bilan = (s.revenus ?? 0) - (s.depense ?? 0);
  const suivantes = prochaines(tout.recurrents, tout.mouvements, aujourdhui), passees = suivantes.filter((e) => e.jour < aujourdhui).length, aVenir = suivantes.filter((e) => e.jour >= aujourdhui).slice(0, 3), recentes = [...s.duMois].sort(plusRecentes).slice(0, 4);
  const budgets = [...s.enveloppes].sort((a, b) => (b.budget ?? 0) - (a.budget ?? 0)), ajouter = (classe: string) => <button type="button" className={`bouton principal ${classe}`} onClick={() => ouvrir({ quoi: 'operation' })}><Icone nom="plus" />Ajouter une opération</button>;
  return <>
    <div className="tuiles-f">
      <a className="carte flux" data-ton="revenu" href="#/finances/operations/revenus" aria-label="Revenus du mois"><span className="rond-f"><Icone nom="descend" taille={28} /></span><span><span>Revenus</span><strong>{euros(s.revenus ?? 0)}</strong>{s.attendu.nombre > 0 && <small>{s.attendu.inconnus === s.attendu.nombre ? 'Attendu : montant inconnu' : `Encore attendu : ${euros(s.attendu.montant)}`}</small>}</span></a>
      <a className="carte flux" data-ton="depense" href="#/finances/operations/depenses" aria-label="Dépenses du mois"><span className="rond-f"><Icone nom="monte" taille={28} /></span><span><span>Dépenses</span><strong>{euros(s.depense ?? 0)}</strong>{s.rembourse > 0 && <small>{euros(s.rembourse)} remboursés, déjà déduits</small>}{s.prevu.nombre > 0 && <small>{s.prevu.inconnus === s.prevu.nombre ? 'Prévu : montant inconnu' : `Encore prévu : ${euros(s.prevu.montant)}`}</small>}</span></a>
      <section className="carte flux" data-ton="or" aria-label="Solde du mois"><span className="rond-f"><Icone nom="balance" taille={28} /></span><span><span>Solde du mois</span><strong data-ton={bilan < 0 ? 'depense' : 'revenu'}>{bilan ? signes(bilan) : euros(0)}</strong></span></section>
    </div>
    {ajouter('ajout-haut')}
    <div className="grille-f">
      <Anneau {...p} />
      <section className="carte budgets-mois" aria-label="Budgets du mois"><Titre nom="Budgets du mois" icone="objectif" lien="finances/budgets" />
        {budgets.length ? <ul>{budgets.slice(0, 3).map((e) => <LigneBudget key={e.id} e={e} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="rien-f">Aucun budget pour le moment. Fixez un montant à ne pas dépasser, et suivez ce qu’il reste.</p>}
        {budgets.length < 3 && <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'budget' })}><Icone nom="plus" />Ajouter un budget</button>}
      </section>
    </div>
    <div className="paire-f">
      <section className="carte sable bloc-f"><a href="#/finances/epargne" aria-label="Épargne"><span className="nom-carte"><Icone nom="epargne" taille={44} />Épargne</span><strong className="chiffre">{euros(epargne.montant ?? 0)}</strong><span className="objectif-f"><span>Objectif : {euros(epargne.but ?? 0)}</span><b>{pour100(epargne.part ?? 0)}</b></span><Jauge part={epargne.part ?? 0} nom="Progression de l’épargne" ton="or" />{epargne.sansDepart > 0 && <small>Une somme de départ manque</small>}</a>
        <button type="button" className="rond" aria-label="Ajouter un objectif d’épargne" onClick={() => ouvrir({ quoi: 'coffre', genre: 'epargne' })}><Icone nom="objectif" taille={34} /></button></section>
      <section className="carte azur bloc-f"><a href="#/finances/prets" aria-label="Prêts"><span className="nom-carte"><Icone nom="couches" taille={44} />Prêts</span><strong className="chiffre">{euros(dus.montant)}</strong><span>Reste à rembourser{dus.inconnus > 0 && ', un montant manque'}</span><span className="mensuel-f"><Icone nom="calendrier" taille={24} /><span>Échéance mensuelle : <b>{euros(dus.mensuel)}</b></span></span>{prets.montant !== null && <span className="mensuel-f"><Icone nom="pret" taille={24} /><span>On vous doit : <b>{euros(prets.montant)}</b></span></span>}</a>
        <button type="button" className="rond" aria-label="Ajouter un crédit" onClick={() => ouvrir({ quoi: 'coffre', genre: 'dette' })}><Icone nom="papier" taille={34} /></button></section>
    </div>
    <div className="paire-f">
      <section className="carte" aria-label="Prochaines échéances"><Titre nom="Prochaines échéances" icone="calendrier" lien="finances/echeances" />{passees > 0 && <a className="avis-f lien-avis" href="#/finances/echeances"><Icone nom="info" /><span>{passees > 1 ? `${passees} échéances passées` : 'Une échéance passée'} à confirmer</span><Icone nom="apres" /></a>}{aVenir.length ? <ul className="liste-f encadree">{aVenir.map((e) => <LigneEcheance key={e.recurrent.id + e.jour} e={e} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="rien-f">{tout.recurrents.length ? 'Rien de prévu dans les prochains jours.' : 'Aucune échéance pour le moment. Loyer, factures, abonnements ou salaire : ajoutez-les une fois, elles reviennent seules.'}</p>}
        {!tout.recurrents.length && <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'recurrent' })}><Icone nom="plus" />Ajouter une échéance</button>}</section>
      <section className="carte" aria-label="Dernières opérations"><Titre nom="Dernières opérations" icone="echange" lien="finances/operations" />{recentes.length ? <ul className="liste-f">{recentes.map((m) => <LigneOperation key={m.id} f={m} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="rien-f">Aucune opération notée ce mois-ci.</p>}{ajouter('ajout-bas')}</section>
    </div>
    {ceMois && <Solde {...p} s={s} />}
    <div className="raccourcis-f" role="group" aria-label="Autres outils de Finances">{([['operations', 'historique', 'Historique'], ['import', 'importer', 'Import bancaire'], ['dons', 'don', 'Dons et zakat']] as const).map(([a, i, n]) => <a key={a} className="bouton" href={`#/finances/${a}`}><Icone nom={i} />{n}</a>)}</div>
  </>;
}

function Solde({ tout, ouvrir, aujourdhui, s }: Page & { s: ReturnType<typeof situation> }) {
  const vieux = s.releve ? Math.round((Date.parse(aujourdhui) - Date.parse(s.releve.jour)) / 86_400_000) : 0, manquants = s.prevu.inconnus > 1 ? `${s.prevu.inconnus} échéances` : 'une échéance', oubliees = prochaines(tout.recurrents, tout.mouvements, aujourdhui, 0).filter((e) => e.jour < `${aujourdhui.slice(0, 7)}-01`).length;
  const Ligne = ({ nom, v, aide, sans = 'Non renseigné' }: { nom: string; v: number | null; aide: string; sans?: string }) => <div><dt>{nom}<small>{aide}</small></dt><dd>{v === null ? sans : euros(v)}</dd></div>;
  return (
    <section className="carte solde-f" aria-label="Solde disponible">
      <Pastille icone="finances" ton="vert" taille={24} />
      <div><p>{s.solde !== null && !s.sur ? 'Solde disponible, estimation' : 'Solde disponible'}</p>
        <p className="chiffre grand">{s.solde === null || s.disponible === null ? <span className="attente">Non renseigné</span> : euros(s.disponible)}</p>
        {s.solde === null ? <p>Indiquez le solde de votre compte pour le connaître.{s.disponible !== null && ` D’après les seules opérations du mois, il resterait ${euros(s.disponible)}.`}</p> : <p>Votre solde, moins ce qui est prévu et réservé.{s.prevu.inconnus > 0 && ` Sans compter ${manquants} au montant inconnu.`}{vieux > 31 && ` Solde relevé il y a ${vieux} jours, à mettre à jour.`}</p>}</div>
      <div className="actions"><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'solde' })}>{s.releve ? 'Mettre à jour mon solde' : 'Indiquer mon solde'}</button></div>
      <details className="plus-f"><summary><span><Icone nom="info" taille={18} />Comprendre ce montant</span></summary>
        <dl className="calcul-f"><Ligne nom="Solde réel" v={s.solde} aide={s.releve ? `Relevé le ${jourEntier(s.releve.jour)}, plus vos opérations depuis` : 'Aucun solde relevé'} />
          <Ligne nom="Moins : prévu" sans="Rien" v={s.prevu.nombre ? s.prevu.montant : null} aide={s.prevu.nombre ? 'Échéances du mois, pas encore confirmées' : 'Aucune échéance en attente ce mois-ci'} />
          <Ligne nom="Moins : réservé" v={s.enveloppes.some((e) => e.enCours && e.reste !== null) ? s.reserve : null} sans="Rien" aide="Reste de vos budgets, pour leur période en cours" />
          <Ligne nom="Disponible" v={s.solde === null ? null : s.disponible} aide="Solde réel, moins prévu, moins réservé" />
          <Ligne nom="Revenus reçus" v={s.revenus} aide="Ce mois-ci, déjà dans le solde" /><Ligne nom="Dépenses effectuées" v={s.depense} aide={s.rembourse > 0 ? 'Ce mois-ci, remboursements déduits' : 'Ce mois-ci, déjà retirées du solde'} /></dl>
        <p>L’épargne et l’argent prêté sont suivis à part. Ils ne sont jamais ajoutés au disponible.{oubliees > 0 && ` ${oubliees > 1 ? `${oubliees} échéances` : 'Une échéance'} du mois dernier sans règlement noté ${oubliees > 1 ? 'ne sont pas déduites' : 'n’est pas déduite'}.`}</p>
      </details>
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
  const lien = (href: string, icone: 'historique' | 'importer' | 'don' | 'menu', nom: string, mot: string, ton: string) => <li><a className="ligne-f" href={href}><Pastille icone={icone} ton={ton} /><span className="corps-f"><strong>{nom}</strong><small>{mot}</small></span><Icone nom="apres" /></a></li>;
  return <section className="section" aria-label="Plus"><ul className="carte liste-f">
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
