import { useState } from 'react';
import { etatCoffre, etatPret, type StatutPret } from '../../../partage/finances.ts';
import type { Coffre, TypeFiche } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, euros, texte, useEnvoi, type F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { Bas, centimes, connu, corriger, Jauge, jourEntier, LigneOperation, maintenant, Montant, Pastille, plusRecentes, positif, pour100, type Page, type Tout } from './commun.tsx';

const STATUTS: Record<StatutPret, string> = { enCours: 'En cours', partiel: 'Partiellement remboursé', rembourse: 'Remboursé' };
export const epargnes = (t: Tout) => t.coffres.filter((c) => c.champs.genre === 'epargne').map((c) => ({ ...c, etat: etatCoffre(c, t.mouvements) }));
export const prets = (t: Tout) => t.coffres.filter((c) => c.champs.genre === 'pret').map((c) => ({ ...c, etat: etatPret(c, t.mouvements) })).sort((a, b) => (b.etat.jour ?? '').localeCompare(a.etat.jour ?? ''));
/** Total épargné, et progression des seuls projets qui ont un objectif. */
export function totalEpargne(t: Tout) {
  const l = epargnes(t), vises = l.filter((c) => c.champs.objectifCentimes);
  const somme = (x: typeof l) => x.reduce((s, c) => s + (c.etat.montant ?? 0), 0), but = vises.reduce((s, c) => s + c.champs.objectifCentimes!, 0);
  return { nombre: l.length, montant: l.length ? somme(l) : null, but: vises.length ? but : null, part: vises.length ? Math.max(0, vises.reduce((s, c) => s + Math.min(c.etat.montant ?? 0, c.champs.objectifCentimes!), 0)) / but : null, sansDepart: l.filter((c) => c.champs.departCentimes == null).length, sansObjectif: l.length - vises.length };
}
export function totalPrets(t: Tout) { const l = prets(t).filter((p) => p.etat.statut !== 'rembourse'); return { nombre: l.length, montant: l.length ? l.reduce((s, p) => s + (p.etat.reste ?? 0), 0) : null, total: prets(t).length }; }

export function Epargne({ tout, ouvrir }: Page) {
  const l = epargnes(tout), t = totalEpargne(tout), libres = tout.mouvements.filter((m) => (m.champs.sens === 'epargne' || m.champs.sens === 'retrait') && !l.some((c) => c.id === m.champs.coffreId));
  return (
    <section className="section" aria-label="Épargne">
      <div className="carte emeraude"><p>Épargne actuelle</p><p className="chiffre grand">{t.montant === null ? <span className="attente">Non renseigné</span> : euros(t.montant)}</p>{t.sansDepart > 0 && <p>{t.sansDepart > 1 ? `${t.sansDepart} sommes de départ ne sont pas renseignées` : 'Une somme de départ n’est pas renseignée'} : le total réel peut être plus élevé.</p>}</div>
      <div className="actions"><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'coffre', genre: 'epargne' })}><Icone nom="plus" />Ajouter un objectif d’épargne</button></div>
      {!l.length && <p className="carte rien-f">Un projet, une réserve : créez un objectif, puis notez vos versements et vos retraits. Ils ne comptent jamais comme des dépenses.</p>}
      <div className="budgets larges">{l.map((c) => {
        const but = c.champs.objectifCentimes, m = c.etat.montant ?? 0;
        return <article className="carte" key={c.id} aria-label={c.champs.nom}>
          <button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'coffre', id: c.id, genre: 'epargne' })}><Pastille icone="pousse" ton="epargne" /><span className="corps-f"><strong>{c.champs.nom}</strong><small>{but ? `Objectif : ${euros(but)}` : 'Sans objectif'}</small></span><Icone nom="apres" /></button>
          <p className="chiffre">{euros(m)}</p>
          {but && <span className="ligne-jauge"><Jauge part={m >= but ? 1 : m / but} nom={`Progression, ${c.champs.nom}`} ton="or" /><b>{pour100(Math.max(0, m) / but)}</b></span>}
          <div className="actions"><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', coffre: c, sens: 'epargne' })}><Icone nom="plus" />Verser</button><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', coffre: c, sens: 'retrait' })}><Icone nom="moins" />Retirer</button></div>
        </article>;
      })}</div>
      {libres.length > 0 && <p className="note-f">{libres.length > 1 ? `${libres.length} mouvements` : 'Un mouvement'} d’épargne sans objectif en place. À retrouver dans l’<a href="#/finances/operations/epargne">historique</a>.</p>}
    </section>
  );
}

export function Prets({ tout, ouvrir }: Page) {
  const l = prets(tout), t = totalPrets(tout), dettes = tout.coffres.filter((c) => c.champs.genre === 'dette');
  const liste = (nom: string, x: typeof l) => x.length > 0 && <section className="section serre" aria-label={nom}><h2>{nom}</h2><div className="budgets larges">{x.map((p) => (
    <article className="carte" key={p.id} aria-label={`Prêt à ${p.champs.nom}`}>
      <button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'coffre', id: p.id, genre: 'pret' })}><Pastille icone="personne" ton="pret" /><span className="corps-f"><strong>{p.champs.nom}</strong><small>{STATUTS[p.etat.statut]}{p.etat.jour ? `, prêté le ${jourEntier(p.etat.jour)}` : ''}</small></span><Icone nom="apres" /></button>
      {p.etat.statut !== 'rembourse' && <p><span className="chiffre">{connu(p.etat.reste)}</span> <span className="discret">à récupérer sur {connu(p.etat.prete)}</span></p>}
      {p.etat.prete !== null && <span className="ligne-jauge"><Jauge part={Math.min(1, p.etat.rendu / p.etat.prete)} nom={`Part remboursée, ${p.champs.nom}`} ton="petrole" /><b>{pour100(Math.min(1, p.etat.rendu / p.etat.prete))}</b></span>}
      {p.etat.statut !== 'rembourse' && <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', coffre: p, sens: 'rendu' })}>Noter un remboursement</button>}
    </article>))}</div></section>;
  return (
    <section className="section" aria-label="Prêts">
      <div className="carte emeraude"><p>Reste à récupérer</p><p className="chiffre grand">{t.montant === null ? <span className="attente">{t.total ? 'Tout est remboursé' : 'Aucun prêt noté'}</span> : euros(t.montant)}</p>{t.nombre > 0 && <p>{t.nombre > 1 ? `${t.nombre} prêts en cours` : 'Un prêt en cours'}. Cet argent n’est ni une dépense, ni disponible.</p>}</div>
      <div className="actions"><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'coffre', genre: 'pret' })}><Icone nom="plus" />Ajouter un prêt</button></div>
      {liste('À récupérer', l.filter((p) => p.etat.statut !== 'rembourse'))}{liste('Remboursés', l.filter((p) => p.etat.statut === 'rembourse'))}
      {dettes.length > 0 && <section className="section serre" aria-label="Anciennes dettes"><h2>Anciennes dettes</h2><p className="note-f">Notées dans la version précédente. Elles sont conservées telles quelles et ne sont pas comptées dans vos prêts.</p><ul className="carte liste-f">{dettes.map((c) => <li key={c.id}><button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'coffre', id: c.id, genre: 'dette' })}><Pastille icone="dette" ton="neutre" /><span className="corps-f"><strong>{c.champs.nom}</strong><small>Reste à rembourser</small></span><span className="somme">{connu(etatCoffre(c, tout.mouvements).montant)}</span></button></li>)}</ul></section>}
    </section>
  );
}

/** Une épargne, un prêt, ou une ancienne dette : ce qui a été noté, son historique, et de quoi le corriger. */
export function BoiteCoffre({ fiche, genre, tout, aujourdhui, ouvrir, fermer, supprimer }: { fiche?: F<Coffre> | undefined; genre: Coffre['genre']; tout: Tout; aujourdhui: string; ouvrir: Page['ouvrir']; fermer: () => void; supprimer: (fiches: { type: TypeFiche; id: string }[]) => void }) {
  const c = fiche?.champs, pret = genre === 'pret', p = fiche && pret ? etatPret(fiche, tout.mouvements) : null, depart = p?.depart[0], [modifier, setModifier] = useState(!fiche);
  const historique = tout.mouvements.filter((m) => m.champs.coffreId === fiche?.id).sort(plusRecentes), etat = fiche && !pret ? etatCoffre(fiche, tout.mouvements) : null;
  const { envoi, erreur } = useEnvoi(async (d) => {
    const commun = { nom: texte(d, 'nom'), genre, commentaire: texte(d, 'commentaire'), ...(fiche ? {} : { creeLe: maintenant() }) }, id = fiche?.id ?? crypto.randomUUID();
    if (!pret) {
      await saisir('coffre', id, 'modifier', { ...commun, departCentimes: centimes(d, 'depart'), ...(genre === 'epargne' ? { objectifCentimes: centimes(d, 'objectif') || null } : {}) });
    } else {
      const montantCentimes = positif(d, 'montant'), jour = String(d.get('jour'));
      if (jour > aujourdhui) throw new ErreurSaisie('La date du prêt ne peut pas être à venir.');
      await saisir('coffre', id, 'modifier', commun);
      if (depart) await corriger(depart, { montantCentimes, jour });
      else await saisir('mouvement', crypto.randomUUID(), 'modifier', { sens: 'pret', montantCentimes, jour, coffreId: id, horsSolde: d.get('autreCompte') !== null ? true : null, creeLe: maintenant() });
    }
  }, () => (fiche ? setModifier(false) : fermer()));
  // Supprimer un prêt retire aussi ses mouvements : ils n'ont plus de sens sans lui. Tout part ensemble à la corbeille, et revient ensemble.
  const effacer = fiche && (() => supprimer([{ type: 'coffre', id: fiche.id }, ...(pret ? historique.map((m) => ({ type: 'mouvement' as const, id: m.id })) : [])]));
  return (
    <Boite titre={c ? c.nom : pret ? 'Nouveau prêt' : 'Nouvel objectif d’épargne'} fermer={fermer}>
      <div className="section">
        {p && <dl className="fiche-f trois-f"><div><dt>Prêté</dt><dd>{connu(p.prete)}</dd></div><div><dt>Remboursé</dt><dd>{p.retours.length ? euros(p.rendu) : 'Rien pour l’instant'}</dd></div><div><dt>Reste à récupérer</dt><dd><strong>{connu(p.reste)}</strong></dd></div><div><dt>Statut</dt><dd>{STATUTS[p.statut]}</dd></div><div><dt>Date du prêt</dt><dd>{p.jour ? jourEntier(p.jour) : 'Non renseigné'}</dd></div></dl>}
        {p && p.enTrop > 0 && <p className="avis-f"><Icone nom="info" />{euros(p.enTrop)} reçus en plus du montant prêté. Vérifiez les remboursements notés.</p>}
        {etat && <dl className="fiche-f trois-f"><div><dt>{genre === 'epargne' ? 'Solde actuel' : 'Reste à rembourser'}</dt><dd><strong>{connu(etat.montant)}</strong></dd></div>{genre === 'epargne' && <><div><dt>Objectif</dt><dd>{connu(c!.objectifCentimes)}</dd></div><div><dt>Somme de départ</dt><dd>{connu(c!.departCentimes)}</dd></div></>}</dl>}
        {c?.commentaire && !modifier && <p>{c.commentaire}</p>}
        {fiche && !modifier && <div className="actions">
          {genre === 'epargne' && <><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'operation', coffre: fiche, sens: 'epargne' })}>Verser</button><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', coffre: fiche, sens: 'retrait' })}>Retirer</button></>}
          {pret && p!.statut !== 'rembourse' && <button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'operation', coffre: fiche, sens: 'rendu' })}>Noter un remboursement</button>}
          {genre === 'dette' && <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', coffre: fiche, sens: 'remboursement' })}>Noter un remboursement</button>}
          <button type="button" className="bouton" onClick={() => setModifier(true)}><Icone nom="modifier" />Modifier</button></div>}
        {modifier && <form onSubmit={envoi}>
          <label>{pret ? 'Personne concernée' : 'Nom'}<input name="nom" required maxLength={100} defaultValue={c?.nom} /></label>
          {pret ? <><Montant titre="Montant prêté, en euros" valeur={depart?.champs.montantCentimes} requis /><label>Date du prêt<input name="jour" type="date" required max={aujourdhui} defaultValue={depart?.champs.jour ?? aujourdhui} /></label></>
            : <><Montant nom="depart" titre={genre === 'epargne' ? 'Déjà épargné, en euros' : 'Reste à rembourser au départ, en euros'} valeur={c?.departCentimes} />{genre === 'epargne' && <Montant nom="objectif" titre="Objectif en euros" valeur={c?.objectifCentimes} />}<p className="discret">Les montants sont facultatifs.</p></>}
          <label>Commentaire<textarea name="commentaire" rows={2} maxLength={2000} placeholder="Facultatif" defaultValue={c?.commentaire ?? ''} /></label>
          {pret && !fiche && <label className="case"><input type="checkbox" name="autreCompte" />Prêté depuis un autre compte que celui dont je suis le solde, ou en espèces</label>}
          {erreur}
          <Bas supprimer={effacer} />
        </form>}
        {fiche && <section className="section serre" aria-label="Historique"><h3>Historique</h3>{historique.length ? <ul className="liste-f">{historique.map((m) => <LigneOperation key={m.id} f={m} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="discret">Aucun mouvement pour le moment.</p>}</section>}
      </div>
    </Boite>
  );
}
