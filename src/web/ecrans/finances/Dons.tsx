import { useState, type FormEvent } from 'react';
import { carnet, dernierDon, ID_REGLAGE_DON, prochainRappel, rappelDon, type DonNote } from '../../../partage/dons.ts';
import { jourDe } from '../../../partage/salat.ts';
import { MOIS_SANS_DON, type CalculZakat, type Mouvement, type ReglageDon } from '../../../partage/types-fiches.ts';
import { NISAB, SOURCE_ZAKAT, zakat } from '../../../partage/zakat.ts';
import type { Fiche } from '../../base-locale.ts';
import { Annulable, Boite, ErreurSaisie, euros, nombre, texte, useEnvoi, visibles, type F } from '../../composants.tsx';
import { changer, saisir, useFiches } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { jourLong } from '../../formulaire.tsx';
import { Bas, centimes, corriger, jourEntier, maintenant, Montant, Pastille } from './commun.tsx';

const GENRES_DON = [['sadaqa', 'Sadaqa'], ['zakat', 'Zakat'], ['autre', 'Autre don']] as const;
const nomDon = (d: Mouvement['don']) => GENRES_DON.find(([k]) => k === d)?.[1];
const presentes = (f: Fiche[] | undefined) => (f ?? []).filter((x) => !x.supprimee);

export const DonsEtZakat = () => <div className="colonnes moities"><Carnet /><CalculZakatBloc /></div>;

function Carnet() {
  const fiches = useFiches('don'), mouvements = useFiches('mouvement'), reglages = useFiches('reglageDon');
  const [ouvert, setOuvert] = useState<DonNote | 'nouveau' | null>(null), [combien, setCombien] = useState(10), [efface, setEfface] = useState<DonNote | null>(null);
  if (!fiches || !mouvements || !reglages) return null;
  const aujourdhui = jourDe(new Date()), dons = carnet({ don: presentes(fiches), mouvement: presentes(mouvements) }), dernier = dernierDon(dons, aujourdhui), reglage = visibles<ReglageDon>(reglages).find((x) => x.id === ID_REGLAGE_DON)?.champs;
  return (
    <section className="section" aria-label="Dons">
      <div className="titre-f"><h2>Carnet de dons</h2></div>
      <div className="carte"><p className="discret">Dernier don</p><p className={dernier ? 'chiffre' : 'rien'}>{dernier ? jourEntier(dernier) : dons.length ? 'Date non renseignée' : 'Rien de noté'}</p>
        <button type="button" className="bouton principal" onClick={() => setOuvert('nouveau')}><Icone nom="plus" />Ajouter un don</button></div>
      {dons.length > 0 && <ul className="carte liste-f" aria-label="Historique des dons">{dons.slice(0, combien).map((d) => (
        <li key={d.id}><button type="button" className="ligne-f" onClick={() => setOuvert(d)}><Pastille icone="don" ton="or" /><span className="corps-f"><strong>{d.beneficiaire || nomDon(d.genre) || 'Don'}</strong><small>{[d.jour ? jourLong(d.jour) : 'Date non renseignée', d.beneficiaire && nomDon(d.genre), d.depenseId && 'compté dans les dépenses'].filter(Boolean).join(', ')}</small>{d.commentaire && <small>{d.commentaire}</small>}</span><span className={`somme${d.montantCentimes === null ? ' inconnue' : ''}`}>{d.montantCentimes === null ? 'Montant non renseigné' : euros(d.montantCentimes)}</span></button></li>
      ))}</ul>}
      {dons.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 40)}>Voir plus</button>}
      <Rappel reglage={reglage} dernier={dernier} aujourdhui={aujourdhui} />
      {ouvert && <BoiteDon d={ouvert === 'nouveau' ? null : ouvert} source={ouvert === 'nouveau' ? undefined : visibles<Mouvement>(mouvements).find((m) => m.id === ouvert.depenseId)} mouvements={visibles<Mouvement>(mouvements)} pris={new Set(dons.map((d) => d.depenseId))} aujourdhui={aujourdhui} fermer={() => setOuvert(null)} supprimer={(d) => { void saisir(d.type, d.id, 'supprimer'); setOuvert(null); setEfface(d); }} />}
      {efface && <Annulable key={efface.id} texte="Don supprimé" annuler={() => void saisir(efface.type, efface.id, 'restaurer')} fin={() => setEfface(null)} />}
    </section>
  );
}

/** Un don se note dans le carnet et peut aussi être une dépense. Il n'est alors compté qu'une fois : la dépense existante est reliée, ou une seule est créée. */
function BoiteDon({ d, source, mouvements, pris, aujourdhui, fermer, supprimer }: { d: DonNote | null; source: F<Mouvement> | undefined; mouvements: F<Mouvement>[]; pris: Set<string | null>; aujourdhui: string; fermer: () => void; supprimer: (d: DonNote) => void }) {
  const depense = !!source, ancien = d?.type === 'mouvement', [compte, setCompte] = useState('');
  // Une dépense du même montant à une date proche est peut-être déjà ce don, par exemple après un import.
  const proches = d && !depense && d.montantCentimes && d.jour ? mouvements.filter((m) => m.champs.sens === 'depense' && !pris.has(m.id) && m.champs.montantCentimes === d.montantCentimes && Math.abs(Date.parse(m.champs.jour) - Date.parse(d.jour!)) <= 10 * 86_400_000) : [];
  const { envoi, erreur } = useEnvoi(async (f) => {
    const montantCentimes = centimes(f, 'montant') || null, jour = texte(f, 'jour'), genre = (texte(f, 'genre') ?? null) as Mouvement['don'], beneficiaire = texte(f, 'beneficiaire'), commentaire = texte(f, 'commentaire'), compter = depense || compte !== '' || (!d && f.get('depense') !== null);
    if (jour && jour > aujourdhui) throw new ErreurSaisie('Cette date est à venir.');
    if (compter && (!montantCentimes || !jour)) throw new ErreurSaisie('Pour compter ce don dans vos dépenses, indiquez son montant et sa date.');
    if (source) await corriger(source, ancien ? { montantCentimes: montantCentimes!, jour: jour!, don: genre ?? 'autre', libelle: beneficiaire, commentaire } : { montantCentimes: montantCentimes!, jour: jour! });
    if (ancien) return;
    const nouvelle = { sens: 'depense', montantCentimes, jour, don: genre ?? 'autre', libelle: beneficiaire, commentaire, creeLe: maintenant() };
    if (!d && compter) return saisir('mouvement', crypto.randomUUID(), 'modifier', nouvelle);
    const lien = compte === 'creer' ? crypto.randomUUID() : compte;
    // Le lien d'abord : si l'écriture s'arrête là, le don reste simplement dans le carnet.
    await saisir('don', d?.id ?? crypto.randomUUID(), 'modifier', { jour, montantCentimes, genre, beneficiaire, commentaire, ...(lien ? { mouvementId: lien } : {}), ...(d ? {} : { creeLe: maintenant() }) });
    // Le type du don reste dans le carnet : la dépense n'est pas elle-même un second don.
    if (compte === 'creer') await saisir('mouvement', lien, 'modifier', { ...nouvelle, don: null, categorie: 'Dons' });
  }, fermer);
  return (
    <Boite titre={d ? 'Don' : 'Nouveau don'} fermer={fermer}>
      <form onSubmit={envoi}>
        <p className="discret">{ancien ? 'Ce don est aussi une dépense dans vos finances. Le modifier ou le supprimer ici le change là-bas aussi.' : depense ? 'Ce don est relié à une dépense de vos finances. Changer son montant ou sa date la change aussi. Le supprimer du carnet laisse la dépense en place.' : 'Laissez vide ce que vous ne souhaitez pas noter.'}</p>
        <Montant titre="Montant en euros" valeur={d?.montantCentimes} />
        <label>Type de don<select name="genre" defaultValue={d ? d.genre ?? '' : 'sadaqa'}>{!ancien && <option value="">Non renseigné</option>}{GENRES_DON.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label>Date<input name="jour" type="date" max={aujourdhui} defaultValue={d ? d.jour ?? '' : aujourdhui} /></label>
        <label>Bénéficiaire<input name="beneficiaire" maxLength={200} placeholder="Facultatif" defaultValue={d?.beneficiaire ?? ''} /></label>
        <label>Commentaire<textarea name="commentaire" rows={2} maxLength={2000} placeholder="Facultatif" defaultValue={d?.commentaire ?? ''} /></label>
        {!d && <><label className="case"><input type="checkbox" name="depense" />Compter aussi dans mes dépenses</label><p className="discret">Ne cochez pas si ce paiement arrive avec votre relevé bancaire : il serait compté deux fois.</p></>}
        {d && !depense && <><label>Dans mes dépenses<select value={compte} onChange={(e) => setCompte(e.target.value)}><option value="">Non, seulement dans le carnet</option>{proches.map((m) => <option key={m.id} value={m.id}>Déjà notée : {m.champs.libelle ?? 'dépense'}, {jourEntier(m.champs.jour)}</option>)}<option value="creer">Oui, ajouter une dépense</option></select></label>{proches.length > 0 && <p className="discret">Une dépense du même montant existe à une date proche. Si c’est ce don, choisissez-la : il ne sera pas compté deux fois.</p>}</>}
        {erreur}
        <Bas supprimer={d ? () => supprimer(d) : undefined} />
      </form>
    </Boite>
  );
}

function Rappel({ reglage, dernier, aujourdhui }: { reglage: ReglageDon | undefined; dernier: string | null; aujourdhui: string }) {
  const regler = (r: Partial<ReglageDon>) => void changer('reglageDon', ID_REGLAGE_DON, () => r), mois = reglage?.mois ?? 0, prochain = prochainRappel(reglage, dernier);
  return (
    <section className="carte" aria-label="Rappel">
      {rappelDon(reglage, dernier, aujourdhui) && <><p className="avis-f" role="status"><Icone nom="don" />Votre dernier don noté date du {jourEntier(dernier!)}. Un autre, seulement si vous le souhaitez.</p><button type="button" className="bouton" onClick={() => regler({ repousseLe: aujourdhui })}>Masquer ce rappel</button></>}
      <label>Me le rappeler<select value={mois} onChange={(e) => regler({ mois: Number(e.target.value) as ReglageDon['mois'] })}>{MOIS_SANS_DON.map((m) => <option key={m} value={m}>{m ? `Après ${m} mois sans don` : 'Jamais'}</option>)}</select></label>
      <p className="discret">{!mois ? 'Aucun rappel.' : `${!prochain ? 'Le rappel commencera après un premier don daté.' : prochain > aujourdhui ? `Prochain rappel à partir du ${jourEntier(prochain)}, si aucun don n'est noté d'ici là.` : `Si vous le masquez, il pourra revenir dans ${mois} mois.`} Il s'affiche seulement dans Siloto, ici et sous la cloche.`}</p>
    </section>
  );
}

const resultat = (c: Pick<CalculZakat, 'biensCentimes' | 'metal' | 'prixGramme'>) => zakat(c.biensCentimes, c.metal, c.prixGramme * 100), dire = (due: number | null) => (due === null ? 'Sous le seuil' : euros(due)), metal = (m: CalculZakat['metal']) => `${NISAB[m]} g ${m === 'or' ? "d'or" : "d'argent"}`;
const prixLu = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 });
function DetailCalcul({ c }: { c: CalculZakat }) {
  const { seuil } = resultat(c);
  return <dl className="fiche-f"><div><dt>Date du calcul</dt><dd>{jourEntier(c.jour)}</dd></div><div><dt>Seuil choisi</dt><dd>{metal(c.metal)}</dd></div><div><dt>Prix de référence</dt><dd>{prixLu(c.prixGramme)} le gramme, saisi par vous</dd></div><div><dt>Seuil calculé</dt><dd>{euros(seuil)}</dd></div><div><dt>Biens pris en compte</dt><dd>{euros(c.biensCentimes)}</dd></div><div><dt>Hypothèses</dt><dd>2,5 % des biens possédés depuis une année lunaire, sans déduire de dettes</dd></div></dl>;
}

function CalculZakatBloc() {
  const calculs = visibles<CalculZakat>(useFiches('calculZakat')).sort((a, b) => b.champs.creeLe.localeCompare(a.champs.creeLe));
  const [r, setR] = useState<CalculZakat | null>(null), [erreur, setErreur] = useState(''), [combien, setCombien] = useState(5), [efface, setEfface] = useState<string | null>(null);
  async function calculer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setR(null); setErreur('');
    try {
      const prix = nombre(d, 'prix'), biens = nombre(d, 'biens');
      if (!prix || biens === null) throw new ErreurSaisie('Indiquez le prix du gramme et le total de vos biens.');
      const c: CalculZakat = { jour: jourDe(new Date()), metal: d.get('metal') as CalculZakat['metal'], prixGramme: prix, biensCentimes: Math.round(biens * 100), creeLe: maintenant() };
      // Le même calcul, refait le même jour, n'est gardé qu'une fois.
      if (!calculs.some(({ champs: x }) => x.jour === c.jour && x.metal === c.metal && x.prixGramme === prix && x.biensCentimes === c.biensCentimes)) await saisir('calculZakat', crypto.randomUUID(), 'modifier', { ...c });
      setR(c);
    } catch (x) { setErreur(x instanceof ErreurSaisie ? x.message : 'Vérifiez les nombres.'); }
  }
  return (
    <section className="section" aria-label="Calcul de la zakat"><div className="titre-f"><h2>Estimer la zakat</h2></div>
      <form className="carte" onSubmit={(e) => void calculer(e)} onChange={() => { setR(null); setErreur(''); }}>
        <label>Seuil choisi<select name="metal"><option value="or">{metal('or')}</option><option value="argent">{metal('argent')}</option></select></label>
        <label>Prix actuel du gramme, en euros<input name="prix" inputMode="decimal" required autoComplete="off" /></label>
        <p className="discret">Siloto ne va rien chercher en ligne : reprenez le prix du jour auprès d'une source fiable.</p>
        <label>Total des biens concernés, en euros<input name="biens" inputMode="decimal" required autoComplete="off" /></label>
        <p className="discret">Seulement ceux possédés depuis une année lunaire. Les avis diffèrent sur les dettes à déduire et sur certains biens.</p>
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        <button className="bouton principal">Calculer</button>
        {r && <div role="status" className="section serre"><p className="chiffre">{dire(resultat(r).due)}</p>{resultat(r).due === null && <p>D’après ces chiffres, rien n’est dû.</p>}<DetailCalcul c={r} /></div>}
        <p className="discret">C’est une estimation, pas une décision religieuse : pour votre situation, demandez à une personne compétente. Le calcul est gardé sur vos appareils et ne s’ajoute à rien. Source : <a href={SOURCE_ZAKAT} target="_blank" rel="noopener noreferrer">Islamweb, fatwa 467092</a>.</p>
      </form>
      {calculs.length > 0 && <section className="section serre" aria-label="Derniers calculs"><h3>Derniers calculs</h3>{calculs.slice(0, combien).map(({ id, champs: c }) => <details className="carte" key={id}><summary><span>{jourEntier(c.jour)} : <strong>{dire(resultat(c).due)}</strong></span></summary><DetailCalcul c={c} /><button type="button" className="bouton discret-b" onClick={() => { void saisir('calculZakat', id, 'supprimer'); setEfface(id); }}><Icone nom="corbeille" />Supprimer ce calcul</button></details>)}{calculs.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 20)}>Voir plus</button>}</section>}
      {efface && <Annulable key={efface} texte="Calcul supprimé" annuler={() => void saisir('calculZakat', efface, 'restaurer')} fin={() => setEfface(null)} />}
    </section>
  );
}
