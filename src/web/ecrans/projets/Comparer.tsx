import { resteAFinancer } from '../../../partage/projets.ts';
import type { OptionProjet, Projet } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, euros, nombre, texte, useEnvoi, type F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import type { Tout } from './commun.tsx';

const GENRES = [['achat', 'Véhicules envisagés', 'Ajouter un véhicule envisagé'], ['vente', 'Véhicules à vendre', 'Ajouter un véhicule à vendre'], ['scenario', 'Scénarios', 'Ajouter un scénario']] as const;
const prix = (o: OptionProjet) => (o.prixCentimes == null ? 'Prix non renseigné' : euros(o.prixCentimes));

/** Des notes et des estimations pour réfléchir. Siloto ne classe rien et ne conseille rien. */
export function Comparer({ p, tout }: { p: F<Projet>; tout: Tout }) {
  const l = tout.options.filter((o) => o.champs.parentId === p.id).sort((a, b) => a.champs.creeLe.localeCompare(b.champs.creeLe)), criteres = p.champs.criteres ?? [];
  const nom = (id: string | null | undefined) => l.find((o) => o.id === id)?.champs.nom;
  return (
    <section className="panneau" aria-label="Véhicules et scénarios">
      <div className="titre-s"><Icone nom="balance" taille={28} /><h2>Véhicules et scénarios</h2></div>
      <p className="discret">Des estimations pour comparer. Elles ne comptent pas dans Finances.</p>
      {GENRES.map(([genre, titre, ajouter]) => { const siens = l.filter((o) => o.champs.genre === genre); return (
        <div className="groupe-pr" key={genre} role="group" aria-label={titre}><h3>{titre}</h3>
          {siens.length > 0 && <ul className="options-c">{siens.map((o) => { const c = o.champs, reste = genre === 'scenario' ? resteAFinancer(c, l) : null, ventes = (c.venteIds ?? []).flatMap((v) => nom(v) ?? []); return (
            <li key={o.id}><button type="button" onClick={() => tout.ouvrir({ quoi: 'option', p, genre, fiche: o })} aria-label={`Modifier ${c.nom}`}><strong>{c.nom}</strong>
              {genre === 'scenario' ? <><span>{[nom(c.achatId) && `Acheter : ${nom(c.achatId)}`, ventes.length > 0 && `Vendre : ${ventes.join(', ')}`].filter(Boolean).join(' · ') || 'Aucun véhicule choisi'}</span><b>{reste === null ? 'Reste à financer : prix manquant' : reste < 0 ? `Il resterait ${euros(-reste)}` : `Reste à financer : ${euros(reste)}`}</b></> : <b>{prix(c)}</b>}
              {criteres.filter((k) => c.criteres?.[k]).map((k) => <span key={k}><small>{k}</small> {c.criteres![k]}</span>)}{c.note && <span className="note-fa">{c.note}</span>}</button>{c.lien && <a href={c.lien} target="_blank" rel="noopener noreferrer">Ouvrir le lien</a>}</li>
          ); })}</ul>}
          <button type="button" className="bouton" onClick={() => tout.ouvrir({ quoi: 'option', p, genre })}><Icone nom="plus" />{ajouter}</button></div>
      ); })}
      <div className="groupe-pr" role="group" aria-label="Critères"><h3>Critères de comparaison</h3>{criteres.length > 0 && <p>{criteres.join(' · ')}</p>}<button type="button" className="bouton" onClick={() => tout.ouvrir({ quoi: 'criteres', p })}><Icone nom="modifier" />{criteres.length ? 'Modifier les critères' : 'Choisir mes critères'}</button></div>
    </section>
  );
}

export function SaisieOption({ p, genre, fiche, tout, fermer, supprimer }: { p: F<Projet>; genre: OptionProjet['genre']; fiche: F<OptionProjet> | undefined; tout: Tout; fermer: () => void; supprimer: () => void }) {
  const c = fiche?.champs, criteres = genre === 'achat' ? p.champs.criteres ?? [] : [], autres = (g: OptionProjet['genre']) => tout.options.filter((o) => o.champs.parentId === p.id && o.champs.genre === g);
  const { envoi, erreur } = useEnvoi(async (d) => {
    const nom = texte(d, 'nom'), lien = texte(d, 'lien'), n = nombre(d, 'prix');
    if (!nom) throw new ErreurSaisie('Nom : ce champ est nécessaire.');
    if (lien && !(/^https?:\/\//i.test(lien) && URL.canParse(lien))) throw new ErreurSaisie('Le lien doit commencer par https:// ou http://');
    if (n === 0) throw new ErreurSaisie('Prix : laissez ce champ vide si vous ne le connaissez pas.');
    await saisir('optionProjet', fiche?.id ?? crypto.randomUUID(), 'modifier', {
      ...(fiche ? {} : { parentId: p.id, genre, creeLe: new Date().toISOString() }), nom, note: texte(d, 'note'),
      ...(genre === 'scenario' ? { achatId: texte(d, 'achatId'), venteIds: d.getAll('venteIds').map(String) } : { lien, prixCentimes: n === null ? null : Math.round(n * 100) }),
      ...(genre === 'achat' && { criteres: { ...c?.criteres, ...Object.fromEntries(criteres.map((k, i) => [k, texte(d, `critere${i}`) ?? ''])) } }),
    });
  }, fermer);
  return (
    <Boite titre={fiche ? c!.nom : GENRES.find(([g]) => g === genre)![2]} fermer={fermer}><form onSubmit={envoi}>
      <label>Nom<input name="nom" required maxLength={200} defaultValue={c?.nom ?? ''} autoComplete="off" /></label>
      {genre === 'scenario' ? <>
        <label>Acheter<select name="achatId" defaultValue={c?.achatId ?? ''}><option value="">Non choisi</option>{autres('achat').map((o) => <option key={o.id} value={o.id}>{o.champs.nom}</option>)}</select></label>
        {autres('vente').length > 0 && <fieldset><legend>Vendre</legend>{autres('vente').map((o) => <label className="case" key={o.id}><input type="checkbox" name="venteIds" value={o.id} defaultChecked={c?.venteIds?.includes(o.id)} />{o.champs.nom}</label>)}</fieldset>}
      </> : <>
        <label>{genre === 'vente' ? 'Prix de vente estimé, en euros' : 'Prix, en euros'}<input name="prix" inputMode="decimal" autoComplete="off" defaultValue={c?.prixCentimes == null ? '' : String(c.prixCentimes / 100).replace('.', ',')} /></label>
        {criteres.map((k, i) => <label key={k}>{k}<input name={`critere${i}`} maxLength={500} autoComplete="off" defaultValue={c?.criteres?.[k] ?? ''} /></label>)}
        <label>Lien<input name="lien" inputMode="url" maxLength={2000} autoComplete="off" defaultValue={c?.lien ?? ''} /></label>
      </>}
      <label>Notes<textarea name="note" rows={3} maxLength={20_000} defaultValue={c?.note ?? ''} /></label>
      {erreur}
      <div className="actions"><button className="bouton principal">Enregistrer</button>{fiche && <button type="button" className="bouton" onClick={supprimer}><Icone nom="corbeille" />Supprimer</button>}</div>
    </form></Boite>
  );
}

export function SaisieCriteres({ p, fermer }: { p: F<Projet>; fermer: () => void }) {
  const { envoi, erreur } = useEnvoi(async (d) => {
    const l = [...new Set((texte(d, 'criteres') ?? '').split('\n').map((x) => x.trim()).filter(Boolean))];
    if (l.length > 20 || l.some((x) => x.length > 100)) throw new ErreurSaisie('Vingt critères au plus, de cent caractères chacun.');
    await saisir('projet', p.id, 'modifier', { criteres: l });
  }, fermer);
  return <Boite titre="Critères de comparaison" fermer={fermer}><form onSubmit={envoi}><label>Critères, un par ligne<textarea name="criteres" rows={6} maxLength={3_000} defaultValue={(p.champs.criteres ?? []).join('\n')} /></label><p className="discret">Chaque véhicule envisagé aura une case pour chacun.</p>{erreur}<div className="actions"><button className="bouton principal">Enregistrer</button></div></form></Boite>;
}
