import { useState, type FormEvent } from 'react';
import { carnet, dernierDon, ID_REGLAGE_DON, MOIS_RAPPEL_DON, prochainRappel, rappelDon, type DonNote } from '../../../partage/dons.ts';
import { dateDe, jourDe } from '../../../partage/salat.ts';
import { MOIS_SANS_DON, type CalculZakat, type Mouvement, type ReglageDon } from '../../../partage/types-fiches.ts';
import { NISAB, SOURCE_ZAKAT, zakat } from '../../../partage/zakat.ts';
import type { Fiche } from '../../base-locale.ts';
import { ErreurSaisie, euros, nombre, visibles } from '../../composants.tsx';
import { changer, saisir, useFiches } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { jourLong, Titre, useEditeur, Vide, type Champ } from '../../formulaire.tsx';

export const GENRES_DON = [['sadaqa', 'Sadaqa'], ['zakat', 'Zakat'], ['autre', 'Autre don']] as const;
export const nomDon = (d: Mouvement['don']) => GENRES_DON.find(([k]) => k === d)?.[1];
const jourEntier = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const presentes = (f: Fiche[] | undefined) => (f ?? []).filter((x) => !x.supprimee);

export function Dons() {
  return <><Carnet /><Zakat /></>;
}

function Carnet() {
  const fiches = useFiches('don'), mouvements = useFiches('mouvement'), reglages = useFiches('reglageDon');
  const { rendu, ouvrir } = useEditeur(), [combien, setCombien] = useState(10);
  if (!fiches || !mouvements || !reglages) return null;
  const aujourdhui = jourDe(new Date()), dons = carnet({ don: presentes(fiches), mouvement: presentes(mouvements) }), dernier = dernierDon(dons, aujourdhui);
  const reglage = visibles<ReglageDon>(reglages).find((x) => x.id === ID_REGLAGE_DON)?.champs;
  const montant: Champ = { cle: 'montantCentimes', nom: 'Montant en euros', genre: 'nombre', echelle: 100, min: 0.01, max: 100_000_000 };
  const champs: Champ[] = [{ cle: 'jour', nom: 'Date', genre: 'date', defaut: aujourdhui }, montant, { cle: 'beneficiaire', nom: 'Bénéficiaire', genre: 'texte' }, { cle: 'commentaire', nom: 'Commentaire', genre: 'long' }];
  // Un don de la première version garde sa forme : c'est une dépense, qui demande un montant et une date.
  const anciens: Champ[] = [{ ...montant, requis: true }, { cle: 'don', nom: 'Type', genre: 'choix', choix: GENRES_DON, requis: true }, { cle: 'jour', nom: 'Date', genre: 'date', requis: true }, { cle: 'libelle', nom: 'À qui ou pour quoi', genre: 'texte' }];
  const modifier = (d: DonNote) => ouvrir(d.type === 'don'
    ? { type: 'don', titre: 'Don', champs, fiche: fiches.find((f) => f.id === d.id) }
    : { type: 'mouvement', titre: 'Don', champs: anciens, fiche: mouvements.find((f) => f.id === d.id), avant: <p className="discret">Ce don est aussi une dépense dans vos finances. Le modifier ou le supprimer ici le change là-bas aussi.</p> });
  return (
    <section className="section" aria-label="Dons">
      <Titre nom="Carnet de dons" action="Ajouter un don">{() => ouvrir({ type: 'don', titre: 'Nouveau don', champs, avant: <p className="discret">Tout est facultatif. Laissez vide ce que vous ne souhaitez pas noter.</p> })}</Titre>
      <div className="colonnes moities">
        <div className="section">
          <div className="carte dernier-don"><p className="discret">Dernier don</p><p className={dernier ? 'chiffre' : 'rien'}>{dernier ? jourEntier(dernier) : dons.length ? 'Date non renseignée' : 'Rien de noté'}</p></div>
          <Rappel reglage={reglage} dernier={dernier} aujourdhui={aujourdhui} />
        </div>
        <section className="section" aria-label="Historique des dons">
          {!dons.length ? <Vide>Aucun don noté.</Vide> : <ul className="carte dons">{dons.slice(0, combien).map((d) => (
            <li key={d.id}><button type="button" className="fiche" onClick={() => modifier(d)}><span className="tuile"><Icone nom="don" /></span>
              <span><strong>{d.beneficiaire || nomDon(d.genre) || 'Don'}</strong><span className="discret">{[d.jour ? jourLong(d.jour) : 'Date non renseignée', d.beneficiaire && nomDon(d.genre), d.montantCentimes === null && 'montant non renseigné'].filter(Boolean).join(', ')}</span>{d.commentaire && <span className="discret commentaire">{d.commentaire}</span>}</span>
              {d.montantCentimes !== null && <span className="montant">{euros(d.montantCentimes)}</span>}</button></li>
          ))}</ul>}
          {dons.length > combien && <div className="actions"><button type="button" className="bouton" onClick={() => setCombien(combien + 40)}>Voir plus</button></div>}
        </section>
      </div>
      {rendu}
    </section>
  );
}

function Rappel({ reglage, dernier, aujourdhui }: { reglage: ReglageDon | undefined; dernier: string | null; aujourdhui: string }) {
  const regler = (r: Partial<ReglageDon>) => void changer('reglageDon', ID_REGLAGE_DON, () => r);
  const mois = reglage?.mois ?? MOIS_RAPPEL_DON, prochain = prochainRappel(reglage, dernier);
  return (
    <section className="carte rappel-don" aria-label="Rappel">
      {rappelDon(reglage, dernier, aujourdhui) && <>
        <p className="info-don" role="status"><Icone nom="don" /><span>Votre dernier don noté date du {jourEntier(dernier!)}. Un autre, seulement si vous le souhaitez.</span></p>
        <div className="actions"><button type="button" className="bouton" onClick={() => regler({ repousseLe: aujourdhui })}>Masquer ce rappel</button></div>
      </>}
      <label>Me le rappeler<select value={mois} onChange={(e) => regler({ mois: Number(e.target.value) as ReglageDon['mois'] })}>{MOIS_SANS_DON.map((m) => <option key={m} value={m}>{m ? `Après ${m} mois sans don` : 'Jamais'}</option>)}</select></label>
      <p className="discret">{!mois ? 'Aucun rappel.' : !prochain ? 'Le rappel commencera après un premier don daté.' : prochain > aujourdhui ? `Prochain rappel à partir du ${jourEntier(prochain)}, si aucun don n'est noté d'ici là.` : `Si vous le masquez, il pourra revenir dans ${mois} mois.`} {mois > 0 && "Il s'affiche seulement dans Siloto, ici et sous la cloche de l'accueil. Le téléphone n'envoie rien."}</p>
    </section>
  );
}

const resultat = (c: CalculZakat) => zakat(c.biensCentimes, c.metal, c.prixGramme * 100);
const dire = (due: number | null) => (due === null ? 'Sous le seuil' : euros(due));

function Zakat() {
  const calculs = visibles<CalculZakat>(useFiches('calculZakat')).sort((a, b) => b.champs.creeLe.localeCompare(a.champs.creeLe));
  const [r, setR] = useState<ReturnType<typeof zakat> | null>(null), [erreur, setErreur] = useState(''), [combien, setCombien] = useState(5);
  const { rendu, supprimer } = useEditeur();
  async function calculer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setR(null); setErreur('');
    try {
      const prix = nombre(d, 'prix'), biens = nombre(d, 'biens');
      if (!prix || biens === null) throw new ErreurSaisie('Indiquez le prix du gramme et le total de vos biens.');
      const champs = { jour: jourDe(new Date()), metal: d.get('metal') as CalculZakat['metal'], prixGramme: prix, biensCentimes: Math.round(biens * 100) };
      // Le même calcul, refait le même jour, n'est gardé qu'une fois.
      if (!calculs.some(({ champs: c }) => c.jour === champs.jour && c.metal === champs.metal && c.prixGramme === prix && c.biensCentimes === champs.biensCentimes)) await saisir('calculZakat', crypto.randomUUID(), 'modifier', { ...champs, creeLe: new Date().toISOString() });
      setR(resultat({ ...champs, creeLe: '' }));
    } catch (x) { setErreur(x instanceof ErreurSaisie ? x.message : 'Vérifiez les nombres.'); }
  }
  return (
    <section className="section separe" aria-label="Calcul de la zakat"><h2>Calculateur de zakat</h2>
      <div className="colonnes moities">
        <form className="carte" onSubmit={(e) => void calculer(e)} onChange={() => { setR(null); setErreur(''); }}>
          <p>Le seuil est la valeur de {NISAB.or} g d'or ou de {NISAB.argent} g d'argent. La part est de 2,5 % des biens possédés depuis une année lunaire.</p>
          <label>Seuil choisi<select name="metal"><option value="or">{NISAB.or} g d'or</option><option value="argent">{NISAB.argent} g d'argent</option></select></label>
          <label>Prix actuel du gramme, en euros<input name="prix" inputMode="decimal" required autoComplete="off" /></label>
          <p className="discret">Siloto ne va rien chercher en ligne : reprenez le prix du jour auprès d'une source fiable.</p>
          <label>Total des biens concernés, en euros<input name="biens" inputMode="decimal" required autoComplete="off" /></label>
          <p className="discret">Seulement ceux possédés depuis une année lunaire. Les avis diffèrent sur les dettes à déduire et sur certains biens.</p>
          {erreur && <p role="alert" className="alerte">{erreur}</p>}
          <button className="bouton principal">Calculer</button>
          {r && <div role="status" className="section resultat"><p className="chiffre">{dire(r.due)}</p><p>Seuil calculé : {euros(r.seuil)}.{r.due === null ? ' D’après ces chiffres, rien n’est dû.' : ''}</p></div>}
          <p className="discret">Chaque calcul est gardé avec sa date, sur vos appareils seulement. Il ne s'ajoute ni à vos dons ni à vos finances. Cette estimation ne remplace pas l'avis d'une personne compétente. Source : <a href={SOURCE_ZAKAT} target="_blank" rel="noopener noreferrer">Islamweb, fatwa 467092</a>.</p>
        </form>
        <section className="section" aria-label="Derniers calculs"><h3>Derniers calculs</h3>
          {!calculs.length ? <p className="discret">Aucun calcul gardé.</p> : <ul className="carte calculs-zakat">{calculs.slice(0, combien).map(({ id, champs: c }) => { const { seuil, due } = resultat(c); return (
            <li key={id} className="ligne"><span><strong>{jourEntier(c.jour)} : {dire(due)}</strong><span className="discret">Biens : {euros(c.biensCentimes)}. Seuil : {euros(seuil)}, soit {NISAB[c.metal]} g {c.metal === 'or' ? "d'or" : "d'argent"} à {c.prixGramme.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 })} le gramme.</span></span>
              <button type="button" className="rond nu" aria-label={`Supprimer le calcul du ${jourEntier(c.jour)}, ${dire(due)}`} onClick={() => supprimer('calculZakat', id)}><Icone nom="corbeille" /></button></li>
          ); })}</ul>}
          {calculs.length > combien && <div className="actions"><button type="button" className="bouton" onClick={() => setCombien(combien + 20)}>Voir plus</button></div>}
        </section>
      </div>
      {rendu}
    </section>
  );
}
