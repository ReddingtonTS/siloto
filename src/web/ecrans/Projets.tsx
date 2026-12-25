import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { deplacer, enOrdre, etapesDe, groupe, parPriorite, STATUTS, themeDe } from '../../partage/projets.ts';
import type { Coffre, Etape, Mouvement, OptionProjet, Projet } from '../../partage/types-fiches.ts';
import { visibles, type F } from '../composants.tsx';
import { Vide } from '../decor.tsx';
import { saisir, useFiches } from '../etat.ts';
import { useEditeur } from '../formulaire.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import { useEtroit } from '../panneaux.tsx';
import { Carte } from './projets/Carte.tsx';
import { BoiteOptions, Confirmer, court, edition, ICONES, nouveau, ranger, SaisieEtape, type Ouvert, type Tout } from './projets/commun.tsx';
import { SaisieCriteres, SaisieOption } from './projets/Comparer.tsx';
import { PaysageProjets } from './projets/decor.tsx';
import { BoiteListe, Defile } from './projets/Defile.tsx';
import { Fiche, RelierDepenses } from './projets/Fiche.tsx';
import { Propositions } from './projets/Propositions.tsx';
import { useBarreDuBas, useEffacer } from './sport/commun.tsx';

type Groupe = 'actif' | 'avenir' | 'termine';
const ICONES_FILTRE: Record<Groupe, NomIcone> = { actif: 'lire', avenir: 'calendrier', termine: 'valide' };

function Liste({ tout }: { tout: Tout }) {
  const [filtre, setFiltre] = useState<Groupe>('actif'), [tri, setTri] = useState<'moi' | 'priorite'>('moi'), [rangement, setRangement] = useState(false), [menu, setMenu] = useState(false), [glisse, setGlisse] = useState<{ id: string; ordre: string[] } | null>(null);
  const etroit = useEtroit(), dernier = useRef(glisse), ordonnes = enOrdre(tout.projets.filter((p) => !p.champs.archive)), de = (g: Groupe) => ordonnes.filter((p) => groupe(p.champs) === g);
  dernier.current = glisse;
  const base = de(filtre), montres = tri === 'priorite' ? parPriorite(base) : glisse ? glisse.ordre.flatMap((id) => base.find((p) => p.id === id) ?? []) : base, avenir = de('avenir'), archives = enOrdre(tout.projets.filter((p) => p.champs.archive));
  const ecrire = (ids: string[]) => ranger('projet', ids.flatMap((id) => ordonnes.find((p) => p.id === id) ?? []));
  const placer = (id: string, cible: string | undefined) => { if (cible) void ecrire(deplacer(ordonnes.map((p) => p.id), base.map((p) => p.id), id, cible)); };
  const libre = tri === 'moi' && base.length > 1;

  // Le glisser suit le doigt ou la souris. L'ordre n'est enregistré qu'au relâchement.
  const ecrireRef = useRef(ecrire); ecrireRef.current = ecrire;
  const saisie = (id: string) => (e: PointerEvent<HTMLButtonElement>) => { if (e.button) return; e.preventDefault(); e.currentTarget.focus(); setGlisse({ id, ordre: ordonnes.map((p) => p.id) }); };
  const enCours = glisse?.id;
  useEffect(() => {
    if (!enCours) return;
    const groupes = base.map((p) => p.id);
    let y = 0, x = 0, image = 0, dernierVu: string | undefined;
    // Une carte déjà échangée ne l'est pas de nouveau tant que le doigt est dessus : deux cartes de tailles différentes se croiseraient sans fin.
    const viser = () => { const c = document.elementsFromPoint(x, y).map((n) => n.closest<HTMLElement>('[data-projet]')).find(Boolean)?.dataset.projet; if (c !== dernierVu && c && c !== enCours) setGlisse((g) => g && { ...g, ordre: deplacer(g.ordre, g.ordre.filter((i) => groupes.includes(i)), g.id, c) }); dernierVu = c; };
    // Près d'un bord, la page défile toute seule.
    const defiler = () => { const v = y < 110 ? -9 : y > innerHeight - 130 ? 9 : 0; if (v && y) scrollBy(0, v); image = requestAnimationFrame(defiler); };
    const bouger = (e: globalThis.PointerEvent) => { x = e.clientX; y = e.clientY; viser(); }, fin = (garder: boolean) => () => { const g = dernier.current; setGlisse(null); if (garder && g) void ecrireRef.current(g.ordre); }, lacher = fin(true), annuler = fin(false), touche = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') annuler(); };
    addEventListener('pointermove', bouger); addEventListener('pointerup', lacher); addEventListener('pointercancel', annuler); addEventListener('keydown', touche); image = requestAnimationFrame(defiler);
    return () => { removeEventListener('pointermove', bouger); removeEventListener('pointerup', lacher); removeEventListener('pointercancel', annuler); removeEventListener('keydown', touche); cancelAnimationFrame(image); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enCours]);
  const clavier = (id: string, i: number) => (e: KeyboardEvent) => { const v = /^Arrow(Up|Left)$/.test(e.key) ? -1 : /^Arrow(Down|Right)$/.test(e.key) ? 1 : 0; if (v) { e.preventDefault(); placer(id, base[i + v]?.id); } };

  // Sur téléphone, on glisse d'un projet à l'autre. Pour les ranger, ils se remettent les uns sous les autres.
  const defile = etroit && !rangement && montres.length > 0, nomListe = filtre === 'termine' ? 'Projets terminés' : `Projets ${STATUTS.find(([s]) => s === filtre)![1].toLowerCase()}`;
  const cartes = montres.map((p, i) => {
    const monter = libre && i > 0 ? () => placer(p.id, base[i - 1]!.id) : undefined, descendre = libre && i < base.length - 1 ? () => placer(p.id, base[i + 1]!.id) : undefined;
    return <Carte key={p.id} p={p} tout={tout} enMain={glisse?.id === p.id} ranger={rangement} prise={libre && !defile ? { saisir: saisie(p.id), clavier: clavier(p.id, i) } : null} monter={monter} descendre={descendre} />;
  });
  const lesArchives = archives.length > 0 && <details className="panneau archives-pr"><summary>Projets archivés ({archives.length})</summary><ul>{archives.map((p) => <li key={p.id}><a href={`#/projets/${p.id}`}>{p.champs.nom}</a><button type="button" className="bouton" aria-label={`Sortir ${p.champs.nom} des archives`} onClick={() => void saisir('projet', p.id, 'modifier', { archive: false })}>Reprendre</button></li>)}</ul></details>;
  const creer = () => tout.ouvrir({ quoi: 'nouveau' });
  return (
    <>
      {etroit ? <header className="tete-liste-pr"><h1>Mes projets</h1>{rangement ? <button type="button" className="bouton principal" onClick={() => setRangement(false)}>Terminer</button> : <>
        {(base.length > 1 || archives.length > 0) && <button type="button" className="rond" aria-label="Afficher et ranger" onClick={() => setMenu(true)}><Icone nom="suite" /></button>}
        <button type="button" className="rond ajout-pr" aria-label="Nouveau projet" onClick={creer}><Icone nom="plus" taille={26} /></button></>}</header>
      : <header className="entete-fa"><PaysageProjets /><span className="rond-s"><Icone nom="couches" taille={30} /></span><h1>Mes projets</h1><p>Les grands chantiers de ma vie, étape par étape.</p><button type="button" className="bouton principal" onClick={creer}><Icone nom="plus" />Nouveau projet</button></header>}
      <div className="outils-pr">
        <div role="group" aria-label="Filtrer les projets">{STATUTS.map(([s, nom]) => <button type="button" key={s} className="bouton" aria-pressed={filtre === s} onClick={() => { setFiltre(s); if (etroit) setRangement(false); }}><Icone nom={ICONES_FILTRE[s]} taille={18} />{s === 'termine' ? 'Terminés' : nom} ({de(s).length})</button>)}</div>
        {!etroit && base.length > 1 && <div><button type="button" className="bouton" aria-pressed={rangement} disabled={tri !== 'moi'} onClick={() => setRangement(!rangement)}><Icone nom="ordre" taille={18} />{rangement ? 'Terminer' : 'Réorganiser'}</button><div className="tri-pr"><select aria-label="Affichage" value={tri} onChange={(e) => { setTri(e.target.value as 'moi'); setRangement(false); }}><option value="moi">Mon ordre</option><option value="priorite">Par priorité</option></select></div></div>}
      </div>
      {defile ? <Defile key={filtre} nom={nomListe} ids={montres.map((p) => p.id)}>{cartes}</Defile> : montres.length ? <section aria-label={nomListe} className={`grille-pr${glisse ? ' glisse' : ''}${rangement ? ' resserree' : ''}`}>{cartes}</section> : <section className="panneau"><Vide>{!tout.projets.length ? 'Donnez un nom à votre projet. Tout le reste est facultatif.' : filtre === 'actif' ? 'Aucun projet en cours pour le moment.' : filtre === 'avenir' ? 'Aucun projet à venir pour le moment.' : 'Aucun projet terminé pour le moment.'}</Vide></section>}
      {!etroit && filtre === 'actif' && avenir.length > 0 && <section className="prochains-pr" aria-label="Mes prochains projets"><div className="titre-s"><Icone nom="objectif" taille={28} /><h2>Mes prochains projets</h2></div><ul>{avenir.map((p) => <li key={p.id}><a href={`#/projets/${p.id}`}><span className="tuile-pr"><Icone nom={ICONES[themeDe(p.champs)]} taille={24} /></span><strong>{p.champs.nom}</strong>{(p.champs.debut || p.champs.fin) && <small>{p.champs.debut ? `Début : ${court(p.champs.debut)}` : `Échéance : ${court(p.champs.fin!)}`}</small>}<Icone nom="apres" taille={20} /></a></li>)}</ul></section>}
      {!etroit && lesArchives}
      {menu && <BoiteListe tri={tri} trier={setTri} reorganiser={base.length > 1 ? () => { setTri('moi'); setRangement(true); } : null} archives={lesArchives} fermer={() => setMenu(false)} />}
    </>
  );
}

export function Projets({ adresse }: { adresse: string }) {
  const f = { projet: useFiches('projet'), etape: useFiches('etape'), coffre: useFiches('coffre'), mouvement: useFiches('mouvement'), optionProjet: useFiches('optionProjet') };
  const editeur = useEditeur(), effacement = useEffacer(), [o, setO] = useState<Ouvert | null>(null), [, page = '', code = ''] = adresse.split('/');
  useBarreDuBas();
  if (Object.values(f).some((x) => !x)) return null;
  const coffres = visibles<Coffre>(f.coffre), projets = visibles<Projet>(f.projet);
  const tout: Tout = { projets, etapes: visibles<Etape>(f.etape), coffres, mouvements: visibles<Mouvement>(f.mouvement), options: visibles<OptionProjet>(f.optionProjet), modifier: (p, partie) => editeur.ouvrir(edition({ coffres, projets }, p, partie)), fait: (id, mot, annuler) => void effacement.retirer(id, mot, async () => {}, annuler), ouvrir: (x) => (x.quoi === 'nouveau' ? editeur.ouvrir(nouveau({ coffres, projets })) : setO(x)) };
  const fermer = () => setO(null), choisi = tout.projets.find((p) => p.id === page);
  const retirer = (type: 'projet' | 'etape' | 'optionProjet', id: string, mot: string) => { fermer(); void effacement.retirer(id, mot, () => saisir(type, id, 'supprimer'), () => saisir(type, id, 'restaurer')); };
  const boite = () => {
    // La fiche relue à chaque rendu : la boîte montre toujours l'état enregistré.
    const p = o?.p && tout.projets.find((x) => x.id === o.p.id);
    if (!o || !p) return null;
    const siens = enOrdre(tout.projets.filter((x) => !x.champs.archive && groupe(x.champs) === groupe(p.champs))), i = siens.findIndex((x) => x.id === p.id), tous = enOrdre(tout.projets.filter((x) => !x.champs.archive));
    const vers = (cible: F<Projet> | undefined) => cible && i >= 0 ? () => void ranger('projet', deplacer(tous.map((x) => x.id), siens.map((x) => x.id), p.id, cible.id).flatMap((id) => tous.find((x) => x.id === id) ?? [])) : undefined;
    switch (o.quoi) {
      case 'options': return <BoiteOptions key="options" p={p} tout={tout} fermer={fermer} monter={vers(siens[i - 1])} descendre={vers(siens[i + 1])} fait={(mot, annuler) => void effacement.retirer(p.id, mot, async () => {}, annuler)} />;
      case 'archiver': return <Confirmer key="archiver" titre={`Archiver ${p.champs.nom} ?`} texte="Il quittera la page, le Planning et l’accueil. Vous le retrouverez en bas de Mes projets, avec tout son contenu." oui="Archiver le projet" fermer={fermer} faire={() => { fermer(); void effacement.retirer(p.id, 'Projet archivé', () => saisir('projet', p.id, 'modifier', { archive: true }), () => saisir('projet', p.id, 'modifier', { archive: false })); if (page) location.hash = '#/projets'; }} />;
      case 'supprimer': return <Confirmer key="supprimer" titre={`Supprimer ${p.champs.nom} ?`} texte="Il restera 30 jours dans la corbeille, dans Réglages, avec ses étapes et sa photo. Les dépenses et l’épargne de Finances ne changent pas." oui="Supprimer le projet" fermer={fermer} faire={() => { retirer('projet', p.id, 'Projet supprimé'); if (page) location.hash = '#/projets'; }} />;
      case 'etape': return <SaisieEtape key="etape" p={p} siennes={etapesDe(p.id, tout.etapes)} fiche={o.fiche} fermer={fermer} supprimer={() => retirer('etape', o.fiche!.id, 'Étape supprimée')} />;
      case 'depenses': return <RelierDepenses key="depenses" p={p} tout={tout} fermer={fermer} />;
      case 'option': return <SaisieOption key="option" p={p} genre={o.genre} fiche={o.fiche} tout={tout} fermer={fermer} supprimer={() => retirer('optionProjet', o.fiche!.id, 'Élément supprimé')} />;
      case 'criteres': return <SaisieCriteres key="criteres" p={p} fermer={fermer} />;
    }
  };
  return (
    <main className="page page-sport page-projets">
      {page === 'propositions' ? <Propositions code={code} projets={tout.projets} /> : choisi ? <Fiche key={choisi.id} p={choisi} tout={tout} /> : <Liste tout={tout} />}
      {editeur.rendu}{boite()}{effacement.message}
    </main>
  );
}
