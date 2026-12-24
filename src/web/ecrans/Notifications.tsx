import { useState } from 'react';
import { de } from '../../partage/agenda.ts';
import { pluriel } from '../../partage/bilans.ts';
import { dernierDon, carnet, ID_REGLAGE_DON, rappelDon } from '../../partage/dons.ts';
import { aRappeler, aSuivre, decalerMois, echeances } from '../../partage/finances.ts';
import { dateDe, decaler } from '../../partage/salat.ts';
import { ID_REGLAGE_JEUNE, suggestion } from '../../partage/jeunes.ts';
import type { Coffre, DocumentFiche, Mouvement, RappelJeune, Recurrent, ReglageDon, ReglageJeune } from '../../partage/types-fiches.ts';
import { Boite } from '../composants.tsx';
import { SANS_COMPTE, useConflits, useEnAttente, useMotif, useSituation, type useToutes } from '../etat.ts';
import { Icone } from '../icones.tsx';
import { InviteCopie, useCopieConseillee } from '../sans-compte/Copie.tsx';

type Tout = NonNullable<ReturnType<typeof useToutes>>;

export function EtatSynchro() {
  const s = useSituation(), motif = useMotif();
  const attente = useEnAttente();
  if (attente === undefined) return null;
  const saisies = attente > 1 ? `${attente} saisies en attente` : 'une saisie en attente';
  const texte = s === 'hors_ligne' ? (attente ? `Hors ligne, ${saisies}` : 'Hors ligne, dernières données connues')
    : motif || s === 'erreur' ? motif || `Synchronisation interrompue${attente ? `, ${saisies}` : ''}`
    : attente || s === 'en_cours' ? 'Synchronisation en cours' : 'Tout est synchronisé';
  return <p className="etat" role="status"><Icone nom={s === 'a_jour' && !attente ? 'coche' : 'nuage'} taille={18} />{texte}</p>;
}

/** Rappels qui ne doivent pas se perdre dans la page. Chacun vient d'une date saisie. */
function rappels(t: Tout, aujourdhui: string): { texte: string; page: string }[] {
  const mois = aujourdhui.slice(0, 7), m = de<Mouvement>(t, 'mouvement'), r = aSuivre(de<Recurrent>(t, 'recurrent'), de<Coffre>(t, 'coffre'), m);
  const passees = [decalerMois(mois, -1), mois].flatMap((x) => echeances(r, m, x)).filter((e) => !e.reglee && e.jour < aujourdhui && e.recurrent.champs.genre !== 'revenu').length;
  const papiers = de<DocumentFiche>(t, 'document').filter((d) => d.champs.echeance && d.champs.echeance >= aujourdhui && d.champs.echeance <= decaler(aujourdhui, 30));
  const jeune = suggestion(de<ReglageJeune>(t, 'reglageJeune').find((x) => x.id === ID_REGLAGE_JEUNE)?.champs, new Date(), de<RappelJeune>(t, 'rappelJeune').map((x) => x.champs));
  return [
    ...(jeune ? [{ texte: jeune.texte, page: 'religion/jeunes' }] : []),
    ...(passees ? [{ texte: `${pluriel(passees, 'échéance passée', 'échéances passées')} sans règlement noté`, page: 'finances/echeances' }] : []),
    ...aRappeler(r, m, aujourdhui).map((e) => ({ texte: `${e.recurrent.champs.nom}, ${e.jour === aujourdhui ? "aujourd'hui" : `le ${dateDe(e.jour).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}`, page: 'finances/echeances' })),
    ...(rappelDon(de<ReglageDon>(t, 'reglageDon').find((x) => x.id === ID_REGLAGE_DON)?.champs, dernierDon(carnet(t), aujourdhui), aujourdhui) ? [{ texte: 'Un nouveau don, si vous le souhaitez', page: 'finances/dons' }] : []),
    ...papiers.slice(0, 2).map((d) => ({ texte: `${d.champs.nom} arrive à échéance le ${dateDe(d.champs.echeance!).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`, page: 'calendrier' })),
  ];
}

/** La cloche n'a un point que s'il y a vraiment quelque chose à lire. */
export function Notifications({ t, aujourdhui }: { t: Tout | undefined; aujourdhui: string }) {
  const conflits = useConflits(), copie = useCopieConseillee(), [ouvert, setOuvert] = useState(false);
  const alertes = t ? rappels(t, aujourdhui) : [], n = alertes.length + Number(conflits.length > 0) + Number(SANS_COMPTE && copie);
  return (
    <>
      <button type="button" className="rond verre cloche" aria-label={n ? `Notifications, ${n} à lire` : 'Notifications'} onClick={() => setOuvert(true)}><Icone nom="cloche" taille={22} />{n > 0 && <i />}</button>
      {ouvert && (
        <Boite titre="Notifications" fermer={() => setOuvert(false)}>
          <div className="section">
            {conflits.length > 0 && (
              <section className="carte alerte-carte">
                <h3>{conflits.length > 1 ? `${conflits.length} saisies à vérifier` : 'Une saisie à vérifier'}</h3>
                <p>Deux de vos appareils ont changé la même information. Rien n'a été perdu.</p>
                <div><a className="bouton principal" href="#/reglages">Choisir la bonne version</a></div>
              </section>
            )}
            {alertes.length > 0 && <ul className="alertes" aria-label="Rappels importants">{alertes.map((a) => <li key={a.texte}><a href={`#/${a.page}`}><Icone nom="heure" taille={18} />{a.texte}<Icone nom="apres" taille={16} /></a></li>)}</ul>}
            {SANS_COMPTE && <InviteCopie />}
            {!n && <p className="discret">Rien à signaler pour le moment.</p>}
          </div>
        </Boite>
      )}
    </>
  );
}
