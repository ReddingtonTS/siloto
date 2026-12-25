import { useCallback, useEffect, useState } from 'react';
import { Boite } from '../composants.tsx';
import { local } from '../base-locale.ts';
import { entrer, renouvelerCodes } from '../connexion/motdepasse.ts';
import { PROTEGEE } from '../mode.ts';
import { Pli } from '../pli.tsx';
import { ajouterCle, avecPreuve, confirmerAvec, envoyer, lire, messageErreur } from '../api.ts';

interface Securite {
  cles: { id: string; nom: string; creeLe: string; utiliseeLe: string | null }[];
  appareils: { id: string; appareil: string; vueLe: string; actuel: boolean }[];
  /** Absent dans la version avec comptes. */
  motDePasse?: boolean;
  codesRestants: number;
  /** Codes qui rendent aussi les données. Les autres datent d'avant le compte partagé. */
  codesComplets?: number;
  /** Pour le compte principal de la version protégée. */
  second?: { compte: { creeLe: string } | null; invitationJusquA: string | null };
  journal: { id: string; action: string; detail: string | null; le: string }[];
}

const ACTIONS: Record<string, string> = {
  'compte.cree': 'Compte créé', 'connexion.cle': "Connexion par clé d'accès", 'connexion.secours': 'Connexion par code de secours', 'connexion.motdepasse': 'Connexion par mot de passe', 'motdepasse.change': 'Mot de passe changé', deconnexion: 'Déconnexion',
  'appareil.deconnecte': 'Appareil déconnecté', 'cle.ajoutee': "Clé d'accès ajoutée", 'cle.supprimee': "Clé d'accès supprimée", 'codes.renouveles': 'Codes de secours renouvelés',
  'invitation.creee': 'Invitation créée', 'invitation.annulee': 'Invitation annulée', 'invitation.acceptee': 'Second compte créé', 'compte.retire': 'Second compte retiré', 'essais.bloques': 'Essais de connexion répétés, bloqués',
  export: 'Données exportées', 'fiche.supprimee': 'Fiche mise à la corbeille', 'fiche.restauree': 'Fiche restaurée', 'corbeille.videe': 'Corbeille vidée',
};
const quand = (d: string) => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Une seule autre personne, invitée par le compte principal. */
function SecondCompte({ s, agir, confirmer, apresConfirmation }: { s: NonNullable<Securite['second']>; agir: Agir; confirmer: string | null; apresConfirmation: (cle: string, faire: () => void) => () => void }) {
  const [code, setCode] = useState<string | null>(null), { compte, invitationJusquA } = s;
  const inviter = () => agir(async () => setCode((await avecPreuve(() => envoyer<{ code: string }>('/second/inviter'))).code));
  return (
    <Pli cle="second-compte" titre="Second compte" icone="personne" mot={compte ? 'Un second compte est ouvert' : invitationJusquA ? 'Une invitation est ouverte' : 'Inviter une seule autre personne'}>
      {compte ? <>
        <div className="ligne"><div><strong>Compte ouvert</strong><p className="discret">{`Depuis le ${quand(compte.creeLe)}`}</p></div>
          <button type="button" className="bouton" onClick={apresConfirmation('second', () => agir(() => avecPreuve(() => envoyer('/second/retirer')), 'Second compte retiré.'))}>{confirmer === 'second' ? 'Confirmer le retrait' : "Retirer l'accès"}</button></div>
        {confirmer === 'second' && <p className="alerte">Cette personne ne pourra plus se connecter. Ses données en ligne seront effacées. Demandez-lui de faire une copie avant.</p>}
        <p className="discret">Siloto est complet : aucun autre compte ne peut être créé. Chaque compte ne voit que ses propres données.</p>
      </> : <>
        <p>Vous pouvez inviter une seule autre personne. Elle aura son propre accès et ne verra pas vos données.</p>
        {code && invitationJusquA && <><p>Transmettez-lui ce code, valable une fois. Il ne sera plus affiché.</p><p className="codes"><strong data-invitation>{code}</strong></p></>}
        {invitationJusquA && <p className="discret">{`Invitation ouverte jusqu'au ${quand(invitationJusquA)}.`}</p>}
        <div className="actions"><button type="button" className="bouton" onClick={inviter}>{invitationJusquA ? 'Remplacer l\'invitation' : 'Créer une invitation'}</button>
          {invitationJusquA && <button type="button" className="bouton" onClick={() => { setCode(null); agir(() => envoyer('/second/annuler'), 'Invitation annulée.'); }}>Annuler l'invitation</button>}</div>
      </>}
    </Pli>
  );
}

/** Confirmer son identité avec le mot de passe, avant une action sensible. */
function Confirmation({ fini }: { fini: (e?: Error) => void }) {
  const [erreur, setErreur] = useState('');
  return (
    <Boite titre="Confirmer votre identité" fermer={() => fini(Object.assign(new Error(), { name: 'AbortError' }))}>
      <form className="section" onSubmit={(e) => { e.preventDefault(); setErreur(''); entrer(String(new FormData(e.currentTarget).get('motdepasse'))).then(() => fini(), (x) => setErreur(messageErreur(x))); }}>
        <label>Mot de passe<input name="motdepasse" type="password" required autoComplete="current-password" autoFocus /></label>
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        <button className="bouton principal">Confirmer</button>
      </form>
    </Boite>
  );
}

type Zone = 'securite' | 'appareils';
export type Agir = (faire: () => Promise<unknown>, succes?: string, zone?: Zone) => void;

/** Clés d'accès, codes de secours, appareils connectés, second compte et opérations récentes. Chaque page les place dans ses groupes. */
export function useAccesCompte(surCodes: (codes: string[]) => void, actif = true) {
  const [s, setS] = useState<Securite | null>(null);
  const [message, setMessage] = useState<{ texte: string; zone: Zone } | null>(null);
  const [confirmer, setConfirmer] = useState<string | null>(null);

  const relire = useCallback(() => lire<Securite>('/securite').then(setS, (e) => setMessage({ texte: messageErreur(e), zone: 'securite' })), []);
  useEffect(() => { if (actif) void relire(); }, [relire, actif]);
  const [demande, setDemande] = useState<{ fini: (e?: Error) => void } | null>(null), avecMotDePasse = s?.motDePasse === true;
  useEffect(() => {
    if (!avecMotDePasse) return;
    confirmerAvec(() => new Promise((oui, non) => setDemande({ fini: (e) => { setDemande(null); if (e) non(e); else oui(); } })));
    return () => confirmerAvec();
  }, [avecMotDePasse]);
  const agir: Agir = (faire, succes = '', zone = 'securite') => void (async () => {
    setMessage(null);
    setConfirmer(null);
    try { await faire(); setMessage(succes ? { texte: succes, zone } : null); await relire(); } catch (e) { setMessage({ texte: messageErreur(e), zone }); }
  })();
  /** Premier appui : demande de confirmation. Second appui : action. */
  const apresConfirmation = (cle: string, faire: () => void) => () => (confirmer === cle ? faire() : setConfirmer(cle));
  const retour = (zone: Zone) => message?.zone === zone && <p role="alert" className="alerte">{message.texte}</p>;
  const ancienCodes = s?.codesComplets !== undefined && s.codesComplets < s.codesRestants;

  return {
    agir,
    confirmation: demande && <Confirmation fini={demande.fini} />,
    securite: <>
      {retour('securite')}
      {s && <>
        {(s.cles.length > 0 || !PROTEGEE) && <Pli cle="cles" titre="Clés d'accès" icone="cle" mot={PROTEGEE ? 'Elles ne servent plus' : s.cles.length > 1 ? `${s.cles.length} clés` : 'Une clé'}>
          {PROTEGEE && <p>Votre mot de passe suffit désormais sur tous vos appareils. Ces clés ne servent plus et peuvent être supprimées.</p>}
          {s.cles.map((k) => <div className="ligne" key={k.id}><div><strong>{k.nom}</strong><p className="discret">{k.utiliseeLe ? `Utilisée le ${quand(k.utiliseeLe)}` : `Ajoutée le ${quand(k.creeLe)}`}</p></div>
            {(s.cles.length > 1 || s.motDePasse) && <button type="button" className="bouton" onClick={apresConfirmation(k.id, () => agir(() => avecPreuve(() => envoyer('/cles/supprimer', { id: k.id })), "Clé d'accès supprimée."))}>{confirmer === k.id ? 'Confirmer' : 'Supprimer'}</button>}</div>)}
          {s.cles.length === 1 && !s.motDePasse && <p className="discret">Ajoutez une clé sur un deuxième appareil pour ne pas dépendre d'un seul.</p>}
          {!PROTEGEE && <button type="button" className="bouton principal" onClick={() => agir(ajouterCle, "Clé d'accès ajoutée.")}>Ajouter une clé d'accès</button>}
        </Pli>}
        <Pli cle="codes" titre="Codes de secours" icone="parchemin" mot={<>{s.codesRestants > 1 ? `${s.codesRestants} codes encore utilisables` : s.codesRestants === 1 ? 'Un seul code encore utilisable' : 'Aucun code utilisable'}{ancienCodes && <span className="alerte">, à renouveler</span>}</>}>
          <p>Chacun sert une seule fois, si vous ne pouvez plus vous connecter autrement.</p>
          {ancienCodes && <p className="alerte">Ces codes datent d'avant le compte partagé : ils ouvrent votre compte, mais pas vos données en ligne. Renouvelez-les pour pouvoir tout retrouver si vous oubliez votre mot de passe.</p>}
          {confirmer === 'codes' && <p className="alerte">Les anciens codes ne fonctionneront plus.</p>}
          <button type="button" className="bouton" onClick={apresConfirmation('codes', () => agir(async () => surCodes(await avecPreuve(() => (PROTEGEE ? renouvelerCodes(local) : envoyer<{ codes: string[] }>('/codes').then((r) => r.codes))))))}>{confirmer === 'codes' ? 'Confirmer le renouvellement' : 'Renouveler les codes'}</button>
        </Pli>
        <Pli cle="operations" titre="Opérations récentes" icone="historique" mot="Connexions et changements de sécurité">
          <ul className="operations-r">{s.journal.map((j) => <li key={j.id}>{ACTIONS[j.action] ?? j.action}<p className="discret">{quand(j.le)}{j.detail && !j.action.startsWith('fiche') ? `, ${j.detail}` : ''}</p></li>)}</ul>
        </Pli>
      </>}
    </>,
    appareils: <>
      {retour('appareils')}
      {s && <>
        <Pli cle="appareils" titre="Appareils connectés" icone="telephone" mot={s.appareils.length > 1 ? `${s.appareils.length} appareils` : 'Seulement celui-ci'}>
          {s.appareils.map((a) => <div className="ligne" key={a.id}><div><strong>{a.appareil}</strong><p className="discret">{a.actuel ? 'Cet appareil' : `Vu le ${quand(a.vueLe)}`}</p></div>
            {!a.actuel && <button type="button" className="bouton" onClick={apresConfirmation(a.id, () => agir(() => envoyer('/appareils/deconnecter', { id: a.id }), 'Appareil déconnecté.', 'appareils'))}>{confirmer === a.id ? 'Confirmer' : 'Déconnecter'}</button>}</div>)}
        </Pli>
        {s.second && <SecondCompte s={s.second} agir={(faire, succes) => agir(faire, succes, 'appareils')} confirmer={confirmer} apresConfirmation={apresConfirmation} />}
      </>}
    </>,
  };
}
