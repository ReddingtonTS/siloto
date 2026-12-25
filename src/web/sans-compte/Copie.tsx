import { dansAndroid } from '../android.ts';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type FormEvent } from 'react';
import type { TypeFiche } from '../../partage/types-fiches.ts';
import { lireMeta, local } from '../base-locale.ts';
import { lancerSynchro } from '../etat.ts';
import { Icone } from '../icones.tsx';
import { PROTEGEE } from '../mode.ts';
import { choisirTheme, themeActuel } from '../theme.ts';
import { creerCopie, ErreurCopie, remettre, reprendreCopie, verifierCopie } from './sauvegarde.ts';

const jour = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const message = (e: unknown) => (e instanceof ErreurCopie ? e.message : 'Une erreur est survenue. Réessayez dans un instant.');

/** L'heure est dans le nom : plusieurs copies du même jour restent distinctes sur une clé ou un disque. */
const nomCopie = (d: Date) => `siloto-copie-${d.toLocaleString('sv').slice(0, 16).replace(' ', '-').replace(':', 'h')}.json`;

function useCopie() {
  return useLiveQuery(async () => {
    const le = await lireMeta<string>(local, 'copieLe');
    return { le, nouveautes: (await local.fiches.filter((f) => !le || (f.modifieLe ?? '') > le).count()) + (await local.ouvrages.filter((o) => !le || o.ajouteLe > le || (o.carnet?.ajouteLe ?? '') > le).count()) };
  }, []);
}

/** Vrai seulement quand il y a du nouveau et que la dernière copie a plus de deux semaines. */
export function useCopieConseillee() {
  const c = useCopie();
  return !!c?.nouveautes && (!c.le || Date.now() - Date.parse(c.le) > 14 * 86_400_000);
}
export const EtatAppareil = () => <p className="etat"><Icone nom="coche" taille={18} />Enregistré sur cet appareil</p>;

export function InviteCopie() {
  if (!useCopieConseillee()) return null;
  return (
    <section className="carte">
      <h3>Garder une copie</h3>
      <p>{PROTEGEE ? "Vos appareils partagent les mêmes données, mais une erreur s'y partage aussi. Une copie dans un fichier vous en protège." : 'Vos données sont seulement sur cet appareil. Une copie dans un fichier vous protège en cas de perte ou de panne.'}</p>
      <div><a className="bouton" href="#/reglages/copie">Faire une copie</a></div>
    </section>
  );
}

/** La version protégée garde aussi les données dans le compte : le dire évite une fausse alarme. */
const DANS_COMPTE = PROTEGEE ? ' Ce qui est déjà synchronisé reste dans votre compte.' : '';

/** Ce que le navigateur a répondu à la demande de protection, faite à chaque ouverture (`useSynchroAutomatique`). */
function Protection() {
  const [etat, setEtat] = useState<boolean | null>(null);
  useEffect(() => { void navigator.storage?.persisted?.().then(setEtat, () => {}); }, []);
  if (etat === null) return null;
  return <p className="discret">{etat ? 'Votre navigateur protège les données de Siloto : il ne les effacera pas de lui-même.'
    : dansAndroid() ? `Désinstaller Siloto, ou effacer ses données dans les paramètres du téléphone, efface tout ce qu'il contient sur cet appareil.${DANS_COMPTE} Une copie rangée ailleurs reste la sécurité la plus sûre.`
    : `Votre navigateur n'a pas accordé la protection des données. S'il manque de place, il pourrait les effacer de cet appareil.${DANS_COMPTE} Installer Siloto sur l'écran d'accueil aide souvent, et une copie reste la sécurité la plus sûre.`}</p>;
}

/** Ce qui reste lisible quand « Faire une copie » est replié. */
export function DerniereCopie() {
  const c = useCopie();
  return <>{c && (c.le ? `Dernière copie : ${jour(c.le)}` : 'Aucune copie pour le moment')}</>;
}

export function FaireCopie() {
  const [retour, setRetour] = useState('');
  const [occupe, setOccupe] = useState(false);
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget, d = new FormData(f), phrase = String(d.get('phrase'));
    if (phrase !== d.get('encore')) return setRetour('Les deux phrases sont différentes.');
    setRetour('');
    setOccupe(true);
    try {
      const le = new Date().toISOString();
      await remettre(nomCopie(new Date()), await creerCopie(local, phrase, themeActuel()), 'application/json');
      await local.meta.put({ cle: 'copieLe', valeur: le });
      f.reset();
      setRetour('Copie créée. Rangez-la ailleurs que sur cet appareil, et gardez aussi les précédentes.');
    } catch (x) { setRetour(message(x)); } finally { setOccupe(false); }
  }
  return (
    <form className="carte" onSubmit={(e) => void envoi(e)}>
      <p>Le fichier est chiffré avec votre phrase secrète. <strong>Sans elle, personne ne pourra le rouvrir, pas même vous.</strong></p>
      <Protection />
      <p className="discret">Votre livre de cours, votre bibliothèque avec ses PDF et vos documents sont compris. Les documents gardent en plus la phrase du coffre-fort.</p>
      <label>Phrase secrète<input name="phrase" type="password" required minLength={12} autoComplete="new-password" /></label>
      <label>La même phrase, encore une fois<input name="encore" type="password" required autoComplete="new-password" /></label>
      <p className="discret">Au moins 12 caractères. Plusieurs mots sans lien entre eux conviennent très bien.</p>
      <button className="bouton principal" disabled={occupe}>{occupe ? 'Chiffrement en cours' : 'Créer la copie'}</button>
      {retour && <p role="status">{retour}</p>}
    </form>
  );
}

const compte = (n: number, un: string, plusieurs: string) => (n > 1 ? `${n} ${plusieurs}` : `${n} ${un}`);

/** Les mots les plus parlants pour la personne. Les autres types sont comptés ensemble. */
const NOMS: Partial<Record<TypeFiche, [string, string]>> = { mouvement: ['opération', 'opérations'], don: ['don', 'dons'], priere: ['prière', 'prières'], activite: ['activité sportive', 'activités sportives'], evenement: ['événement', 'événements'], projet: ['projet', 'projets'], proche: ['proche', 'proches'], cours: ['cours', 'cours'] };

function decrire(v: Awaited<ReturnType<typeof verifierCopie>>) {
  const types = Object.entries(v.parType) as [TypeFiche, number][], reste = types.reduce((s, [t, n]) => s + (NOMS[t] ? 0 : n), 0);
  const parts = [...types.flatMap(([t, n]) => { const m = NOMS[t]; return m ? [compte(n, ...m)] : []; }), ...(reste ? [compte(reste, 'autre élément', 'autres éléments')] : []), ...(v.livres ? [compte(v.livres, 'livre', 'livres')] : []), ...(v.sorties ? [compte(v.sorties, 'fichier GPX ou FIT', 'fichiers GPX ou FIT')] : []), ...(v.photos ? [compte(v.photos, 'photo', 'photos')] : []), ...(v.documents ? [compte(v.documents, 'document', 'documents')] : []), ...(v.corbeille ? [`${v.corbeille} dans la corbeille`] : [])];
  return `Cette copie${v.creeLe ? ` du ${jour(v.creeLe)}` : ''} s'ouvre et peut être reprise. Elle contient : ${parts.join(', ') || 'aucun élément'}. ${v.manquants ? `${compte(v.manquants, "élément de cet appareil n'y est pas, ou y est", "éléments de cet appareil n'y sont pas, ou y sont")} dans une version plus ancienne.` : "Tout ce qui est sur cet appareil s'y trouve."} Rien n'a été modifié.`;
}

export function ReprendreCopie({ suite }: { suite?: () => void }) {
  const [retour, setRetour] = useState('');
  const [occupe, setOccupe] = useState(false);
  async function envoi(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget, d = new FormData(f), verifier = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'verifier';
    setRetour('');
    setOccupe(true);
    try {
      const texte = await (d.get('fichier') as File).text(), phrase = String(d.get('phrase'));
      if (verifier) return setRetour(decrire(await verifierCopie(local, texte, phrase)));
      const r = await reprendreCopie(local, texte, phrase);
      if (r.theme) choisirTheme(r.theme);
      f.reset();
      setRetour(`Copie reprise : ${compte(r.ajoutees, 'élément ajouté', 'éléments ajoutés')}, ${compte(r.remplacees, 'mis à jour', 'mis à jour')}.${r.doubles ? ` Ces noms existaient déjà et sont maintenant présents deux fois : ${r.doubles.join(', ')}. Gardez celui que vous voulez, puis supprimez l'autre.` : ''}`);
      void lancerSynchro();
      suite?.();
    } catch (x) { setRetour(message(x)); } finally { setOccupe(false); }
  }
  return (
    <form className="carte" onSubmit={(e) => void envoi(e)}>
      <p>Les éléments de la copie s'ajoutent à ceux de cet appareil. Si un élément existe des deux côtés, le plus récent est gardé.{PROTEGEE && ' Tout rejoint ensuite votre compte, donc vos autres appareils.'}</p>
      <label>Fichier de copie<input name="fichier" type="file" accept=".json,application/json" required /></label>
      <label>Phrase secrète de la copie<input name="phrase" type="password" required autoComplete="off" /></label>
      <div className="actions"><button className="bouton" disabled={occupe}>{occupe ? 'Lecture en cours' : 'Reprendre cette copie'}</button>
        <button className="bouton" value="verifier" disabled={occupe}>Vérifier sans rien changer</button></div>
      {retour && <p role="status">{retour}</p>}
    </form>
  );
}
