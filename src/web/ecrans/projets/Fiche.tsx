import { useRef, useState, type FormEvent } from 'react';
import { auNet } from '../../../partage/remboursements.ts';
import { estDepense } from '../../../partage/finances.ts';
import { etapesDe, PRIORITES, themeDe } from '../../../partage/projets.ts';
import type { Etape, Projet } from '../../../partage/types-fiches.ts';
import { Boite, euros, useEnvoi, type F } from '../../composants.tsx';
import { changer, saisir } from '../../etat.ts';
import { jourLong } from '../../formulaire.tsx';
import { Icone, type NomIcone } from '../../icones.tsx';
import { Sommes } from './Carte.tsx';
import { Comparer } from './Comparer.tsx';
import { ajouterEtape, Avancement, Badge, cocher, court, Couverture, ranger, type Tout } from './commun.tsx';

const Titre = ({ icone, nom }: { icone: NomIcone; nom: string }) => <div className="titre-s"><Icone nom={icone} taille={28} /><h2>{nom}</h2></div>;

/** Plusieurs étapes s'écrivent à la suite : le champ se vide et garde le curseur. */
function AjoutEtape({ p, siennes }: { p: F<Projet>; siennes: F<Etape>[] }) {
  const champ = useRef<HTMLInputElement>(null), [erreur, setErreur] = useState('');
  const envoi = async (x: FormEvent<HTMLFormElement>) => {
    x.preventDefault();
    const f = x.currentTarget, d = new FormData(f), titre = String(d.get('titre')).trim();
    if (!titre) return champ.current?.focus();
    try { await ajouterEtape(p.id, siennes, { titre, jour: String(d.get('jour')) || null }); setErreur(''); f.reset(); champ.current?.focus(); } catch { setErreur('L’étape n’a pas pu être enregistrée. Réessayez.'); }
  };
  return <form className="ajout-p2" onSubmit={(x) => void envoi(x)}><label>Nouvelle étape<input ref={champ} name="titre" maxLength={200} autoComplete="off" /></label><label>Échéance, facultative<input type="date" name="jour" /></label><button className="bouton"><Icone nom="plus" taille={18} />Ajouter l'étape</button>{erreur && <p role="alert">{erreur}</p>}</form>;
}

function LigneEtape({ e, i, siennes, p, tout }: { e: F<Etape>; i: number; siennes: F<Etape>[]; p: F<Projet>; tout: Tout }) {
  const c = e.champs, vers = (n: number) => { const l = siennes.filter((x) => x.id !== e.id); l.splice(n, 0, e); void ranger('etape', l); };
  const sous = (n: number) => void changer('etape', e.id, (a) => ({ sousTaches: ((a.sousTaches ?? []) as NonNullable<Etape['sousTaches']>).map((s, j) => (j === n ? { ...s, faite: !s.faite } : s)) }));
  return (
    <li className="etape-p2">
      <label><input type="checkbox" aria-label={c.titre} checked={!!c.faite} onChange={() => cocher(e.id)} /><span><strong className={c.faite ? 'fini' : undefined}>{c.titre}</strong>{c.jour && <small>{court(c.jour)}</small>}</span></label>
      <div className="gestes-p2"><button type="button" className="rond nu" aria-label={`Monter l'étape ${c.titre}`} disabled={!i} onClick={() => vers(i - 1)}><Icone nom="monte" taille={18} /></button><button type="button" className="rond nu" aria-label={`Descendre l'étape ${c.titre}`} disabled={i === siennes.length - 1} onClick={() => vers(i + 1)}><Icone nom="descend" taille={18} /></button><button type="button" className="rond nu" aria-label={`Modifier l'étape ${c.titre}`} onClick={() => tout.ouvrir({ quoi: 'etape', p, fiche: e })}><Icone nom="modifier" taille={18} /></button></div>
      {c.description && <p className="note-fa">{c.description}</p>}
      {(c.sousTaches ?? []).length > 0 && <ul aria-label={`Sous-tâches, ${c.titre}`}>{c.sousTaches!.map((s, n) => <li key={n}><label><input type="checkbox" checked={!!s.faite} onChange={() => sous(n)} /><span className={s.faite ? 'fini' : undefined}>{s.titre}</span></label></li>)}</ul>}
    </li>
  );
}

export function Fiche({ p, tout }: { p: F<Projet>; tout: Tout }) {
  const c = p.champs, siennes = etapesDe(p.id, tout.etapes), ids = new Set(c.mouvementIds ?? []), depenses = auNet(tout.mouvements).filter((m) => ids.has(m.id) && estDepense(m.champs)).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour));
  const infos: [string, string | null | undefined][] = [['Catégorie', c.categorie], ['Priorité', PRIORITES.find(([k]) => k === c.priorite)?.[1]], ['Début', c.debut && jourLong(c.debut)], ['Échéance', c.fin && jourLong(c.fin)]], dites = infos.filter(([, v]) => v);
  const comparer = themeDe(c) === 'auto' || tout.options.some((o) => o.champs.parentId === p.id);
  return (
    <>
      <header className="tete-pr"><Couverture p={p} /><a className="retour-pr" href="#/projets" aria-label="Revenir aux projets"><Icone nom="avant" taille={26} /></a><Badge statut={c.statut} /><h1>{c.nom}</h1></header>
      <div className="actions"><button type="button" className="bouton principal" onClick={() => tout.modifier(p)}><Icone nom="modifier" />Modifier le projet</button>{c.statut === 'termine' ? <button type="button" className="bouton" onClick={() => void saisir('projet', p.id, 'modifier', { statut: 'actif' })}>Rouvrir</button> : <button type="button" className="bouton" onClick={() => void saisir('projet', p.id, 'modifier', { statut: c.statut === 'avenir' ? 'actif' : 'termine' })}><Icone nom={c.statut === 'avenir' ? 'lire' : 'coche'} />{c.statut === 'avenir' ? 'Commencer' : 'Marquer comme terminé'}</button>}<button type="button" className="bouton" onClick={() => tout.ouvrir({ quoi: 'options', p })}><Icone nom="suite" />Photo et options</button></div>
      <div className="deux-p2">
        <section className="panneau" aria-label="Étapes">
          <Titre icone="liste" nom="Étapes" /><Avancement etapes={siennes} />
          {siennes.length > 0 && <ol>{siennes.map((e, i) => <LigneEtape key={e.id} e={e} i={i} siennes={siennes} p={p} tout={tout} />)}</ol>}
          <AjoutEtape p={p} siennes={siennes} />
        </section>
        <div className="cote-p2">
          <section className="panneau" aria-label="Budget et épargne">
            <Titre icone="pieces" nom="Budget et épargne" />
            {c.coffreId || c.budgetCentimes != null ? <Sommes p={p} tout={tout} /> : <p className="rien-fa">Aucun budget ni épargne pour le moment. Ils s’ajoutent avec « Modifier le projet ».</p>}
            {depenses.length > 0 && <><p className="total-p2"><span>Dépenses reliées</span><b>{euros(depenses.reduce((t, m) => t + m.champs.montantCentimes, 0))}</b></p><ul className="depenses-p2">{depenses.map((m) => <li key={m.id}><span>{m.champs.libelle || m.champs.categorie || 'Dépense'}<small>{court(m.champs.jour)}</small></span><b>{euros(m.champs.montantCentimes)}</b></li>)}</ul></>}
            <button type="button" className="bouton" onClick={() => tout.ouvrir({ quoi: 'depenses', p })}><Icone nom="lien" />{depenses.length ? 'Changer les dépenses reliées' : 'Relier des dépenses de Finances'}</button>
          </section>
          {(c.description || c.objectif || c.note || c.lien || dites.length > 0) && <section className="panneau" aria-label="Le projet">
            <Titre icone="couches" nom="Le projet" />
            {c.description && <p className="note-fa">{c.description}</p>}{c.objectif && <div><small>But recherché</small><p className="note-fa">{c.objectif}</p></div>}{c.note && <div><small>Notes</small><p className="note-fa">{c.note}</p></div>}
            {dites.length > 0 && <dl className="infos-p2">{dites.map(([nom, v]) => <div key={nom}><dt>{nom}</dt><dd>{v}</dd></div>)}</dl>}
            {c.lien && <a className="bouton" href={c.lien} target="_blank" rel="noopener noreferrer">Ouvrir le lien</a>}
          </section>}
        </div>
      </div>
      {comparer && <Comparer p={p} tout={tout} />}
    </>
  );
}

/** Choisit des dépenses déjà notées dans Finances. Le projet n'en garde que la référence. */
export function RelierDepenses({ p, tout, fermer }: { p: F<Projet>; tout: Tout; fermer: () => void }) {
  const [choix, setChoix] = useState(() => new Set(p.champs.mouvementIds ?? [])), [cherche, setCherche] = useState('');
  const l = auNet(tout.mouvements).filter((m) => estDepense(m.champs)).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour)), plat = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const vus = l.filter((m) => plat(`${m.champs.libelle ?? ''} ${m.champs.categorie ?? ''} ${m.champs.jour}`).includes(plat(cherche.trim()))).sort((a, b) => Number(choix.has(b.id)) - Number(choix.has(a.id))).slice(0, 60);
  const { envoi, erreur } = useEnvoi(async () => { await saisir('projet', p.id, 'modifier', { mouvementIds: [...choix] }); }, fermer);
  return (
    <Boite titre="Dépenses reliées" fermer={fermer}><form onSubmit={envoi}>
      {l.length > 0 ? <><label>Rechercher une dépense<input type="search" value={cherche} onChange={(e) => setCherche(e.target.value)} autoComplete="off" /></label>
        <ul className="depenses-p2">{vus.map((m) => <li key={m.id}><label className="case"><input type="checkbox" checked={choix.has(m.id)} onChange={() => setChoix((a) => { const n = new Set(a); if (!n.delete(m.id)) n.add(m.id); return n; })} /><span>{m.champs.libelle || m.champs.categorie || 'Dépense'}<small>{court(m.champs.jour)}</small></span></label><b>{euros(m.champs.montantCentimes)}</b></li>)}</ul>{l.length > vus.length && <p className="discret">{vus.length} dépenses montrées sur {l.length}. Recherchez pour trouver les autres.</p>}</> : <p>Aucune dépense n’est notée dans Finances.</p>}
      <p className="discret">Les dépenses restent dans Finances. Rien n’y est modifié ni compté deux fois.</p>{erreur}
      {l.length > 0 && <div className="actions"><button className="bouton principal">Enregistrer</button></div>}
    </form></Boite>
  );
}
