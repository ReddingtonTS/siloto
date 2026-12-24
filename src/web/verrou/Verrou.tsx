import { useState, type FormEvent } from 'react';
import { local, viderAppareil } from '../base-locale.ts';
import { Logo, momentDe, Paysage } from '../decor.tsx';
import { changerPhrase, creerVerrou, ErreurVerrou, LONGUEUR_MIN, ouvrirVerrou } from './verrou.ts';

const dire = (e: unknown) => (e instanceof ErreurVerrou ? e.message : 'Une erreur est survenue. Réessayez dans un instant.');
const Conseil = () => <p className="discret">Au moins {LONGUEUR_MIN} caractères. Plusieurs mots sans lien entre eux conviennent très bien. Le gestionnaire de mots de passe de votre appareil peut la retenir.</p>;
const DEUX = 'Les deux phrases sont différentes.';

/** Avant toute donnée : choisir la phrase la première fois, la saisir ensuite. */
export function Verrou({ nouveau, autre, suite }: { nouveau: boolean; /** Ces données viennent d'un autre compte que celui connecté. */ autre: boolean; suite: () => void }) {
  const [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false), [oubli, setOubli] = useState(false);
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget), phrase = String(d.get('phrase'));
    if (nouveau && phrase !== d.get('encore')) return setErreur(DEUX);
    setErreur('');
    setOccupe(true);
    try { await (nouveau ? creerVerrou : ouvrirVerrou)(local, phrase); suite(); } catch (x) { setErreur(dire(x)); } finally { setOccupe(false); }
  }
  return (
    <div className="seuil">
      <div className="hero"><Paysage moment={momentDe(new Date())} /><div><div className="enseigne"><Logo taille={40} />Siloto</div></div></div>
      <main>
        {oubli ? <>
          <h1>Phrase oubliée</h1>
          <p>Personne ne peut retrouver cette phrase, ni ouvrir les données de cet appareil sans elle. Vous pouvez effacer Siloto de cet appareil, choisir une nouvelle phrase, puis reprendre une copie de sauvegarde.</p>
          <p className="alerte">Ce qui n'est pas dans une copie sera perdu définitivement.</p>
          <button type="button" className="bouton principal" onClick={() => setOubli(false)}>Revenir</button>
          <button type="button" className="bouton" onClick={() => void viderAppareil(local, true).then(() => location.reload())}>Tout effacer de cet appareil</button>
        </> : <>
          <h1>{nouveau ? 'Protéger cet appareil' : 'Siloto est verrouillé'}</h1>
          <p>{nouveau ? 'Vos données resteront sur cet appareil, chiffrées avec une phrase que vous choisissez. Siloto la demandera à chaque ouverture, même sans réseau, mais pas après un simple rafraîchissement.' : 'Saisissez la phrase de cet appareil pour ouvrir vos données.'}</p>
          {autre && !nouveau && <p className="alerte">Cet appareil garde les données d'un autre compte que le vôtre. Si ce ne sont pas les vôtres, utilisez votre propre appareil, ou un autre profil dans ce navigateur.</p>}
          <form className="section" onSubmit={(e) => void envoi(e)}>
            {/* Nom fixe : il aide le gestionnaire de mots de passe à proposer la bonne phrase. */}
            <input type="text" name="username" value="Siloto" autoComplete="username" readOnly hidden />
            <label>Phrase de l'appareil<input name="phrase" type="password" required minLength={nouveau ? LONGUEUR_MIN : undefined} autoComplete={nouveau ? 'new-password' : 'current-password'} autoFocus /></label>
            {nouveau && <><label>La même phrase, encore une fois<input name="encore" type="password" required autoComplete="new-password" /></label><Conseil />
              <p><strong>Sans elle, personne ne pourra rouvrir ces données, pas même vous.</strong> Faites aussi des copies de sauvegarde.</p></>}
            <button className="bouton principal" disabled={occupe}>{occupe ? 'Vérification en cours' : nouveau ? 'Protéger et continuer' : 'Ouvrir'}</button>
          </form>
          {!nouveau && <button type="button" className="bouton" onClick={() => { setErreur(''); setOubli(true); }}>J'ai oublié ma phrase</button>}
        </>}
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
      </main>
    </div>
  );
}

export function ChangerPhrase() {
  const [retour, setRetour] = useState(''), [occupe, setOccupe] = useState(false);
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget, d = new FormData(f), nouvelle = String(d.get('nouvelle'));
    if (nouvelle !== d.get('encore')) return setRetour(DEUX);
    setRetour('');
    setOccupe(true);
    try { await changerPhrase(local, String(d.get('ancienne')), nouvelle); f.reset(); setRetour('Phrase changée sur cet appareil. Vos anciennes copies gardent la leur.'); } catch (x) { setRetour(dire(x)); } finally { setOccupe(false); }
  }
  return (
    <form className="section" onSubmit={(e) => void envoi(e)}>
      <label>Phrase actuelle<input name="ancienne" type="password" required autoComplete="current-password" /></label>
      <label>Nouvelle phrase<input name="nouvelle" type="password" required minLength={LONGUEUR_MIN} autoComplete="new-password" /></label>
      <label>La nouvelle phrase, encore une fois<input name="encore" type="password" required autoComplete="new-password" /></label>
      <Conseil />
      <button className="bouton" disabled={occupe}>{occupe ? 'Changement en cours' : 'Changer la phrase'}</button>
      {retour && <p role="status">{retour}</p>}
    </form>
  );
}
