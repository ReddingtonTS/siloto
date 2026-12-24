import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Boite } from '../composants.tsx';
import { local } from '../base-locale.ts';
import { entrer, renouvelerCodes } from '../connexion/motdepasse.ts';
import { PROTEGEE } from '../mode.ts';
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
    <section className="section"><h2>Second compte</h2><div className="carte">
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
    </div></section>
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

export type Agir = (faire: () => Promise<unknown>, succes?: string) => void;

/** Clés d'accès, codes de secours, appareils connectés et opérations récentes. `children` se place avant les opérations. */
export function AccesCompte({ surCodes, children }: { surCodes: (codes: string[]) => void; children?: (agir: Agir) => ReactNode }) {
  const [s, setS] = useState<Securite | null>(null);
  const [message, setMessage] = useState('');
  const [confirmer, setConfirmer] = useState<string | null>(null);

  const relire = useCallback(() => lire<Securite>('/securite').then(setS, (e) => setMessage(messageErreur(e))), []);
  useEffect(() => void relire(), [relire]);
  const [demande, setDemande] = useState<{ fini: (e?: Error) => void } | null>(null), avecMotDePasse = s?.motDePasse === true;
  useEffect(() => {
    if (!avecMotDePasse) return;
    confirmerAvec(() => new Promise((oui, non) => setDemande({ fini: (e) => { setDemande(null); if (e) non(e); else oui(); } })));
    return () => confirmerAvec();
  }, [avecMotDePasse]);
  const agir: Agir = (faire, succes = '') => void (async () => {
    setMessage('');
    setConfirmer(null);
    try { await faire(); setMessage(succes); await relire(); } catch (e) { setMessage(messageErreur(e)); }
  })();
  /** Premier appui : demande de confirmation. Second appui : action. */
  const apresConfirmation = (cle: string, faire: () => void) => () => (confirmer === cle ? faire() : setConfirmer(cle));

  return (
    <>
      {demande && <Confirmation fini={demande.fini} />}
      {message && <p role="alert" className="alerte">{message}</p>}
      {s && <>
        {(s.cles.length > 0 || !PROTEGEE) && <section className="section"><h2>Clés d'accès</h2><div className="carte">
          {PROTEGEE && <p>Votre mot de passe suffit désormais sur tous vos appareils. Ces clés ne servent plus et peuvent être supprimées.</p>}
          {s.cles.map((k) => <div className="ligne" key={k.id}><div><strong>{k.nom}</strong><p className="discret">{k.utiliseeLe ? `Utilisée le ${quand(k.utiliseeLe)}` : `Ajoutée le ${quand(k.creeLe)}`}</p></div>
            {(s.cles.length > 1 || s.motDePasse) && <button type="button" className="bouton" onClick={apresConfirmation(k.id, () => agir(() => avecPreuve(() => envoyer('/cles/supprimer', { id: k.id })), "Clé d'accès supprimée."))}>{confirmer === k.id ? 'Confirmer' : 'Supprimer'}</button>}</div>)}
          {s.cles.length === 1 && !s.motDePasse && <p className="discret">Ajoutez une clé sur un deuxième appareil pour ne pas dépendre d'un seul.</p>}
          {!PROTEGEE && <button type="button" className="bouton principal" onClick={() => agir(ajouterCle, "Clé d'accès ajoutée.")}>Ajouter une clé d'accès</button>}
        </div></section>}
        <section className="section"><h2>Codes de secours</h2><div className="carte">
          <p>{s.codesRestants > 1 ? `${s.codesRestants} codes encore utilisables` : s.codesRestants === 1 ? 'Un seul code encore utilisable' : 'Aucun code utilisable'}</p>
          {s.codesComplets !== undefined && s.codesComplets < s.codesRestants && <p className="alerte">Ces codes datent d'avant le compte partagé : ils ouvrent votre compte, mais pas vos données en ligne. Renouvelez-les pour pouvoir tout retrouver si vous oubliez votre mot de passe.</p>}
          {confirmer === 'codes' && <p className="alerte">Les anciens codes ne fonctionneront plus.</p>}
          <button type="button" className="bouton" onClick={apresConfirmation('codes', () => agir(async () => surCodes(await avecPreuve(() => (PROTEGEE ? renouvelerCodes(local) : envoyer<{ codes: string[] }>('/codes').then((r) => r.codes))))))}>{confirmer === 'codes' ? 'Confirmer le renouvellement' : 'Renouveler les codes'}</button>
        </div></section>
        <section className="section"><h2>Appareils connectés</h2><div className="carte">
          {s.appareils.map((a) => <div className="ligne" key={a.id}><div><strong>{a.appareil}</strong><p className="discret">{a.actuel ? 'Cet appareil' : `Vu le ${quand(a.vueLe)}`}</p></div>
            {!a.actuel && <button type="button" className="bouton" onClick={apresConfirmation(a.id, () => agir(() => envoyer('/appareils/deconnecter', { id: a.id }), 'Appareil déconnecté.'))}>{confirmer === a.id ? 'Confirmer' : 'Déconnecter'}</button>}</div>)}
        </div></section>
        {s.second && <SecondCompte s={s.second} agir={agir} confirmer={confirmer} apresConfirmation={apresConfirmation} />}
        {children?.(agir)}
        <section className="section"><h2>Opérations récentes</h2><ul className="carte">{s.journal.map((j) => <li key={j.id}>{ACTIONS[j.action] ?? j.action}<p className="discret">{quand(j.le)}{j.detail && !j.action.startsWith('fiche') ? `, ${j.detail}` : ''}</p></li>)}</ul></section>
      </>}
    </>
  );
}
