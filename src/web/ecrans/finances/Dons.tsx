import { useState, type FormEvent } from 'react';
import { jourDe } from '../../../partage/salat.ts';
import type { Mouvement } from '../../../partage/types-fiches.ts';
import { NISAB, SOURCE_ZAKAT, zakat } from '../../../partage/zakat.ts';
import { ErreurSaisie, euros, nombre, visibles } from '../../composants.tsx';
import { useFiches } from '../../etat.ts';
import { Entete } from '../../decor.tsx';
import { Icone } from '../../icones.tsx';
import { jourLong, Titre, useEditeur, Vide, type Champ } from '../../formulaire.tsx';

export const GENRES_DON = [['sadaqa', 'Sadaqa'], ['zakat', 'Zakat'], ['autre', 'Autre don']] as const;
export const nomDon = (d: Mouvement['don']) => GENRES_DON.find(([k]) => k === d)?.[1];

/** Page à part, sans lien avec les calculs de l'écran Finances : la refonte pourra la placer où elle voudra. */
export function DonsEtZakat() {
  return (
    <main className="page page-dons">
      <Entete teinte="finances" icone="don" titre="Dons et zakat" mot="Vos dons et une estimation de la zakat" actions={<a className="bouton" href="#/finances"><Icone nom="avant" />Finances</a>} />
      <Dons />
    </main>
  );
}

function Dons() {
  const dons = visibles<Mouvement>(useFiches('mouvement')).filter((m) => m.champs.don).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe));
  const { rendu, ouvrir } = useEditeur();
  const aujourdhui = jourDe(new Date()), annee = aujourdhui.slice(0, 4), siens = dons.filter((d) => d.champs.jour.startsWith(annee));
  const champs: Champ[] = [{ cle: 'montantCentimes', nom: 'Montant en euros', genre: 'nombre', echelle: 100, requis: true, min: 0.01, max: 100_000_000 }, { cle: 'don', nom: 'Type', genre: 'choix', choix: GENRES_DON, requis: true }, { cle: 'jour', nom: 'Date', genre: 'date', requis: true, defaut: aujourdhui }, { cle: 'libelle', nom: 'À qui ou pour quoi', genre: 'texte' }];
  return (
    <>
      <section className="section" aria-label="Dons">
        <Titre nom="Vos dons" action="Ajouter un don">{() => ouvrir({ type: 'mouvement', titre: 'Nouveau don', champs, fixe: { sens: 'depense' } })}</Titre>
        <p className="discret">Un don compte aussi comme une dépense dans vos finances.</p>
        {!dons.length ? <Vide>Aucun don noté.</Vide> : <>
          <dl className="chiffres">{GENRES_DON.map(([k, n]) => { const l = siens.filter((d) => d.champs.don === k); return <div className="carte" key={k}><dt>{n}</dt><dd className={l.length ? 'chiffre' : 'rien'}>{l.length ? euros(l.reduce((t, d) => t + d.champs.montantCentimes, 0)) : 'Rien de noté'}</dd><dd className="discret">En {annee}</dd></div>; })}</dl>
          <ul className="carte">{dons.slice(0, 40).map((d) => <li key={d.id}><button type="button" className="fiche" onClick={() => ouvrir({ type: 'mouvement', titre: 'Don', champs, fiche: d })}><span className="tuile"><Icone nom="don" /></span><span><strong>{d.champs.libelle || nomDon(d.champs.don)}</strong><span className="discret">{jourLong(d.champs.jour)}, {nomDon(d.champs.don)}</span></span><span className="montant">{euros(d.champs.montantCentimes)}</span></button></li>)}</ul></>}
      </section>
      <CalculZakat />
      {rendu}
    </>
  );
}

function CalculZakat() {
  const [r, setR] = useState<ReturnType<typeof zakat> | null>(null), [erreur, setErreur] = useState('');
  function calculer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setR(null); setErreur('');
    try {
      const prix = nombre(d, 'prix'), biens = nombre(d, 'biens');
      if (!prix || biens === null) throw new ErreurSaisie('Indiquez le prix du gramme et le total de vos biens.');
      setR(zakat(Math.round(biens * 100), d.get('metal') as 'or' | 'argent', prix * 100));
    } catch (x) { setErreur(x instanceof ErreurSaisie ? x.message : 'Vérifiez les nombres.'); }
  }
  return (
    <section className="section" aria-label="Calcul de la zakat"><h2>Estimer la zakat</h2>
      <form className="carte" onSubmit={calculer} onChange={() => setR(null)}>
        <p>Le seuil est la valeur de {NISAB.or} g d'or ou de {NISAB.argent} g d'argent. La part est de 2,5 % des biens possédés depuis une année lunaire.</p>
        <label>Seuil choisi<select name="metal"><option value="or">{NISAB.or} g d'or</option><option value="argent">{NISAB.argent} g d'argent</option></select></label>
        <label>Prix actuel du gramme, en euros<input name="prix" inputMode="decimal" required autoComplete="off" /></label>
        <p className="discret">Siloto ne va rien chercher en ligne : reprenez le prix du jour auprès d'une source fiable.</p>
        <label>Total des biens concernés, en euros<input name="biens" inputMode="decimal" required autoComplete="off" /></label>
        <p className="discret">Seulement ceux possédés depuis une année lunaire. Les avis diffèrent sur les dettes à déduire et sur certains biens.</p>
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        <button className="bouton principal">Calculer</button>
        {r && <div role="status" className="section resultat"><p className="chiffre">{r.due === null ? 'Sous le seuil' : euros(r.due)}</p><p>Seuil calculé : {euros(r.seuil)}.{r.due === null ? ' D’après ces chiffres, rien n’est dû.' : ''}</p></div>}
        <p className="discret">Rien n'est enregistré. Cette estimation ne remplace pas l'avis d'une personne compétente. Source : <a href={SOURCE_ZAKAT} target="_blank" rel="noopener noreferrer">Islamweb, fatwa 467092</a>.</p>
      </form>
    </section>
  );
}
