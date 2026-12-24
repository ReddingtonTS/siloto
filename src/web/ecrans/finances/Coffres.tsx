import { useState } from 'react';
import { etatCoffre, etatPret, idMensualite, prochaines, totalCredits, type StatutPret } from '../../../partage/finances.ts';
import type { Coffre, TypeFiche } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, euros, texte, useEnvoi, type F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { iconeCredit } from './Echeances.tsx';
import { Bas, centimes, connu, corriger, Jauge, jourCourt, jourEntier, LigneOperation, maintenant, Montant, Pastille, plusRecentes, positif, pour100, type Page, type Tout } from './commun.tsx';

const STATUTS: Record<StatutPret, string> = { enCours: 'En cours', partiel: 'Partiellement remboursé', rembourse: 'Remboursé' };
export const epargnes = (t: Tout) => t.coffres.filter((c) => c.champs.genre === 'epargne').map((c) => ({ ...c, etat: etatCoffre(c, t.mouvements) }));
export const prets = (t: Tout) => t.coffres.filter((c) => c.champs.genre === 'pret').map((c) => ({ ...c, etat: etatPret(c, t.mouvements) })).sort((a, b) => (b.etat.jour ?? '').localeCompare(a.etat.jour ?? ''));
/** Total épargné, et progression des seuls projets qui ont un objectif. */
export function totalEpargne(t: Tout) {
  const l = epargnes(t), vises = l.filter((c) => c.champs.objectifCentimes);
  const somme = (x: typeof l) => x.reduce((s, c) => s + (c.etat.montant ?? 0), 0), but = vises.reduce((s, c) => s + c.champs.objectifCentimes!, 0);
  return { nombre: l.length, montant: l.length ? somme(l) : null, but: vises.length ? but : null, part: vises.length ? Math.max(0, vises.reduce((s, c) => s + Math.min(c.etat.montant ?? 0, c.champs.objectifCentimes!), 0)) / but : null, sansDepart: l.filter((c) => c.champs.departCentimes == null).length, sansObjectif: l.length - vises.length };
}
export function totalPrets(t: Tout) { const l = prets(t).filter((p) => p.etat.statut !== 'rembourse'); return { nombre: l.length, montant: l.length ? l.reduce((s, p) => s + (p.etat.reste ?? 0), 0) : null, prete: l.reduce((s, p) => s + (p.etat.prete ?? 0), 0), rendu: l.reduce((s, p) => s + p.etat.rendu, 0) }; }

export function Epargne({ tout, ouvrir }: Page) {
  const l = epargnes(tout), t = totalEpargne(tout), libres = tout.mouvements.filter((m) => (m.champs.sens === 'epargne' || m.champs.sens === 'retrait') && !l.some((c) => c.id === m.champs.coffreId));
  return (
    <section className="section" aria-label="Épargne">
      <div className="carte sable"><p>Épargne actuelle</p><p className="chiffre grand">{euros(t.montant ?? 0)}</p>{t.sansDepart > 0 && <p>{t.sansDepart > 1 ? `${t.sansDepart} sommes de départ ne sont pas renseignées` : 'Une somme de départ n’est pas renseignée'} : le total réel peut être plus élevé.</p>}</div>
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

export const credits = (t: Tout) => totalCredits(t.coffres, t.recurrents, t.mouvements);

/** Un carnet des sommes prêtées à des personnes. Il ne change ni les revenus, ni les dépenses, ni le solde, ni les budgets, ni les bilans. */
export function Prets({ tout, ouvrir }: Page) {
  const l = prets(tout), t = totalPrets(tout), dus = credits(tout);
  const liste = (nom: string, x: typeof l) => x.length > 0 && <section className="section serre" aria-label={nom}><h2>{nom}</h2><div className="budgets larges">{x.map((p) => (
    <article className="carte" key={p.id} aria-label={`Prêt à ${p.champs.nom}`}>
      <button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'coffre', id: p.id, genre: 'pret' })}><Pastille icone="personne" ton="pret" /><span className="corps-f"><strong>{p.champs.nom}</strong><small>{STATUTS[p.etat.statut]}{p.etat.jour ? `, le ${jourEntier(p.etat.jour)}` : ''}</small></span><Icone nom="apres" /></button>
      {p.etat.statut !== 'rembourse' && <p><span className="chiffre">{connu(p.etat.reste)}</span> <span className="discret">à récupérer sur {connu(p.etat.prete)}</span></p>}
      {p.etat.prete !== null && <span className="ligne-jauge"><Jauge part={Math.min(1, p.etat.rendu / p.etat.prete)} nom={`Part remboursée, ${p.champs.nom}`} ton="petrole" /><b>{pour100(Math.min(1, p.etat.rendu / p.etat.prete))}</b></span>}
      {p.etat.statut !== 'rembourse' && <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', coffre: p, sens: 'rendu' })}>Noter un remboursement</button>}
    </article>))}</div></section>;
  return (
    <section className="section" aria-label="Prêts">
      <dl className="carte azur trois-sommes"><div><dt>Reste à récupérer</dt><dd className="chiffre">{euros(t.montant ?? 0)}</dd></div><div><dt>Prêté</dt><dd className="chiffre">{euros(t.prete)}</dd></div><div><dt>Remboursé</dt><dd className="chiffre">{euros(t.rendu)}</dd></div></dl>
      <div className="actions"><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'coffre', genre: 'pret' })}><Icone nom="plus" />Ajouter un prêt</button></div>
      {!l.length && <p className="carte rien-f">Notez ici les sommes que vous prêtez à des personnes, puis chaque remboursement. Siloto calcule ce qu’il vous reste à récupérer.</p>}
      {liste('À récupérer', l.filter((p) => p.etat.statut !== 'rembourse'))}{liste('Remboursés', l.filter((p) => p.etat.statut === 'rembourse'))}
      <p className="note-f">Ce carnet est à part : un prêt ou son remboursement ne change ni vos revenus, ni vos dépenses, ni votre solde, ni vos budgets, ni vos bilans.</p>
      {dus.liste.length > 0 && <a className="carte renvoi" href="#/finances/echeances"><Icone nom="dette" /><span>Vos crédits à rembourser sont avec vos échéances</span><Icone nom="apres" /></a>}
    </section>
  );
}

/** Les crédits que l'on rembourse, avec les échéances : seul un paiement noté est une dépense. */
export function Credits({ tout, aujourdhui, ouvrir }: Page) {
  const dus = credits(tout), suivantes = prochaines(tout.recurrents, tout.mouvements, aujourdhui);
  const listeCredits = (nom: string, x: typeof dus.liste) => x.length > 0 && <section className="section serre" aria-label={nom}><h2>{nom}</h2><div className="budgets larges">{x.map((c) => {
    const du = c.etat.montant, depart = c.champs.departCentimes, m = c.mensualite?.champs, suivante = suivantes.find((e) => e.recurrent.id === c.mensualite?.id), part = depart ? Math.min(1, c.etat.verse / depart) : null;
    return <article className="carte" key={c.id} aria-label={`Crédit ${c.champs.nom}`}>
      <button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'coffre', id: c.id, genre: 'dette' })}><Pastille icone={iconeCredit(c.champs.nom)} ton="pret" /><span className="corps-f"><strong>{c.champs.nom}</strong><small>{du === 0 ? 'Remboursé' : m?.montantCentimes ? `${euros(m.montantCentimes)} par mois` : 'Échéance mensuelle non renseignée'}</small></span><Icone nom="apres" /></button>
      {du !== 0 && <p><span className="chiffre">{connu(du)}</span> <span className="discret">à rembourser</span></p>}
      {part !== null && <span className="ligne-jauge"><Jauge part={part} nom={`Part remboursée, ${c.champs.nom}`} ton="petrole" /><b>{pour100(part)}</b></span>}
      {du !== 0 && <div className="actions">{suivante && <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'echeance', cle: suivante.recurrent.id, jour: suivante.jour })}>Échéance du {jourCourt(suivante.jour)}</button>}<button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', coffre: c as F<Coffre>, sens: 'remboursement' })}>{suivante ? 'Autre paiement' : 'Noter un paiement'}</button></div>}
    </article>;
  })}</div></section>;
  return (
    <section className="section" aria-label="Crédits à rembourser"><h2>Crédits à rembourser</h2>
      {dus.liste.length ? <dl className="carte azur trois-sommes"><div><dt>Reste à rembourser</dt><dd className="chiffre">{euros(dus.montant)}</dd></div><div><dt>Échéance mensuelle</dt><dd className="chiffre">{euros(dus.mensuel)}</dd></div></dl> : <p className="note-f">Un crédit est une somme que vous remboursez. Seuls les paiements que vous notez comptent dans vos dépenses.</p>}
      {dus.inconnus > 0 && <p className="note-f">{dus.inconnus > 1 ? `Le reste de ${dus.inconnus} crédits n’est pas renseigné` : 'Le reste d’un crédit n’est pas renseigné'} : le total réel est plus élevé.</p>}
      <div className="actions"><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'coffre', genre: 'dette' })}><Icone nom="plus" />Ajouter un crédit</button></div>
      {listeCredits('En cours', dus.liste.filter((c) => c.etat.montant !== 0))}{listeCredits('Crédits remboursés', dus.liste.filter((c) => c.etat.montant === 0))}
    </section>
  );
}

/** Une épargne, un prêt accordé ou un crédit : ce qui a été noté, son historique, et de quoi le corriger. */
export function BoiteCoffre({ fiche, genre, tout, aujourdhui, ouvrir, fermer, supprimer }: { fiche?: F<Coffre> | undefined; genre: Coffre['genre']; tout: Tout; aujourdhui: string; ouvrir: Page['ouvrir']; fermer: () => void; supprimer: (fiches: { type: TypeFiche; id: string }[]) => void }) {
  const c = fiche?.champs, pret = genre === 'pret', p = fiche && pret ? etatPret(fiche, tout.mouvements) : null, depart = p?.depart[0], [modifier, setModifier] = useState(!fiche);
  const historique = tout.mouvements.filter((m) => m.champs.coffreId === fiche?.id).sort(plusRecentes), etat = fiche && !pret ? etatCoffre(fiche, tout.mouvements) : null;
  const credit = genre === 'dette', cleMensuelle = fiche && credit ? idMensualite(fiche.id) : '', mensualite = tout.recurrents.find((r) => r.id === cleMensuelle);
  const { envoi, erreur } = useEnvoi(async (d) => {
    const commun = { nom: texte(d, 'nom'), genre, commentaire: texte(d, 'commentaire'), ...(fiche ? {} : { creeLe: maintenant() }) }, id = fiche?.id ?? crypto.randomUUID();
    if (credit) {
      const du = centimes(d, 'depart'), mensuel = centimes(d, 'mensualite') || null, debut = String(d.get('debut') ?? '');
      if (!fiche && !du) throw new ErreurSaisie('Indiquez ce qu’il vous reste à rembourser.');
      if (mensuel && !debut) throw new ErreurSaisie('Indiquez la date de la première échéance.');
      // La personne indique le reste d'aujourd'hui : les paiements déjà notés s'y ajoutent pour retrouver le départ.
      await saisir('coffre', id, 'modifier', { ...commun, ...(du === (etat?.montant ?? null) ? {} : { departCentimes: du === null ? null : du + (etat?.verse ?? 0) }) });
      const cle = idMensualite(id);
      if (mensuel) {
        if (tout.corbeille.has(cle)) await saisir('recurrent', cle, 'restaurer');
        await saisir('recurrent', cle, 'modifier', { nom: commun.nom, genre: 'charge', montantCentimes: mensuel, debut, frequence: 'mensuel', ...(mensualite ? {} : { creeLe: maintenant() }) });
      } else if (mensualite) await saisir('recurrent', cle, 'supprimer');
    } else if (!pret) {
      await saisir('coffre', id, 'modifier', { ...commun, departCentimes: centimes(d, 'depart'), objectifCentimes: centimes(d, 'objectif') || null });
    } else {
      const montantCentimes = positif(d, 'montant'), jour = String(d.get('jour'));
      if (jour > aujourdhui) throw new ErreurSaisie('La date du prêt ne peut pas être à venir.');
      await saisir('coffre', id, 'modifier', commun);
      if (depart) await corriger(depart, { montantCentimes, jour });
      else await saisir('mouvement', crypto.randomUUID(), 'modifier', { sens: 'pret', montantCentimes, jour, coffreId: id, creeLe: maintenant() });
    }
  }, () => (fiche ? setModifier(false) : fermer()));
  // Supprimer un prêt retire aussi ses mouvements : ils n'ont plus de sens sans lui. Tout part ensemble à la corbeille, et revient ensemble.
  const effacer = fiche && (() => supprimer([{ type: 'coffre', id: fiche.id }, ...(pret ? historique.map((m) => ({ type: 'mouvement' as const, id: m.id })) : []), ...(mensualite ? [{ type: 'recurrent' as const, id: mensualite.id }] : [])]));
  return (
    <Boite titre={c ? c.nom : pret ? 'Nouveau prêt' : credit ? 'Nouveau crédit' : 'Nouvel objectif d’épargne'} fermer={fermer}>
      <div className="section">
        {p && <dl className="fiche-f trois-f"><div><dt>Prêté</dt><dd>{connu(p.prete)}</dd></div><div><dt>Remboursé</dt><dd>{p.retours.length ? euros(p.rendu) : 'Rien pour l’instant'}</dd></div><div><dt>Reste à récupérer</dt><dd><strong>{connu(p.reste)}</strong></dd></div><div><dt>Statut</dt><dd>{STATUTS[p.statut]}</dd></div><div><dt>Date du prêt</dt><dd>{p.jour ? jourEntier(p.jour) : 'Non renseigné'}</dd></div></dl>}
        {p && p.enTrop > 0 && <p className="avis-f"><Icone nom="info" />{euros(p.enTrop)} reçus en plus du montant prêté. Vérifiez les remboursements notés.</p>}
        {etat && <dl className="fiche-f trois-f"><div><dt>{genre === 'epargne' ? 'Solde actuel' : 'Reste à rembourser'}</dt><dd><strong>{connu(etat.montant)}</strong></dd></div>{genre === 'epargne' && <><div><dt>Objectif</dt><dd>{connu(c!.objectifCentimes)}</dd></div><div><dt>Somme de départ</dt><dd>{connu(c!.departCentimes)}</dd></div></>}{credit && <><div><dt>Échéance mensuelle</dt><dd>{connu(mensualite?.champs.montantCentimes)}</dd></div><div><dt>Déjà payé, noté ici</dt><dd>{euros(etat.verse)}</dd></div></>}</dl>}
        {c?.commentaire && !modifier && <p>{c.commentaire}</p>}
        {fiche && !modifier && <div className="actions">
          {genre === 'epargne' && <><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'operation', coffre: fiche, sens: 'epargne' })}>Verser</button><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', coffre: fiche, sens: 'retrait' })}>Retirer</button></>}
          {pret && p!.statut !== 'rembourse' && <button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'operation', coffre: fiche, sens: 'rendu' })}>Noter un remboursement</button>}
          {credit && etat!.montant !== 0 && <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', coffre: fiche, sens: 'remboursement' })}>Noter un paiement</button>}
          <button type="button" className="bouton" onClick={() => setModifier(true)}><Icone nom="modifier" />Modifier</button></div>}
        {modifier && <form onSubmit={envoi}>
          <label>{pret ? 'Personne concernée' : 'Nom'}<input name="nom" required maxLength={100} defaultValue={c?.nom} /></label>
          {pret ? <><Montant titre="Montant prêté, en euros" valeur={depart?.champs.montantCentimes} requis /><label>Date du prêt<input name="jour" type="date" required max={aujourdhui} defaultValue={depart?.champs.jour ?? aujourdhui} /></label></>
            : credit ? <><Montant nom="depart" titre="Reste à rembourser aujourd’hui, en euros" valeur={etat?.montant} requis={!fiche} /><p className="discret">Intérêts compris si vous connaissez ce total. Chaque paiement noté le fait baisser.</p>
              <Montant nom="mensualite" titre="Échéance mensuelle, en euros" valeur={mensualite?.champs.montantCentimes} /><label>Première échéance à suivre<input name="debut" type="date" defaultValue={mensualite?.champs.debut ?? aujourdhui} /></label><p className="discret">Elle paraît ensuite chaque mois dans vos échéances. Laissez le montant vide s’il n’y en a pas.</p></>
            : <><Montant nom="depart" titre="Déjà épargné, en euros" valeur={c?.departCentimes} /><Montant nom="objectif" titre="Objectif en euros" valeur={c?.objectifCentimes} /><p className="discret">Les montants sont facultatifs.</p></>}
          <label>Commentaire<textarea name="commentaire" rows={2} maxLength={2000} placeholder="Facultatif" defaultValue={c?.commentaire ?? ''} /></label>
          {erreur}
          <Bas supprimer={effacer} />
        </form>}
        {fiche && <section className="section serre" aria-label="Historique"><h3>Historique</h3>{historique.length ? <ul className="liste-f">{historique.map((m) => <LigneOperation key={m.id} f={m} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul> : <p className="discret">Aucun mouvement pour le moment.</p>}</section>}
      </div>
    </Boite>
  );
}
