import { useState, type FormEvent, type ReactNode } from 'react';
import { connecter, envoyer, installer, messageErreur, nomAppareil } from '../api.ts';
import { Logo, momentDe, Paysage } from '../decor.tsx';
import { Icone } from '../icones.tsx';

/** L'empreinte ouvre seulement la clé rangée dans l'appareil. Ce qui prouve l'identité au serveur, c'est la signature de cette clé. */
const PreuveExpliquee = () => <p className="discret">Votre appareil crée une clé d'accès et la garde. Votre empreinte, votre visage ou son code servent à l'utiliser, et ne quittent jamais l'appareil. Siloto reçoit une preuve signée par cette clé, qu'il vérifie en ligne.</p>;

export function CodesSecours({ codes, suite }: { codes: string[]; suite: () => void }) {
  const [garde, setGarde] = useState(false);
  const [copie, setCopie] = useState(false);
  return (
    <>
      <h1>Vos codes de secours</h1>
      <p>Si vous perdez tous vos appareils, un de ces codes vous rendra l'accès. Chacun sert une seule fois. Ils ne seront plus jamais affichés.</p>
      <ol className="carte codes" aria-label="Codes de secours">{codes.map((c) => <li key={c}>{c}</li>)}</ol>
      <div className="actions">
        <button type="button" className="bouton" onClick={() => print()}>Imprimer</button>
        <button type="button" className="bouton" onClick={() => void navigator.clipboard.writeText(codes.join('\n')).then(() => setCopie(true)).catch(() => {})}>{copie ? 'Copiés' : 'Copier'}</button>
      </div>
      <label className="case"><input type="checkbox" checked={garde} onChange={(e) => setGarde(e.target.checked)} />Je les ai rangés en lieu sûr, hors de cet appareil</label>
      <button type="button" className="bouton principal" disabled={!garde} onClick={suite}>Continuer</button>
    </>
  );
}

/** `invitable` : la version protégée accepte un second compte, sur invitation. */
export function Seuil({ phase, suite, invitable = false }: { phase: 'indisponible' | 'installation' | 'connexion'; suite: () => void; invitable?: boolean }) {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [secours, setSecours] = useState(false);
  const [invite, setInvite] = useState(false);
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);

  async function tenter(faire: () => Promise<void>) {
    setErreur('');
    setOccupe(true);
    try { await faire(); } catch (e) { setErreur(messageErreur(e)); } finally { setOccupe(false); }
  }
  const envoi = (faire: (d: FormData) => Promise<void>) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    void tenter(() => faire(d));
  };
  const texte = (d: FormData, k: string) => String(d.get(k) ?? '').trim();

  let contenu: ReactNode;
  if (codes) contenu = <CodesSecours codes={codes} suite={suite} />;
  else if (phase === 'indisponible') contenu = (
    <>
      <h1>Siloto est injoignable</h1>
      <p>Vérifiez votre connexion, puis réessayez.</p>
      <button type="button" className="bouton principal" onClick={suite}>Réessayer</button>
    </>
  );
  else if (phase === 'installation' || invite) contenu = (
    <form className="section" onSubmit={envoi(async (d) => setCodes((await installer(texte(d, 'code'), invitable ? undefined : texte(d, 'nom'))).codes))}>
      <h1>Créer votre espace</h1>
      <p>{invite ? "Cette invitation crée le second et dernier compte de Siloto. Il est séparé du premier." : invitable ? 'Ce compte sera le compte principal. Personne ne peut s\'inscrire sans votre invitation.' : "Siloto n'a qu'un seul compte, le vôtre."} Il n'y a pas de mot de passe.</p>
      <PreuveExpliquee />
      {!invitable && <label>Votre prénom<input name="nom" required maxLength={80} autoComplete="given-name" /></label>}
      <label>{invite ? "Code d'invitation" : "Code d'installation"}<input name="code" type="password" required autoComplete="off" /></label>
      <button className="bouton principal" disabled={occupe}><Icone nom="cle" />Créer ma clé d'accès</button>
      {invite && <button type="button" className="bouton" onClick={() => { setErreur(''); setInvite(false); }}>Revenir</button>}
    </form>
  );
  else if (secours) contenu = (
    <form className="section" onSubmit={envoi(async (d) => { await envoyer('/secours', { code: texte(d, 'code'), appareil: nomAppareil() }); suite(); })}>
      <h1>Code de secours</h1>
      <p>Saisissez l'un de vos codes. Pensez ensuite à ajouter une clé d'accès à cet appareil dans les réglages.</p>
      <label>Code de secours<input name="code" required autoComplete="off" autoCapitalize="characters" spellCheck={false} /></label>
      <button className="bouton principal" disabled={occupe}>Ouvrir Siloto</button>
      <button type="button" className="bouton" onClick={() => setSecours(false)}>Revenir à la clé d'accès</button>
    </form>
  );
  else contenu = (
    <>
      <h1>Bon retour</h1>
      <p>Ouvrez Siloto avec votre empreinte, votre visage ou le code de votre appareil.</p>
      <button type="button" className="bouton principal" disabled={occupe} onClick={() => void tenter(async () => { await connecter(); suite(); })}><Icone nom="cle" />Ouvrir Siloto</button>
      <button type="button" className="bouton" onClick={() => setSecours(true)}>Utiliser un code de secours</button>
      {invitable && <button type="button" className="bouton" onClick={() => { setErreur(''); setInvite(true); }}>J'ai reçu une invitation</button>}
    </>
  );

  return (
    <div className="seuil">
      <div className="hero"><Paysage moment={momentDe(new Date())} /><div><div className="enseigne"><Logo taille={40} />Siloto</div></div></div>
      <main>{contenu}{erreur && <p role="alert" className="alerte">{erreur}</p>}</main>
    </div>
  );
}
