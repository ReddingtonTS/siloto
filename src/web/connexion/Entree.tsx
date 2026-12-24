import { useState, type FormEvent, type ReactNode } from 'react';
import { messageErreur } from '../api.ts';
import { local } from '../base-locale.ts';
import type { CleCompte } from '../compte/trousseau.ts';
import { Logo, momentDe, Paysage } from '../decor.tsx';
import { CodesSecours } from '../ecrans/Seuil.tsx';
import { sorteDAppareil, veutRester } from '../verrou/confiance.ts';
import { ErreurVerrou, LONGUEUR_MIN } from '../verrou/verrou.ts';
import { choisirApresCode, creerCompte, entrer, entrerAvecCode, ouvrirAppareil, refus, renouvelerCodes, reprendreAvecAncien } from './motdepasse.ts';

const dire = (e: unknown) => (e instanceof ErreurVerrou ? e.message : messageErreur(e));
const texte = (d: FormData, k: string) => String(d.get(k) ?? '');

/** Deux saisies d'un nouveau mot de passe, avec ce qu'il faut savoir avant de le choisir. */
export const NouveauMotDePasse = ({ libelle = 'Votre mot de passe' }: { libelle?: string }) => (
  <>
    <input type="text" name="username" value="Siloto" autoComplete="username" readOnly hidden />
    <label>{libelle}<input name="nouveau" type="password" required autoComplete="new-password" /></label>
    <label>Le même, encore une fois<input name="encore" type="password" required autoComplete="new-password" /></label>
    <p className="discret">Au moins {LONGUEUR_MIN} caractères. Quatre ou cinq mots sans lien entre eux conviennent très bien. Il est le même sur tous vos appareils. Personne ne peut le retrouver, pas même Siloto.</p>
  </>
);
/** Les données d'un appareil utilisé avant le compte partagé gardent leur ancien mot de passe, jusqu'à cette dernière saisie. */
export const DonneesAnciennes = ({ bouton }: { bouton: ReactNode }) => (
  <>
    <h1>Vos anciennes données</h1>
    <p>Cet appareil contient des données notées avant votre compte partagé. Saisissez, une dernière fois, la phrase ou le mot de passe que vous utilisiez ici. Elles rejoindront votre compte, sans rien effacer.</p>
    <label>Ancienne phrase ou ancien mot de passe<input name="ancien" type="password" required autoComplete="off" autoFocus /></label>
    {bouton}
  </>
);
/** Ce que cet appareil fera après la connexion. */
export const Souvenir = () => (
  <p className="discret">{!veutRester() ? 'Vous avez choisi de saisir votre mot de passe à chaque ouverture.'
    : sorteDAppareil() ? 'Vous resterez connecté sur cet appareil.'
    : 'Dans ce navigateur, le mot de passe sera redemandé à chaque ouverture. Chrome, Edge et Safari le retiennent.'}</p>
);

type Mode = 'motdepasse' | 'secours' | 'nouveau' | 'invitation' | 'ancien';

/** Page de connexion de la version protégée : un compte, un seul mot de passe, saisi une fois par appareil. */
export function Entree({ phase, suite }: { phase: 'indisponible' | 'installation' | 'connexion'; suite: () => void }) {
  const [mode, setMode] = useState<Mode>('motdepasse'), [codes, setCodes] = useState<string[] | null>(null);
  /** Clé des données rendue par un code de secours, ou `null` pour un code d'avant. */
  const [rendue, setRendue] = useState<CleCompte | null>(null);
  const [motDePasse, setMotDePasse] = useState(''), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  const aller = (m: Mode) => { setErreur(''); setMode(m); };
  const envoi = (faire: (d: FormData) => Promise<void>) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    void tenter(() => faire(d));
  };
  async function tenter(faire: () => Promise<void>) {
    setErreur('');
    setOccupe(true);
    try { await faire(); } catch (e) { setErreur(dire(e)); } finally { setOccupe(false); }
  }
  /** Les données de l'appareil s'ouvrent avec le même mot de passe, ici même : il n'est donc saisi qu'une fois. */
  async function ouvrir(m: string) {
    if ((await ouvrirAppareil(local, m)) !== 'ancien') return suite();
    setMotDePasse(m);
    aller('ancien');
  }
  const bouton = (nom: string) => <button className="bouton principal" disabled={occupe}>{occupe ? 'Vérification en cours' : nom}</button>;

  let contenu: ReactNode;
  if (codes) contenu = <CodesSecours codes={codes} suite={suite} />;
  else if (phase === 'indisponible') contenu = (
    <>
      <h1>Siloto est injoignable</h1>
      <p>Vérifiez votre connexion, puis réessayez.</p>
      <button type="button" className="bouton principal" onClick={suite}>Réessayer</button>
    </>
  );
  else if (mode === 'ancien') contenu = (
    <form className="section" key="ancien" onSubmit={envoi(async (d) => { await reprendreAvecAncien(local, texte(d, 'ancien'), motDePasse); suite(); })}>
      <DonneesAnciennes bouton={bouton('Ouvrir mes données')} />
      <button type="button" className="bouton" onClick={suite}>Je ne l'ai plus</button>
    </form>
  );
  else if (phase === 'installation' || mode === 'invitation') {
    const invite = phase !== 'installation';
    contenu = (
      <form className="section" key="creer" onSubmit={envoi(async (d) => {
        const m = texte(d, 'nouveau'), non = refus(m, texte(d, 'encore'));
        if (non) return setErreur(non);
        await creerCompte(texte(d, 'code').trim(), m);
        setMotDePasse(m);
        if ((await ouvrirAppareil(local, m)) === 'ancien') return aller('ancien');
        setCodes(await renouvelerCodes(local));
      })}>
        <h1>Créer votre compte</h1>
        <p>{invite ? 'Cette invitation crée le second et dernier compte de Siloto. Il est séparé du premier.' : 'Ce compte sera le compte principal. Personne ne peut s\'inscrire sans votre invitation.'}</p>
        <label>{invite ? "Code d'invitation" : "Code d'installation"}<input name="code" type="password" required autoComplete="off" /></label>
        <NouveauMotDePasse />
        {bouton('Créer mon compte')}
        {invite && <button type="button" className="bouton" onClick={() => aller('motdepasse')}>Revenir</button>}
      </form>
    );
  } else if (mode === 'secours') contenu = (
    <form className="section" key="secours" onSubmit={envoi(async (d) => { setRendue(await entrerAvecCode(texte(d, 'code').trim())); aller('nouveau'); })}>
      <h1>Mot de passe oublié</h1>
      <p>Saisissez l'un de vos codes de secours. Vous choisirez ensuite un nouveau mot de passe.</p>
      <label>Code de secours<input name="code" required autoComplete="off" autoCapitalize="characters" spellCheck={false} /></label>
      {bouton('Continuer')}
      <button type="button" className="bouton" onClick={() => aller('motdepasse')}>Revenir</button>
    </form>
  );
  else if (mode === 'nouveau') contenu = (
    <form className="section" key="nouveau" onSubmit={envoi(async (d) => {
      const m = texte(d, 'nouveau'), non = refus(m, texte(d, 'encore'));
      if (non) return setErreur(non);
      await choisirApresCode(local, m, rendue, d.get('recommencer') === 'oui');
      suite();
    })}>
      <h1>Nouveau mot de passe</h1>
      {!rendue && <>
        <p className="alerte">Ce code est d'un ancien modèle : il ouvre votre compte, mais pas les données déjà en ligne. Si un autre appareil est encore connecté, elles y restent et reviendront dans votre compte.</p>
        <p>Ce qui n'est sur aucun appareil ni dans une copie sera perdu.</p>
        <label className="case"><input type="checkbox" name="recommencer" value="oui" required />J'ai compris</label>
      </>}
      <NouveauMotDePasse libelle="Nouveau mot de passe" />
      {bouton('Enregistrer et continuer')}
    </form>
  );
  else contenu = (
    <>
      <form className="section" key="entrer" onSubmit={envoi(async (d) => { const m = texte(d, 'motdepasse'); await entrer(m); await ouvrir(m); })}>
        <h1>Connexion</h1>
        <input type="text" name="username" value="Siloto" autoComplete="username" readOnly hidden />
        <label>Mot de passe<input name="motdepasse" type="password" required autoComplete="current-password" /></label>
        <Souvenir />
        {bouton('Se connecter')}
      </form>
      <button type="button" className="bouton" onClick={() => aller('secours')}>Mot de passe oublié</button>
      <button type="button" className="bouton" onClick={() => aller('invitation')}>J'ai reçu une invitation</button>
    </>
  );

  return (
    <div className="seuil">
      <div className="hero"><Paysage moment={momentDe(new Date())} /><div><div className="enseigne"><Logo taille={40} />Siloto</div></div></div>
      <main>{contenu}{erreur && <p role="alert" className="alerte">{erreur}</p>}</main>
    </div>
  );
}
