import { useState, type FormEvent } from 'react';
import { local } from '../base-locale.ts';
import { Logo, momentDe, Paysage } from '../decor.tsx';
import { PROTEGEE } from '../mode.ts';
import { ID_NOM, marquer } from '../compte/suivi.ts';
import { ReprendreCopie } from './Copie.tsx';

export function Bienvenue({ suite }: { suite: () => void }) {
  const [reprise, setReprise] = useState(false);
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await local.meta.put({ cle: 'nom', valeur: String(new FormData(e.currentTarget).get('nom')).trim() });
    await marquer(local, [ID_NOM]);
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
          <p>{PROTEGEE ? 'Vous retrouverez les mêmes données sur tous vos appareils. Elles sont chiffrées avant de partir : le serveur ne peut pas les lire.' : "Siloto garde tout sur cet appareil. Rien n'est envoyé sur Internet et aucun compte n'est nécessaire."}</p>
          <form className="section" onSubmit={(e) => void envoi(e)}>
            <label>Votre prénom<input name="nom" required maxLength={80} pattern=".*\S.*" autoComplete="off" /></label>
            <button className="bouton principal">Commencer</button>
          </form>
          <button type="button" className="bouton" onClick={() => setReprise(true)}>J'ai déjà une copie</button>
        </>}
      </main>
    </div>
  );
}
