import { useState } from 'react';
import { pluriel } from '../../../partage/bilans.ts';
import { CATEGORIES, taille } from '../../../partage/bibliotheque.ts';
import { Boite, ErreurSaisie, useEnvoi } from '../../composants.tsx';
import { lireChamp, Saisie, type Champ } from '../../formulaire.tsx';
import { Couverture } from './Couverture.tsx';
import { ajouter, analyser, messageLivre, type LivreLu } from './livres.ts';
import { PROTEGEE } from '../../mode.ts';

const ESSENTIELS: Champ[] = [
  { cle: 'titre', nom: 'Titre', genre: 'texte', requis: true }, { cle: 'auteur', nom: 'Auteur', genre: 'texte', requis: true },
  { cle: 'categorie', nom: 'Catégorie', genre: 'choix', requis: true, choix: CATEGORIES.map(([k, n]) => [k, n] as const) },
];
const FACULTATIFS: Champ[] = [
  { cle: 'traducteur', nom: 'Traduction', genre: 'texte' }, { cle: 'redacteur', nom: 'Rédaction', genre: 'texte' }, { cle: 'reviseur', nom: 'Révision du texte', genre: 'texte' },
  { cle: 'editeur', nom: 'Éditeur', genre: 'texte' }, { cle: 'edition', nom: 'Édition ou année', genre: 'texte' }, { cle: 'note', nom: 'Note personnelle', genre: 'long' },
];
export const CHAMPS_LIVRE = [...ESSENTIELS, ...FACULTATIFS];

export function AjouterLivre({ fermer, fini }: { fermer: () => void; fini: (message: string) => void }) {
  const [etat, setEtat] = useState<'repos' | 'lecture' | 'ajout'>('repos'), [lu, setLu] = useState<LivreLu | null>(null), [refus, setRefus] = useState('');
  const choisir = async (f: File | undefined) => {
    if (!f) return;
    setRefus(''); setLu(null); setEtat('lecture');
    try {
      const r = await analyser(f);
      if ('remis' in r) return fini(`Le PDF de « ${r.remis} » est de nouveau sur cet appareil.`);
      setLu(r);
    } catch (e) { setRefus(messageLivre(e)); } finally { setEtat('repos'); }
  };
  const { envoi, erreur } = useEnvoi(async (d) => {
    if (!lu) throw new ErreurSaisie("Choisissez d'abord le PDF du livre.");
    const champs = Object.fromEntries(CHAMPS_LIVRE.map((c) => [c.cle, lireChamp(d, c)]));
    setEtat('ajout');
    try { await ajouter(lu, champs); } catch (e) { throw new ErreurSaisie(messageLivre(e)); } finally { setEtat('repos'); }
    fini(`« ${String(champs.titre)} » est dans votre bibliothèque.`);
  }, fermer);
  return (
    <Boite titre="Ajouter un livre" fermer={fermer}>
      <form onSubmit={envoi} className="ajout-biblio">
        <label>{lu ? 'Choisir un autre PDF' : 'Fichier PDF'}<input type="file" accept="application/pdf,.pdf" disabled={etat !== 'repos'} onChange={(e) => { void choisir(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {etat === 'lecture' && <p role="status">Vérification du PDF…</p>}
        {refus && <p role="alert" className="alerte">{refus}</p>}
        {!lu && <p className="discret">{PROTEGEE ? 'Le PDF est gardé sans aucune modification. Il rejoint vos autres appareils, chiffré avant de partir.' : "Le PDF reste sur cet appareil, sans aucune modification, et n'est envoyé nulle part."} Ajoutez seulement des ouvrages que vous avez le droit de conserver.</p>}
        {lu && <>
          <div className="apercu-biblio"><Couverture image={lu.apercu.couverture} />
            <div><strong>{lu.nomFichier}</strong><p>{pluriel(lu.apercu.formats.length, 'page', 'pages')}, {taille(lu.octets.byteLength)}</p>
              <p className="discret">{lu.apercu.couverture ? "L'image est la première page du PDF." : 'La première page est vide\u00a0: le livre aura une présentation neutre.'}{!lu.apercu.texte && ' Les pages sont des images\u00a0: la lecture est complète, mais la recherche de mots ne sera pas possible.'}</p>
              {lu.ancien && <p className="discret">Ce livre est dans la corbeille. L'ajouter le remet en place, avec sa dernière page consultée.</p>}</div></div>
          {ESSENTIELS.map((c) => <Saisie key={`${lu.id}${c.cle}`} c={c} valeur={lu.ancien?.[c.cle]} />)}
          <details className="plus-biblio" open={!!lu.ancien}><summary>Autres informations, facultatives</summary><div>{FACULTATIFS.map((c) => <Saisie key={`${lu.id}${c.cle}`} c={c} valeur={lu.ancien?.[c.cle]} />)}</div></details>
          {erreur}
          <div className="actions"><button className="bouton principal" disabled={etat !== 'repos'}>{etat === 'ajout' ? 'Enregistrement…' : 'Ajouter à ma bibliothèque'}</button><button type="button" className="bouton" onClick={fermer}>Annuler</button></div>
        </>}
      </form>
    </Boite>
  );
}
