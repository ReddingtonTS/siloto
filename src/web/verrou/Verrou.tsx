import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { envoyer, messageErreur } from '../api.ts';
import { local, viderAppareil } from '../base-locale.ts';
import { DonneesAnciennes, NouveauMotDePasse, Souvenir } from '../connexion/Entree.tsx';
import { CleManquante, deverrouiller, estPreuveRequise, poserMotDePasse, refus, relierOuvert, reprendreAvecAncien } from '../connexion/motdepasse.ts';
import { Logo, momentDe, Paysage } from '../decor.tsx';
import { choisirRester, resteOuvert, sorteDAppareil } from './confiance.ts';
import { allerConnexion } from './session.ts';
import { ErreurVerrou } from './verrou.ts';

const dire = (e: unknown) => (e instanceof ErreurVerrou ? e.message : messageErreur(e));
const Cadre = ({ children, erreur }: { children: ReactNode; erreur: string }) => (
  <div className="seuil">
    <div className="hero"><Paysage moment={momentDe(new Date())} /><div><div className="enseigne"><Logo taille={40} />Siloto</div></div></div>
    <main>{children}{erreur && <p role="alert" className="alerte">{erreur}</p>}</main>
  </div>
);
function useSaisie() {
  const [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  const envoi = (faire: (d: FormData) => Promise<void>) => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setErreur('');
    setOccupe(true);
    try { await faire(d); } catch (x) { setErreur(dire(x)); } finally { setOccupe(false); }
  };
  return { erreur, setErreur, occupe, envoi };
}
const Ancre = () => <input type="text" name="username" value="Siloto" autoComplete="username" readOnly hidden />;

/** L'appareil a des données, mais ne se souvient pas du mot de passe : il a été verrouillé, ou son navigateur ne sait pas protéger la clé. */
export function Verrou({ autre, suite }: { /** Ces données viennent d'un autre compte que celui connecté. */ autre: boolean; suite: () => void }) {
  const { erreur, setErreur, occupe, envoi } = useSaisie(), [oubli, setOubli] = useState(false), [motDePasse, setMotDePasse] = useState('');
  if (motDePasse) return (
    <Cadre erreur={erreur}>
      <form className="section" key="ancien" onSubmit={(e) => void envoi(async (d) => { await reprendreAvecAncien(local, String(d.get('ancien')), motDePasse); suite(); })(e)}>
        <DonneesAnciennes bouton={<button className="bouton principal" disabled={occupe}>{occupe ? 'Vérification en cours' : 'Ouvrir mes données'}</button>} />
        <button type="button" className="bouton" onClick={() => { setErreur(''); setMotDePasse(''); setOubli(true); }}>Je ne l'ai plus</button>
      </form>
    </Cadre>
  );
  if (oubli) return (
    <Cadre erreur="">
      <h1>Mot de passe oublié</h1>
      <p>Le plus simple : déconnectez cet appareil, puis touchez « Mot de passe oublié » et saisissez un code de secours.</p>
      <button type="button" className="bouton" onClick={() => void envoyer('/deconnexion').catch(() => {}).then(allerConnexion)}>Me déconnecter</button>
      <p className="alerte">Sinon, vous pouvez effacer Siloto de cet appareil. Ce qui n'est ni dans votre compte, ni dans une copie sera perdu définitivement.</p>
      <button type="button" className="bouton principal" onClick={() => setOubli(false)}>Revenir</button>
      <button type="button" className="bouton" onClick={() => void viderAppareil(local, true).then(() => location.reload())}>Tout effacer de cet appareil</button>
    </Cadre>
  );
  return (
    <Cadre erreur={erreur}>
      <h1>Siloto est verrouillé</h1>
      <p>Saisissez votre mot de passe pour ouvrir vos données.</p>
      {autre && <p className="alerte">Cet appareil garde les données d'un autre compte que le vôtre. Si ce ne sont pas les vôtres, utilisez votre propre appareil, ou un autre profil dans ce navigateur.</p>}
      <form className="section" onSubmit={(e) => void envoi(async (d) => { const m = String(d.get('phrase')); if ((await deverrouiller(local, m, autre)) === 'ancien') return setMotDePasse(m); suite(); })(e)}>
        <Ancre />
        <label>Mot de passe<input name="phrase" type="password" required autoComplete="current-password" autoFocus /></label>
        {erreur && <p className="discret">Sans réseau, un mot de passe changé sur un autre appareil n'est pas encore connu ici : essayez l'ancien.</p>}
        <Souvenir />
        <button className="bouton principal" disabled={occupe}>{occupe ? 'Vérification en cours' : 'Ouvrir'}</button>
      </form>
      <button type="button" className="bouton" onClick={() => setOubli(true)}>J'ai oublié mon mot de passe</button>
    </Cadre>
  );
}

/** Connecté, mais cet appareil n'a pas encore les données du compte : après un effacement, ou à la première ouverture depuis que le compte est partagé. */
export function Proteger({ existe, suite }: { /** Le compte a déjà un mot de passe. */ existe: boolean; suite: () => void }) {
  const [choisir, setChoisir] = useState(!existe), { erreur, occupe, envoi } = useSaisie();
  if (choisir) return <ChoisirMotDePasse suite={suite} />;
  return (
    <Cadre erreur={erreur}>
      <h1>Confirmez votre mot de passe</h1>
      <p>Une seule fois sur cet appareil. Vous y retrouverez ensuite les mêmes données que sur vos autres appareils.</p>
      <form className="section" onSubmit={(e) => void envoi(async (d) => { const m = String(d.get('motdepasse')); await relierOuvert(local, m); suite(); })(e)}>
        <Ancre />
        <label>Mot de passe<input name="motdepasse" type="password" required autoComplete="current-password" autoFocus /></label>
        <Souvenir />
        <button className="bouton principal" disabled={occupe}>{occupe ? 'Vérification en cours' : 'Continuer'}</button>
      </form>
      <button type="button" className="bouton" onClick={() => setChoisir(true)}>J'ai oublié mon mot de passe</button>
    </Cadre>
  );
}

/** Remplace la phrase d'un compte ancien, ou un mot de passe oublié. */
export function ChoisirMotDePasse({ suite }: { suite: () => void }) {
  const { erreur, setErreur, occupe, envoi } = useSaisie();
  return (
    <Cadre erreur={erreur}>
      <h1>Choisir votre mot de passe</h1>
      <p>Il sera le même sur tous vos appareils. Vos données ne changent pas.</p>
      <form className="section" onSubmit={(e) => void envoi(async (d) => {
        const m = String(d.get('nouveau')), non = refus(m, String(d.get('encore')));
        if (non) return setErreur(non);
        try { await poserMotDePasse(local, m); } catch (x) { if (!estPreuveRequise(x) && !(x instanceof CleManquante)) throw x; return setErreur('Déconnectez-vous, puis touchez « Mot de passe oublié » et saisissez un code de secours.'); }
        suite();
      })(e)}>
        <NouveauMotDePasse libelle="Nouveau mot de passe" />
        <Souvenir />
        <button className="bouton principal" disabled={occupe}>{occupe ? 'Enregistrement en cours' : 'Enregistrer et continuer'}</button>
      </form>
    </Cadre>
  );
}

const PROTECTION = { android: "La clé est protégée par le système sécurisé d'Android.", trousseau: "Le navigateur chiffre la clé avec le trousseau d'Apple.", cookie: "La clé est protégée par le navigateur et par votre session d'ordinateur.", telephone: "La clé reste dans l'espace privé du navigateur, fermé aux autres applications. Effacer les données du navigateur l'efface, avec tout Siloto : gardez une copie." };

export function ResterOuvert() {
  const [oui, setOui] = useState<boolean>(), sorte = sorteDAppareil();
  useEffect(() => void resteOuvert(local).then(setOui), []);
  if (oui === undefined) return null;
  if (!sorte) return <Souvenir />;
  return (
    <>
      <label className="case"><input type="checkbox" checked={oui} onChange={() => void choisirRester(local, !oui).catch(() => {}).then(() => resteOuvert(local)).then(setOui)} />Rester ouvert sur cet appareil</label>
      <p className="discret">{oui ? `Siloto s'ouvre sans mot de passe, même après plusieurs jours. ${PROTECTION[sorte]} Toute personne qui utilise cet appareil déverrouillé peut lire vos données.` : 'Siloto demande le mot de passe à chaque ouverture, après 15 minutes en arrière-plan ou 30 minutes sans geste. Rafraîchir la page ne le redemande pas.'}</p>
    </>
  );
}

export function ChangerMotDePasse() {
  const [retour, setRetour] = useState(''), { erreur, setErreur, occupe, envoi } = useSaisie();
  return (
    <form className="section" onSubmit={(e) => { const f = e.currentTarget; void envoi(async (d) => {
      const m = String(d.get('nouveau')), non = refus(m, String(d.get('encore')));
      setRetour('');
      if (non) return setErreur(non);
      await poserMotDePasse(local, m, String(d.get('actuel')));
      f.reset();
      setRetour('Mot de passe changé pour tout votre compte. Vos autres appareils restent ouverts, et vos anciennes copies gardent leur phrase.');
    })(e); }}>
      <label>Mot de passe actuel<input name="actuel" type="password" required autoComplete="current-password" /></label>
      <NouveauMotDePasse libelle="Nouveau mot de passe" />
      <button className="bouton" disabled={occupe}>{occupe ? 'Changement en cours' : 'Changer le mot de passe'}</button>
      {erreur && <p role="alert" className="alerte">{erreur}</p>}{retour && <p role="status">{retour}</p>}
    </form>
  );
}
