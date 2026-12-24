import { useState } from 'react';
import { enOrdre, lirePropositions } from '../../../partage/projets.ts';
import type { Etape, Projet } from '../../../partage/types-fiches.ts';
import type { F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';

const plat = (t: string) => t.trim().toLowerCase();
/** Des projets écrits dans un lien. Tout se relit et se décoche avant d'être ajouté ; un projet du même nom n'est jamais doublé. */
export function Propositions({ code, projets }: { code: string; projets: F<Projet>[] }) {
  const l = lirePropositions(code), [non, setNon] = useState<Set<string>>(new Set()), [occupe, setOccupe] = useState(false);
  const deja = new Set(projets.map((p) => plat(p.champs.nom))), basculer = (k: string) => setNon((a) => { const n = new Set(a); if (!n.delete(k)) n.add(k); return n; });
  const retour = <header className="entete-h"><a href="#/projets" aria-label="Revenir aux projets"><Icone nom="avant" taille={26} /></a><h1>Projets proposés</h1></header>;
  if (!l) return <>{retour}<section className="panneau"><p>Ce lien est incomplet ou illisible. Rien n’a été ajouté.</p></section></>;
  const gardes = l.map((p, i) => ({ ...p, i })).filter((p) => !non.has(`${p.i}`) && !deja.has(plat(p.nom)));
  const ajouter = async () => {
    setOccupe(true);
    // Ils passent devant, dans l'ordre du lien. Les projets déjà là suivent, dans l'ordre actuel.
    const ids = gardes.map(() => crypto.randomUUID()), creeLe = new Date().toISOString();
    for (const [n, p] of gardes.entries()) {
      await saisir('projet', ids[n]!, 'modifier', { nom: p.nom, description: p.description || null, categorie: p.categorie || null, statut: 'actif', rang: n, creeLe } satisfies Projet);
      for (const [k, titre] of (p.etapes ?? []).filter((_, j) => !non.has(`${p.i}.${j}`)).entries()) await saisir('etape', crypto.randomUUID(), 'modifier', { parentId: ids[n]!, titre, rang: k, creeLe } satisfies Etape);
    }
    for (const [n, p] of enOrdre(projets).entries()) await saisir('projet', p.id, 'modifier', { rang: gardes.length + n });
    location.replace('#/projets');
  };
  return (
    <>{retour}
      <section className="panneau"><p>Décochez ce que vous ne voulez pas. Rien n’est enregistré avant « Ajouter », et tout reste modifiable ensuite. Aucune étape n’est comptée comme faite.</p></section>
      {l.map((p, i) => { const la = deja.has(plat(p.nom)), actif = !la && !non.has(`${i}`); return (
        <section className="panneau proposition-pr" key={i} aria-label={p.nom}><label className="case"><input type="checkbox" checked={actif} disabled={la} onChange={() => basculer(`${i}`)} /><strong>{p.nom}</strong></label>
          {la ? <p className="discret">Vous avez déjà un projet de ce nom. Il ne change pas.</p> : <>{p.categorie && <small>{p.categorie}</small>}{p.description && <p>{p.description}</p>}{actif && <ul>{(p.etapes ?? []).map((e, j) => <li key={j}><label className="case"><input type="checkbox" checked={!non.has(`${i}.${j}`)} onChange={() => basculer(`${i}.${j}`)} />{e}</label></li>)}</ul>}</>}</section>
      ); })}
      <div className="actions"><button type="button" className="bouton principal" disabled={!gardes.length || occupe} onClick={() => void ajouter()}><Icone nom="plus" />Ajouter {gardes.length > 1 ? `ces ${gardes.length} projets` : 'ce projet'}</button><a className="bouton" href="#/projets">Ne rien ajouter</a></div>
    </>
  );
}
