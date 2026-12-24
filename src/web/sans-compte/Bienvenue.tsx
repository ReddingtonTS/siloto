import { useState, type FormEvent } from 'react';
import { local } from '../base-locale.ts';
import { Logo, momentDe, Paysage } from '../decor.tsx';
import { PROTEGEE } from '../mode.ts';
import { ReprendreCopie } from './Copie.tsx';

export function Bienvenue({ suite }: { suite: () => void }) {
  const [reprise, setReprise] = useState(false);
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await local.meta.put({ cle: 'nom', valeur: String(new FormData(e.currentTarget).get('nom')).trim() });
    suite();
  }
  return (
    <div className="seuil">
      <div className="hero"><Paysage moment={momentDe(new Date())} /><div><div className="enseigne"><Logo taille={40} />Siloto</div></div></div>
      <main>
        {reprise ? <>
          <h1>Reprendre une copie</h1>
          <ReprendreCopie suite={suite} />
          <button type="button" className="bouton" onClick={() => setReprise(false)}>Revenir</button>
        </> : <>
          <h1>Bienvenue</h1>
          <p>{PROTEGEE ? 'Siloto garde tout sur cet appareil, chiffré avec votre phrase. Vos données ne sont pas envoyées sur Internet.' : "Siloto garde tout sur cet appareil. Rien n'est envoyé sur Internet et aucun compte n'est nécessaire."}</p>
          <form className="section" onSubmit={(e) => void envoi(e)}>
            <label>Votre prénom<input name="nom" required maxLength={80} pattern=".*\S.*" autoComplete="given-name" /></label>
            <button className="bouton principal">Commencer</button>
          </form>
          <button type="button" className="bouton" onClick={() => setReprise(true)}>J'ai déjà une copie</button>
        </>}
      </main>
    </div>
  );
}
