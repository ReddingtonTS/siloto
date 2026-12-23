import { useState } from 'react';
import { A_CLASSER, iconeCategorie, plat, pourcents, repartition } from '../../partage/categories.ts';
import { decalerMois, estDepense, prochaines, situation } from '../../partage/finances.ts';
import { jourDe } from '../../partage/salat.ts';
import type { TypeFiche } from '../../partage/types-fiches.ts';
import { Annulable, Boite, ErreurSaisie, euros, useEnvoi } from '../composants.tsx';
import { Logo, Paysage } from '../decor.tsx';
import { saisir, useToutes } from '../etat.ts';
import { Icone } from '../icones.tsx';
import { Notifications } from './Notifications.tsx';
import { Budgets, CarteBudget, NouveauBudget, PanneauBudget } from './finances/Budgets.tsx';
import { OngletsFinances, partieDe } from './finances/cadre.tsx';
import { BoiteCoffre, Epargne, Prets, totalEpargne, totalPrets } from './finances/Coffres.tsx';
import { Bas, centimes, Jauge, jourEntier, LigneOperation, maintenant, Montant, nomMois, Pastille, plusRecentes, pour100, Titre, useFinances, type Ouvert, type Page } from './finances/commun.tsx';
import { DonsEtZakat } from './finances/Dons.tsx';
import { BoiteEcheance, BoiteRecurrent, Echeances, LigneEcheance } from './finances/Echeances.tsx';
import { Import } from './finances/Import.tsx';
import { BoiteOperation, Operations } from './finances/Operations.tsx';

const TITRES: Record<string, [string, string]> = {
  budgets: ['Budgets', 'Des limites que vous choisissez, jamais des dépenses'], epargne: ['Épargne', 'Vos projets et vos réserves'], prets: ['Prêts', 'L’argent que vous avez prêté'], echeances: ['Échéances', 'Ce qui revient, préparé d’avance'],
  operations: ['Historique', 'Toutes vos opérations'], import: ['Import bancaire', 'Vos relevés, lus sur cet appareil'], dons: ['Dons et zakat', 'Un carnet et une estimation'], plus: ['Plus', 'Le reste de vos finances'],
};
const AVEC_MOIS = ['', 'depense', 'budgets', 'echeances', 'operations'];

export function Finances({ adresse }: { adresse: string }) {
  const tout = useFinances(), toutes = useToutes(), aujourdhui = jourDe(new Date()), actuel = aujourdhui.slice(0, 7), partie = partieDe(adresse), titre = TITRES[partie];
  const [mois, setMois] = useState(actuel), [boite, setBoite] = useState<Ouvert | null>(null), [efface, setEfface] = useState<{ fiches: { type: TypeFiche; id: string }[]; texte: string; cle: number } | null>(null);
  const ouvert: Ouvert | null = boite ?? (partie === 'depense' ? { quoi: 'operation' } : null);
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
    if (!ouvert) return null;
    switch (ouvert.quoi) {
      case 'operation': { const f = ouvert.fiche && tout.mouvements.find((m) => m.id === ouvert.fiche!.id); return ouvert.fiche && !f ? null : <BoiteOperation key={f?.id ?? ouvert.achat?.id.concat('r') ?? 'nouvelle'} fiche={f} achat={ouvert.achat} ouvrir={setBoite} coffre={ouvert.coffre} sens={ouvert.sens} tout={tout} aujourdhui={aujourdhui} fermer={fermer} supprimer={() => supprimer([{ type: 'mouvement', id: f!.id }], 'Opération supprimée')} />; }
      case 'echeance': return <BoiteEcheance key={ouvert.cle + ouvert.jour} cle={ouvert.cle} jour={ouvert.jour} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} />;
      case 'recurrent': { const f = tout.recurrents.find((r) => r.id === ouvert.id); return <BoiteRecurrent key={`r${ouvert.id}`} fiche={f} genre={ouvert.genre} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} supprimer={() => supprimer([{ type: 'recurrent', id: f!.id }], 'Échéance supprimée')} />; }
      case 'budget': { const e = tout.enveloppes.find((x) => x.id === ouvert.id); return e ? <PanneauBudget key={e.id} e={e} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} supprimer={() => supprimer([{ type: 'enveloppe', id: e.id }], 'Budget supprimé')} /> : <NouveauBudget tout={tout} aujourdhui={aujourdhui} fermer={fermer} />; }
      case 'coffre': { const f = tout.coffres.find((c) => c.id === ouvert.id); return <BoiteCoffre key={`c${ouvert.id}`} fiche={f} genre={ouvert.genre} tout={tout} aujourdhui={aujourdhui} ouvrir={setBoite} fermer={fermer} supprimer={(l) => supprimer(l, ouvert.genre === 'pret' ? 'Prêt supprimé, avec ses mouvements' : 'Suivi supprimé')} />; }
      case 'solde': return <SaisieSolde fermer={fermer} />;
    }
  };
  return (
    <main className={`page page-finances${titre ? ' sous-f' : ''}`}>
      <header className="entete-f">
        <div className="fond-f"><Paysage moment="nuit" /></div>
        <div className="haut-f"><a className="bouton-menu" href="#/plus" aria-label="Menu"><Icone nom="tiroir" taille={25} /></a><a className="enseigne" href="#/" aria-label="Siloto"><Logo taille={30} /><span>Siloto</span></a>
          <a className="rond" href="#/recherche" aria-label="Recherche"><Icone nom="recherche" taille={22} /></a><Notifications t={toutes} aujourdhui={aujourdhui} /><a className="rond" href="#/reglages" aria-label="Réglages"><Icone nom="roue" taille={22} /></a></div>
        <div className="bas-f"><div><h1>{titre?.[0] ?? 'Finances'}</h1><p>{titre?.[1] ?? 'Gérez votre argent en toute sérénité'}</p></div>
          {AVEC_MOIS.includes(partie) && <div className="mois-f"><button type="button" aria-label="Mois précédent" onClick={() => setMois(decalerMois(mois, -1))}><Icone nom="avant" /></button><label><Icone nom="calendrier" taille={19} /><span aria-hidden="true">{nomMois(mois)}</span><input type="month" aria-label="Mois affiché" value={mois} onChange={(e) => /^\d{4}-\d{2}$/.test(e.target.value) && setMois(e.target.value)} onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* le navigateur garde sa propre saisie */ } }} /></label><button type="button" aria-label="Mois suivant" onClick={() => setMois(decalerMois(mois, 1))}><Icone nom="apres" /></button></div>}</div>
        <OngletsFinances adresse={adresse} />
      </header>
      {ecran()}
      {boites()}
      {efface && <Annulable key={efface.cle} texte={efface.texte} annuler={() => void (async () => { for (const f of efface.fiches) await saisir(f.type, f.id, 'restaurer'); })()} fin={() => setEfface(null)} />}
    </main>
  );
}

function Mois(p: Page) {
  const { tout, mois, aujourdhui, ouvrir } = p, ceMois = mois === aujourdhui.slice(0, 7), s = situation(tout, mois, ceMois ? aujourdhui : `${mois}-28`), epargne = totalEpargne(tout), prets = totalPrets(tout);
  const suivantes = prochaines(tout.recurrents, tout.mouvements, aujourdhui), passees = suivantes.filter((e) => e.jour < aujourdhui).length, aVenir = suivantes.filter((e) => e.jour >= aujourdhui).slice(0, 4), recentes = [...s.duMois].sort(plusRecentes).slice(0, 4);
  return <>
    {ceMois ? <Solde {...p} s={s} /> : <section className="carte emeraude solde-f" aria-label="Bilan du mois"><p>Revenus moins dépenses</p><p className="chiffre grand">{s.revenus === null || s.depense === null ? <span className="attente">Non renseigné</span> : euros(s.revenus - s.depense)}</p><p>{s.revenus === null || s.depense === null ? `Il manque ${s.revenus === null && s.depense === null ? 'les revenus et les dépenses' : s.revenus === null ? 'les revenus' : 'les dépenses'} de ce mois.` : `D’après les opérations notées en ${nomMois(mois).toLowerCase()}. Le solde disponible n’a de sens que pour le mois en cours.`}</p></section>}
    <div className="deux-f">
      <a className="carte flux" data-ton="revenu" href="#/finances/operations/revenus" aria-label="Revenus du mois"><span className="rond-f"><Icone nom="monte" taille={26} /></span><span><span>Revenus <small>(mois)</small></span><strong>{s.revenus === null ? <em>Rien de noté</em> : signes(s.revenus, '+')}</strong>{s.attendu.nombre > 0 && <small>{s.attendu.inconnus === s.attendu.nombre ? 'Attendu : montant inconnu' : `Encore attendu : ${euros(s.attendu.montant)}`}</small>}</span></a>
      <a className="carte flux" data-ton="depense" href="#/finances/operations/depenses" aria-label="Dépenses du mois"><span className="rond-f"><Icone nom="descend" taille={26} /></span><span><span>Dépenses <small>(mois)</small></span><strong>{s.depense === null ? <em>Rien de noté</em> : signes(s.depense, '−')}</strong>{s.rembourse > 0 && <small>{euros(s.rembourse)} remboursés, déjà déduits</small>}{s.prevu.nombre > 0 && <small>{s.prevu.inconnus === s.prevu.nombre ? 'Prévu : montant inconnu' : `Encore prévu : ${euros(s.prevu.montant)}`}</small>}</span></a>
    </div>
    <div className="grille-f">
      <Anneau {...p} />
      <div className="paire-f">
        <a className="carte emeraude resume-carte" href="#/finances/epargne" aria-label="Épargne"><Icone nom="pousse" taille={36} /><span><span className="nom-carte">Épargne</span><strong className="chiffre">{epargne.montant === null ? <em>Aucun objectif</em> : euros(epargne.montant)}</strong>{epargne.but !== null && <small>Objectif : {euros(epargne.but)}</small>}{epargne.but === null && epargne.nombre > 0 && <small>Sans objectif chiffré</small>}{epargne.sansDepart > 0 && <small>Une somme de départ manque</small>}</span><Icone nom="apres" />{epargne.part !== null && <span className="ligne-jauge"><Jauge part={epargne.part} nom="Progression de l’épargne" ton="or" /><b>{pour100(epargne.part)}</b></span>}</a>
        <a className="carte resume-carte pret-carte" href="#/finances/prets" aria-label="Prêts"><Icone nom="pret" taille={36} /><span><span className="nom-carte">Prêts</span><strong className="chiffre">{prets.montant === null ? <em>{prets.total ? 'Tout est remboursé' : 'Aucun prêt'}</em> : euros(prets.montant)}</strong>{prets.montant !== null && <small>Reste à récupérer</small>}</span><Icone nom="apres" />{prets.nombre > 0 && <span className="etiquette-f"><Icone nom="proches" taille={18} />{prets.nombre > 1 ? `${prets.nombre} prêts en cours` : 'Un prêt en cours'}</span>}</a>
      </div>
    </div>
    <section className="carte" aria-label="Budgets en cours"><Titre nom="Budgets en cours" icone="couches" lien="finances/budgets"><button type="button" className="rond petit-rond" aria-label="Ajouter un budget" onClick={() => ouvrir({ quoi: 'budget' })}><Icone nom="plus" /></button></Titre>
      {s.enveloppes.length ? <div className="budgets">{s.enveloppes.slice(0, 8).map((e) => <CarteBudget key={e.id} e={e} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</div> : <p className="rien-f">Trajets, courses, santé, passeport : fixez un montant à ne pas dépasser, et suivez ce qu’il reste.</p>}
    </section>
    <div className="colonnes moities serrees">
      <section className="carte" aria-label="Prochaines échéances"><Titre nom="Prochaines échéances" icone="calendrier" lien="finances/echeances" />{passees > 0 && <a className="avis-f lien-avis" href="#/finances/echeances"><Icone nom="info" /><span>{passees > 1 ? `${passees} échéances passées` : 'Une échéance passée'} à confirmer</span><Icone nom="apres" /></a>}{aVenir.length ? <ul className="liste-f">{aVenir.map((e) => <LigneEcheance key={e.recurrent.id + e.jour} e={e} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="rien-f">{tout.recurrents.length ? 'Rien de prévu dans les prochains jours.' : 'Loyer, factures, abonnements ou salaire : ajoutez-les une fois dans Échéances.'}</p>}</section>
      <section className="carte" aria-label="Dernières opérations"><Titre nom="Dernières opérations" icone="echange" lien="finances/operations" />{recentes.length ? <ul className="liste-f">{recentes.map((m) => <LigneOperation key={m.id} f={m} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="rien-f">Rien de noté pour ce mois.</p>}</section>
    </div>
  </>;
}
const signes = (c: number, s: string) => `${s} ${euros(c)}`;

function Solde({ tout, ouvrir, aujourdhui, s }: Page & { s: ReturnType<typeof situation> }) {
  const vieux = s.releve ? Math.round((Date.parse(aujourdhui) - Date.parse(s.releve.jour)) / 86_400_000) : 0, manquants = s.prevu.inconnus > 1 ? `${s.prevu.inconnus} échéances` : 'une échéance', oubliees = prochaines(tout.recurrents, tout.mouvements, aujourdhui, 0).filter((e) => e.jour < `${aujourdhui.slice(0, 7)}-01`).length;
  const Ligne = ({ nom, v, aide, sans = 'Non renseigné' }: { nom: string; v: number | null; aide: string; sans?: string }) => <div><dt>{nom}<small>{aide}</small></dt><dd>{v === null ? sans : euros(v)}</dd></div>;
  return (
    <section className="carte emeraude solde-f" aria-label="Solde disponible">
      <Icone nom="finances" taille={52} />
      <div><p>{s.solde !== null && !s.sur ? 'Solde disponible, estimation' : 'Solde disponible'}</p>
        <p className="chiffre grand">{s.solde === null || s.disponible === null ? <span className="attente">Non renseigné</span> : euros(s.disponible)}</p>
        {s.solde === null ? <p>Indiquez le solde de votre compte pour le connaître.{s.disponible !== null && ` D’après les seules opérations du mois, il resterait ${euros(s.disponible)}.`}</p> : <p>Votre solde, moins ce qui est prévu et réservé.{s.prevu.inconnus > 0 && ` Sans compter ${manquants} au montant inconnu.`}{vieux > 31 && ` Solde relevé il y a ${vieux} jours, à mettre à jour.`}</p>}</div>
      <div className="actions"><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'operation' })}><Icone nom="plus" />Ajouter une opération</button><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'solde' })}>{s.releve ? 'Mettre à jour mon solde' : 'Indiquer mon solde'}</button></div>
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
      {!parts.length ? <p className="rien-f">{depenses.some((m) => m.champs.jour.startsWith(mois)) ? 'Les dépenses de ce mois ont été entièrement remboursées.' : 'Aucune dépense notée ce mois-ci.'} Le graphique se remplit avec vos opérations réelles, jamais avec vos budgets.</p> : <div className="repartition-f">
        <div className="anneau-f"><svg viewBox="0 0 180 180" role="img" aria-label={`Dépenses du mois : ${segments.map((p, i) => `${p.nom} ${pc[i]} %`).join(', ')}`}>{segments.map((p) => { const l = p.part * TOUR, ecart = segments.length > 1 ? Math.min(2.5, l / 2) : 0, d = debut; debut += l; return <circle key={p.nom} cx="90" cy="90" r={R} className={`serie-${p.serie}${vise && vise !== p.nom ? ' estompe' : ''}`} strokeDasharray={`${l - ecart} ${TOUR - l + ecart}`} strokeDashoffset={-d} onPointerEnter={() => setVise(p.nom)} onPointerLeave={() => setVise(null)} onClick={() => { location.hash = p.nom === 'Autres catégories' && reste.length ? '#/finances/operations/depenses' : lien(p.nom); }} />; })}</svg>
          <p><strong>{euros(montre?.montant ?? total)}</strong><span>{montre?.nom ?? 'Total'}</span></p></div>
        <ul className="legende-f">{segments.map((p, i) => { const autres = p.nom === 'Autres catégories' && reste.length > 0, contenu = <><i className={`serie-${p.serie}`} /><Icone nom={autres ? 'suite' : iconeCategorie(p.nom, tout.enveloppes)} taille={21} /><span>{p.nom}</span><span className="pc">{pc[i]} %</span><b>{euros(p.montant)}</b></>; return <li key={p.nom} onPointerEnter={() => setVise(p.nom)} onPointerLeave={() => setVise(null)}>{autres ? <button type="button" aria-expanded={entier} onClick={() => setEntier(!entier)}>{contenu}</button> : <a href={lien(p.nom)}>{contenu}</a>}</li>; })}
          {entier && reste.map((p) => <li key={p.nom} className="sous-part"><a href={lien(p.nom)}><i /><Icone nom={iconeCategorie(p.nom, tout.enveloppes)} taille={19} /><span>{p.nom}</span><span className="pc">{pour100(p.part)}</span><b>{euros(p.montant)}</b></a></li>)}</ul>
      </div>}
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
