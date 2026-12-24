import { useState } from 'react';
import { decalerMois, enPause, occurrences, revenusDuMois, versementMensuel, type RevenuFixe } from '../../../partage/finances.ts';
import { decaler } from '../../../partage/salat.ts';
import type { Recurrent } from '../../../partage/types-fiches.ts';
import { Boite, euros, texte, useEnvoi, type F } from '../../composants.tsx';
import { changer, saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { sansPause } from './Echeances.tsx';
import { Bas, connu, jourCourt, jourEntier, LigneOperation, maintenant, Montant, nomMois, Pastille, plusRecentes, positif, type Page, type Tout } from './commun.tsx';

const jourDuMois = (j: number) => (j === 1 ? 'le 1er du mois' : `le ${j} du mois`);
const quand = (r: Recurrent) => (r.frequence === 'mensuel' ? jourDuMois(Number(r.debut.slice(8))) : 'à date régulière');

/** Le détail des revenus d'un mois : ce qui est configuré d'un côté, ce qui a été noté comme reçu de l'autre. Rien n'est à confirmer. */
export function Revenus({ tout, mois, aujourdhui, ouvrir }: Page) {
  const r = revenusDuMois(tout.recurrents, tout.mouvements, mois), ici = new Set(r.fixes.map((f) => f.recurrent.id)), ailleurs = tout.recurrents.filter((x) => x.champs.genre === 'revenu' && !ici.has(x.id));
  const carte = (f: RevenuFixe) => {
    const c = f.recurrent.champs;
    return <article className="carte" key={f.recurrent.id + f.jour} aria-label={c.nom}>
      <button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'recurrent', id: f.recurrent.id })}><Pastille icone="finances" ton="revenu" /><span className="corps-f"><strong>{c.nom}</strong><small>Versement habituel {quand(c)}</small></span><Icone nom="modifier" /></button>
      <p className="chiffre">{connu(f.prevu)}</p>
      {f.recu ? <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', fiche: f.recu as F<typeof f.recu.champs> })}>Reçu : {euros(f.recu.champs.montantCentimes)}, le {jourCourt(f.recu.champs.jour)}</button>
        : f.jour <= aujourdhui && <button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'echeance', cle: f.recurrent.id, jour: f.jour })}>Noter le montant réellement reçu</button>}
    </article>;
  };
  return (
    <section className="section" aria-label="Revenus">
      <dl className="carte trois-sommes" data-ton="revenu"><div><dt>{nomMois(mois)}</dt><dd className="chiffre">{euros(r.total)}</dd></div><div><dt>Versements notés</dt><dd className="chiffre">{euros(r.recu)}</dd></div></dl>
      <div className="actions"><button type="button" className="bouton principal" onClick={() => ouvrir({ quoi: 'recurrent', genre: 'revenu' })}><Icone nom="plus" />Ajouter un revenu fixe</button><button type="button" className="bouton" onClick={() => ouvrir({ quoi: 'operation', sens: 'revenu' })}>Ajouter un revenu ponctuel</button></div>
      {r.fixes.length > 0 ? <section className="section serre" aria-label="Revenus fixes"><h2>Revenus fixes</h2><p className="note-f">Leur montant est compté chaque mois, sans rien confirmer. Noter le versement réel est facultatif : il ne s’ajoute jamais au montant fixe, il fait seulement évoluer votre solde.</p><div className="budgets larges">{r.fixes.map(carte)}</div></section>
        : <p className="carte rien-f">Configurez votre salaire une fois : son montant s’affiche ensuite chaque mois, sans rien valider.</p>}
      {r.autres.length > 0 && <section className="section serre" aria-label="Autres revenus du mois"><h2>Autres revenus du mois</h2><ul className="carte liste-f">{[...r.autres].sort(plusRecentes).map((m) => <LigneOperation key={m.id} f={m as F<typeof m.champs>} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul></section>}
      {ailleurs.length > 0 && <details className="carte plus-f"><summary>Revenus réguliers hors de ce mois ({ailleurs.length})</summary><ul className="liste-f">{ailleurs.map((x) => <li key={x.id}><button type="button" className="ligne-f" onClick={() => ouvrir({ quoi: 'recurrent', id: x.id })}><Pastille icone="finances" ton="neutre" /><span className="corps-f"><strong>{x.champs.nom}</strong><small>{x.champs.fin && x.champs.fin < aujourdhui ? `Jusqu’au ${jourEntier(x.champs.fin)}` : enPause(x.champs, aujourdhui) ? 'Suspendu' : `À partir du ${jourEntier(x.champs.debut)}`}</small></span><span className="somme">{connu(x.champs.montantCentimes)}</span></button></li>)}</ul></details>}
    </section>
  );
}

/** Le premier mois où ce revenu compte vraiment. */
function premierMois(r: Recurrent, limite: string): string {
  let m = r.debut.slice(0, 7);
  while (m < limite && !occurrences(r, m).length) m = decalerMois(m, 1);
  return m;
}
/** Change le jour du versement sans perdre les suspensions choisies. */
function deplacer(r: Recurrent, depuis: string, jour: number): Pick<Recurrent, 'debut' | 'pauses'> {
  const v = versementMensuel(depuis, jour), pauses = [...(v.pauses ?? []), ...(r.pauses ?? [])];
  return { debut: v.debut, pauses: pauses.length ? pauses : null };
}

/** Un salaire ou un autre revenu mensuel : un libellé, un montant, un jour. Les mois passés gardent leur montant. */
export function BoiteRevenuFixe({ fiche, tout, aujourdhui, ouvrir, fermer, supprimer }: { fiche?: F<Recurrent> | undefined; tout: Tout; aujourdhui: string; ouvrir: Page['ouvrir']; fermer: () => void; supprimer: () => void }) {
  const r = fiche?.champs, mois = aujourdhui.slice(0, 7), depuis = r ? premierMois(r, mois) : mois, ancien = depuis < mois, arrete = !!r?.fin && r.fin < aujourdhui, [nouvelId] = useState(() => crypto.randomUUID());
  const recus = tout.mouvements.filter((m) => m.champs.recurrentId === fiche?.id).sort(plusRecentes);
  const { envoi, erreur } = useEnvoi(async (d) => {
    const nom = texte(d, 'nom'), montantCentimes = positif(d, 'montant'), jour = Number(d.get('jour')), neuf = { nom, genre: 'revenu', montantCentimes, frequence: 'mensuel', fin: null, creeLe: maintenant() };
    if (!r) return void await saisir('recurrent', nouvelId, 'modifier', { ...neuf, ...versementMensuel(mois, jour) });
    const memeJour = jour === Number(r.debut.slice(8));
    // Un revenu commencé avant ce mois s'arrête au mois dernier, et reprend avec ses nouvelles valeurs : l'historique ne change pas.
    if (ancien && !arrete && d.get('passe') === null && (montantCentimes !== r.montantCentimes || !memeJour)) {
      await saisir('recurrent', fiche.id, 'modifier', { fin: decaler(`${mois}-01`, -1) });
      return void await saisir('recurrent', nouvelId, 'modifier', { ...neuf, ...versementMensuel(mois, jour) });
    }
    await saisir('recurrent', fiche.id, 'modifier', { nom, montantCentimes, ...(memeJour ? {} : deplacer(r, depuis, jour)) });
  }, fermer);
  // Le mois en cours ne garde ce revenu que si son versement a déjà été noté.
  const arreter = () => void saisir('recurrent', fiche!.id, 'modifier', { fin: recus.some((m) => m.champs.echeance?.startsWith(mois)) ? aujourdhui : decaler(`${mois}-01`, -1) }).then(fermer);
  return (
    <Boite titre={r ? r.nom : 'Nouveau revenu fixe'} fermer={fermer}>
      {arrete && <p className="avis-f"><Icone nom="info" />Arrêté depuis le {jourEntier(r!.fin!)}.</p>}
      {r && !arrete && enPause(r, aujourdhui) && <><p className="avis-f"><Icone nom="pause" />Suspendu : il n’est pas compté.</p><button type="button" className="bouton" onClick={() => void changer('recurrent', fiche!.id, (a) => ({ pauses: sansPause(a.pauses, aujourdhui) }))}><Icone nom="lire" />Réactiver</button></>}
      <form onSubmit={envoi}>
        <Montant titre="Montant mensuel, en euros" valeur={r?.montantCentimes} requis />
        <label>Libellé<input name="nom" required maxLength={100} defaultValue={r?.nom ?? 'Salaire'} /></label>
        <label>Date habituelle de versement<select name="jour" defaultValue={r ? Number(r.debut.slice(8)) : 28}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i === 30 ? 'Le dernier jour du mois' : jourDuMois(i + 1).replace('le', 'Le')}</option>)}</select></label>
        <p className="discret">Chaque mois. La date est une simple information : le montant s’affiche dès le premier jour du mois.</p>
        {ancien && !arrete && <label className="case"><input type="checkbox" name="passe" />Corriger aussi les mois passés. Sinon, le changement compte à partir de {nomMois(mois).toLowerCase()}.</label>}
        {erreur}
        <Bas supprimer={fiche && supprimer} />
      </form>
      {r && <div className="section suite-budget">
        {!arrete && ancien && <><button type="button" className="bouton" onClick={arreter}><Icone nom="fermer" />Ne plus compter ce revenu</button><p className="discret">Les mois passés restent affichés, à partir de {nomMois(depuis).toLowerCase()} et jusqu’à {nomMois(decalerMois(mois, -1)).toLowerCase()}.</p></>}
        {recus.length > 0 && <details className="plus-f"><summary>Versements notés ({recus.length})</summary><ul className="liste-f">{recus.map((m) => <LigneOperation key={m.id} f={m} tout={tout} ouvrir={ouvrir} aujourdhui={aujourdhui} />)}</ul></details>}
      </div>}
    </Boite>
  );
}
