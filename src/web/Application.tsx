import { liveQuery } from 'dexie';
import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ErreurReseau, lire } from './api.ts';
import { lireMeta, local } from './base-locale.ts';
import { Accueil } from './ecrans/Accueil.tsx';
import { Finances } from './ecrans/Finances.tsx';
import { BarreFinances } from './ecrans/finances/cadre.tsx';
import { Bilans } from './ecrans/Bilans.tsx';
import { Calendrier } from './ecrans/Calendrier.tsx';
import { Famille } from './ecrans/Famille.tsx';
import { Projets } from './ecrans/Projets.tsx';
import { Recherche } from './ecrans/Recherche.tsx';
import { RetourRevision } from './ecrans/revisions/retour.tsx';
import { Religion } from './ecrans/Religion.tsx';
import { Memorisation } from './ecrans/religion/Memorisation.tsx';
import { Reglages } from './ecrans/Reglages.tsx';
import { Salat } from './ecrans/Salat.tsx';
import { Sport } from './ecrans/Sport.tsx';
import { RappelsFamille } from './rappels-famille.tsx';
import { RappelsJeune } from './rappels-jeune.tsx';
import { Seuil } from './ecrans/Seuil.tsx';
import { lancerSynchro, SANS_COMPTE, useSynchroAutomatique } from './etat.ts';
import { lireCleCompte } from './compte/trousseau.ts';
import { Bienvenue } from './sans-compte/Bienvenue.tsx';
import { ReglagesSansCompte } from './sans-compte/ReglagesSansCompte.tsx';
import { Logo, Motif } from './decor.tsx';
import { PROTEGEE } from './mode.ts';
import { estOuvert } from './verrou/chiffrement.ts';
import { cleDeConfiance, resteOuvert } from './verrou/confiance.ts';
import { confierAuDepart, reprendreCle, rouvrir, verrouiller } from './verrou/rafraichir.ts';
import { allerConnexion, verifierSession } from './verrou/session.ts';
import { aUnVerrou, compteLie, lierCompte, surveiller } from './verrou/verrou.ts';
import { ChoisirMotDePasse, Proteger, Verrou } from './verrou/Verrou.tsx';
import { Bascule } from './ecrans/Apparence.tsx';
import { Icone } from './icones.tsx';
import { adresseActuelle, BARRE, livreOuvert, MENU, moduleDe, ouvrageOuvert, revisionOuverte, sourateOuverte } from './modules.ts';

// Chargé à part : le lecteur et ses empreintes n'alourdissent pas l'ouverture de Siloto.
const Lecteur = lazy(() => import('./ecrans/religion/Lecteur.tsx'));
const SessionRevision = lazy(() => import('./ecrans/revisions/SessionRevision.tsx'));
const LecteurCours = lazy(() => import('./ecrans/cours/LecteurCours.tsx'));

const LecteurLivre = lazy(() => import('./ecrans/bibliotheque/LecteurLivre.tsx'));

/** Le prénom arrive parmi les premiers : inutile d'attendre les livres pour ouvrir Siloto. */
const prenomRecu = () => new Promise<void>((fini) => { const s = liveQuery(() => lireMeta<string>(local, 'nom')).subscribe((n) => { if (n !== undefined) { fini(); setTimeout(() => s.unsubscribe()); } }); });

type Phase = 'chargement' | 'reception' | 'indisponible' | 'installation' | 'connexion' | 'proteger' | 'verrouille' | 'choisir' | 'ouvert';

export function Application() {
  const [phase, setPhase] = useState<Phase>('chargement');
  const [nom, setNom] = useState('');
  /** Compte connecté, quand le réseau a permis de le vérifier. */
  const [compte, setCompte] = useState<{ id?: string; autre: boolean; motDePasse?: boolean }>({ autre: false });

  /** Un compte d'avant le mot de passe en choisit un, une fois ses données ouvertes. */
  const aChoisir = useRef(false);

  /** L'appareil n'a pas la clé actuelle du compte : le mot de passe la rend. Faux sans réseau, où rien ne peut être vérifié. */
  const demanderMotDePasse = useCallback(async () => {
    const { motDePasse } = await verifierSession();
    if (motDePasse === undefined) return false;
    setCompte((c) => ({ ...c, motDePasse }));
    setPhase(motDePasse ? 'proteger' : 'choisir');
    return true;
  }, []);
  const verifier = useCallback(async () => {
    if (PROTEGEE && !estOuvert()) {
      // La connexion reste vérifiée à chaque rafraîchissement : seul le mot de passe n'est pas redemandé, ni après une fermeture si l'appareil s'en souvient.
      const [s, cle] = await Promise.all([verifierSession(), reprendreCle()]);
      if (s.etat === 'fermee') return allerConnexion();
      const lie = await compteLie(local), autre = !!s.compte && !!lie && lie !== s.compte;
      setCompte({ id: s.compte, autre, motDePasse: s.motDePasse });
      aChoisir.current = !autre && s.motDePasse === false;
      if (autre || !((await rouvrir(local, cle)) || (await rouvrir(local, await cleDeConfiance(local))))) return setPhase((await aUnVerrou(local)) ? 'verrouille' : 'proteger');
    }
    if (aChoisir.current) return setPhase('choisir');
    if (PROTEGEE && !(await lireCleCompte(local)) && (await demanderMotDePasse())) return;
    if (SANS_COMPTE) {
      let prenom = await lireMeta<string>(local, 'nom');
      if (PROTEGEE && prenom === undefined) {
        // Un nouvel appareil reçoit d'abord les données du compte, prénom compris.
        setPhase('reception');
        await Promise.race([lancerSynchro(), prenomRecu()]);
        prenom = await lireMeta<string>(local, 'nom');
      }
      setNom(prenom ?? '');
      return setPhase(prenom === undefined ? 'installation' : 'ouvert');
    }
    try {
      const e = await lire<{ installe: boolean; connecte: boolean; nom?: string }>('/etat');
      if (e.connecte) {
        await local.meta.put({ cle: 'nom', valeur: e.nom });
        setNom(e.nom ?? '');
      }
      setPhase(e.connecte ? 'ouvert' : e.installe ? 'connexion' : 'installation');
    } catch (e) {
      // Sans réseau, un appareil déjà connecté garde l'accès à sa copie locale.
      const connu = await lireMeta<string>(local, 'nom');
      if (connu !== undefined && e instanceof ErreurReseau) {
        setNom(connu);
        setPhase('ouvert');
      } else setPhase('indisponible');
    }
  }, [demanderMotDePasse]);
  useEffect(() => void verifier(), [verifier]);
  useEffect(() => {
    if (!PROTEGEE || phase !== 'ouvert') return;
    // Au retour dans Siloto, une déconnexion faite depuis un autre appareil prend effet.
    const retour = () => { if (!document.hidden) void verifierSession().then((s) => { if (s.etat === 'fermee') allerConnexion(); }); };
    document.addEventListener('visibilitychange', retour);
    const arreter = surveiller(() => void resteOuvert(local).then((oui) => { if (!oui) verrouiller(); }));
    return () => { arreter(); document.removeEventListener('visibilitychange', retour); };
  }, [phase]);
  // Dès que la clé existe, écran de bienvenue compris.
  useEffect(() => (PROTEGEE ? confierAuDepart() : undefined), []);
  const deconnecte = useCallback(() => (PROTEGEE ? void allerConnexion() : setPhase('connexion')), []);
  const relier = useCallback(() => void demanderMotDePasse(), [demanderMotDePasse]);

  if (phase === 'chargement') return null;
  if (phase === 'reception') return <main className="page"><p className="carte" role="status">Vos données arrivent.</p></main>;
  if (phase === 'ouvert') return <><RappelsJeune /><RappelsFamille /><Ouverte nom={nom} deconnecte={deconnecte} relier={relier} efface={() => void verifier()} /></>;
  const deverrouille = () => { if (phase !== 'verrouille') aChoisir.current = false; void (compte.id ? lierCompte(local, compte.id) : Promise.resolve()).then(verifier); };
  if (phase === 'verrouille') return <Verrou autre={compte.autre} suite={deverrouille} />;
  if (phase === 'proteger') return <Proteger existe={compte.motDePasse === true} suite={deverrouille} />;
  if (phase === 'choisir') return <ChoisirMotDePasse suite={deverrouille} />;
  if (SANS_COMPTE) return <Bienvenue suite={() => void verifier()} />;
  return <Seuil phase={phase} suite={() => void verifier()} />;
}

const surAdresse = (f: () => void) => (addEventListener('hashchange', f), () => removeEventListener('hashchange', f));

/** Ce qui n'est pas déjà dans la barre du bas. */
function Plus() {
  const autres = MENU.filter((m) => !BARRE.some(([p]) => p === m.page));
  return (
    <main className="page tous-espaces">
      <h1>Tous vos espaces</h1>
      <div>{[...new Set(autres.map((m) => m.groupe))].map((g) => (
        <section className="section" key={g}><h2>{g || 'Au quotidien'}</h2>
          <div className="espaces">{autres.filter((m) => m.groupe === g).map((m) => (
            <a key={m.page} className="espace" data-m={m.teinte} href={`#/${m.page}`} aria-label={m.nom}><Motif teinte={m.teinte} /><span className="tuile"><Icone nom={m.icone} taille={22} /></span><span><strong>{m.nom}</strong><small>{m.mot}</small></span></a>
          ))}</div></section>
      ))}</div>
    </main>
  );
}

function Navigation({ page, adresse }: { page: string; adresse: string }) {
  return (
    <>
      {page === 'finances' ? <BarreFinances adresse={adresse} /> : <nav className="barre" aria-label="Navigation principale">{BARRE.map(([p, nom, icone]) => (
        <a key={p} href={`#/${p}`} aria-current={page === p.split('/')[0] ? 'page' : undefined}><Icone nom={icone} taille={25} /><span>{nom}</span></a>
      ))}</nav>}
      <nav className="volet" aria-label="Menu général">
        <div className="enseigne"><Logo taille={40} /><span>Siloto</span><a className="loupe" href="#/recherche" aria-label="Recherche" title="Recherche" aria-current={page === 'recherche' ? 'page' : undefined}><Icone nom="recherche" taille={20} /></a></div>
        {MENU.map((m, i) => (
          <Fragment key={m.page}>
            {m.groupe && m.groupe !== MENU[i - 1]?.groupe && <p className="groupe">{m.groupe}</p>}
            <a href={`#/${m.page}`} aria-current={page === m.page ? 'page' : undefined}><Icone nom={m.icone} taille={21} /><span>{m.nom}</span></a>
          </Fragment>
        ))}
        <div className="pied"><Bascule /></div>
      </nav>
    </>
  );
}

function Ouverte({ nom, deconnecte, relier, efface }: { nom: string; deconnecte: () => void; relier: () => void; efface: () => void }) {
  useSynchroAutomatique(deconnecte, relier);
  const adresse = useSyncExternalStore(surAdresse, () => adresseActuelle(location.hash.replace(/^#\/?/, ''))), [page = '', detail] = adresse.split('/'), seance = sourateOuverte(adresse), livre = SANS_COMPTE ? livreOuvert(adresse) : null, revision = SANS_COMPTE ? revisionOuverte(adresse) : null, ouvrage = SANS_COMPTE ? ouvrageOuvert(adresse) : null;
  useEffect(() => {
    // Accolades nécessaires : scrollTo renvoie une promesse dans les navigateurs récents.
    scrollTo(0, 0);
  }, [page, seance, (page === 'finances' || page === 'sport' || page === 'calendrier' || page === 'famille' || page === 'projets') && adresse, revision?.id]);
  const ecran = () => {
    switch (page) {
      case 'salat': return <Salat />;
      case 'sport': return <Sport key={detail} adresse={adresse} />;
      case 'finances': return <Finances adresse={adresse} />;
      case 'calendrier': return <Calendrier partie={detail} />;
      case 'religion': return <Religion partie={detail} />;
      case 'famille': return <Famille adresse={adresse} />;
      case 'projets': return <Projets adresse={adresse} />;
      case 'bilans': return <Bilans />;
      case 'recherche': return <Recherche />;
      case 'plus': return <Plus />;
      case 'reglages': return SANS_COMPTE ? <ReglagesSansCompte efface={efface} partie={detail} /> : <Reglages deconnecte={deconnecte} partie={detail} />;
      default: return <Accueil nom={nom} />;
    }
  };
  if (page === 'lire') return <div className="cadre" data-m="religion"><Suspense fallback={null}><Lecteur adresse={detail} /></Suspense></div>;
  if (livre) return <div className="cadre livre-ouvert" data-m="religion"><Suspense fallback={null}><LecteurCours key={livre.cle} cle={livre.cle} page={livre.page} haut={livre.haut} /></Suspense><RetourRevision /></div>;
  if (ouvrage) return <div className="cadre livre-ouvert" data-m="religion"><Suspense fallback={null}><LecteurLivre key={ouvrage} id={ouvrage} /></Suspense></div>;
  if (revision) return <div className="cadre session-ouverte" data-m="religion"><Suspense fallback={null}><SessionRevision key={revision.id} {...revision} /></Suspense></div>;
  if (seance) return <div className="cadre immersif" data-m="religion"><Memorisation /></div>;
  return (
    <div className="cadre" data-m={moduleDe(page).teinte}>
      {page !== 'finances' && MENU.some((m) => m.page && m.page === page) || page === 'plus' || page === 'recherche' ? <div className="tete"><a className="bouton-menu" href="#/plus" aria-label="Menu"><Icone nom="tiroir" taille={26} /></a><a className="enseigne" href="#/" aria-label="Siloto"><Logo taille={28} /><span>Siloto</span></a><a className="bouton-menu loupe" href="#/recherche" aria-label="Recherche" aria-current={page === 'recherche' ? 'page' : undefined}><Icone nom="recherche" taille={22} /></a></div> : null}
      {ecran()}
      <Navigation page={page} adresse={adresse} />
    </div>
  );
}
