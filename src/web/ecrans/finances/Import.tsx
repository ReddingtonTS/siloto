import { useMemo, useState, type ChangeEvent } from 'react';
import { analyser, complet, decoder, deviner, extraire, lireCsv, manque, memeMarchand, NATURES, preparer, tropRembourses, type Colonnes, type Proposition, type Reglage } from '../../../partage/import-bancaire.ts';
import { budgetDe } from '../../../partage/categories.ts';
import { entre } from '../../../partage/finances.ts';
import type { ImportBancaire, Mouvement } from '../../../partage/types-fiches.ts';
import { euros, type F } from '../../composants.tsx';
import { saisir } from '../../etat.ts';
import { Icone } from '../../icones.tsx';
import { prets } from './Coffres.tsx';
import { categoriesConnues, ChoixAchat, jourCourt, jourEntier, maintenant, NATURE, nomOperation, signes, type Page, type Tout } from './commun.tsx';

const PRINCIPAL = 'Compte principal', TAILLE_MAX = 10_000_000;
const CHAMPS: [keyof Colonnes, string][] = [['date', 'Date de l’opération'], ['dateValeur', 'Date de valeur'], ['libelle', 'Libellé'], ['complement', 'Complément du libellé'], ['montant', 'Montant'], ['debit', 'Débit'], ['credit', 'Crédit'], ['sens', 'Sens'], ['reference', 'Référence'], ['statut', 'Statut'], ['devise', 'Devise'], ['categorie', 'Catégorie'], ['frais', 'Frais']];
interface Fichier { nom: string; lignes: string[][] }

export function Import({ tout }: Page) {
  const [fichier, setFichier] = useState<Fichier | null>(null), [reglage, setReglage] = useState<Reglage | null>(null), [erreur, setErreur] = useState(''), [autre, setAutre] = useState(false), [nomCompte, setNomCompte] = useState(''), [suite, setSuite] = useState(false), [fini, setFini] = useState<ImportBancaire | null>(null);
  const comptes = [...new Set(tout.imports.map((i) => i.champs.compte).filter((c) => c !== PRINCIPAL))], compte = autre ? nomCompte.trim() : PRINCIPAL;
  async function choisir(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ''; setErreur(''); setSuite(false); setFini(null); setFichier(null);
    if (!f) return;
    if (f.size > TAILLE_MAX) return setErreur('Ce fichier est trop volumineux pour un relevé.');
    const octets = new Uint8Array(await f.arrayBuffer());
    if (octets[0] === 0x25 && octets[1] === 0x50 && octets[2] === 0x44 && octets[3] === 0x46) return setErreur('Ce fichier est un PDF. Siloto lit pour l’instant les relevés CSV : votre banque les propose en général sous « Télécharger » ou « Exporter ».');
    if (octets[0] === 0x50 && octets[1] === 0x4b) return setErreur('Ce fichier est un classeur Excel. Enregistrez-le au format CSV, puis réessayez.');
    const lignes = lireCsv(decoder(octets));
    if (!lignes.some((l) => l.length > 1)) return setErreur('Aucune colonne n’a été trouvée dans ce fichier. Vérifiez qu’il s’agit bien d’un relevé CSV.');
    setFichier({ nom: f.name, lignes }); setReglage(deviner(lignes));
  }
  if (fini) return (
    <section className="section" aria-label="Import terminé"><div className="carte" role="status"><p className="fait"><Icone nom="valide" />Relevé enregistré</p><BilanImport i={fini} /><div className="actions"><a className="bouton principal" href="#/finances/operations/import">Voir les opérations</a><button type="button" className="bouton" onClick={() => setFini(null)}>Importer un autre relevé</button></div></div></section>
  );
  if (fichier && reglage && suite) return <Validation fichier={fichier} reglage={reglage} compte={compte} horsSolde={autre} tout={tout} retour={() => setSuite(false)} fini={(i) => { setFini(i); setFichier(null); setSuite(false); }} />;
  const extrait = fichier && reglage && complet(reglage.colonnes) ? extraire(fichier.lignes, reglage) : null;
  return (
    <section className="section" aria-label="Import bancaire">
      <div className="carte">
        <h2>Importer un relevé</h2>
        <p>Téléchargez le relevé de votre compte au format CSV sur le site de votre banque, puis choisissez-le ici. Le fichier est lu sur cet appareil et n’est envoyé nulle part.</p>
        <label>Relevé au format CSV<input type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" onChange={(e) => void choisir(e)} /></label>
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
      </div>
      {fichier && <div className="carte">
        <h2>{fichier.nom}</h2>
        {!reglage && <p className="avis-f"><Icone nom="info" />Les colonnes n’ont pas été reconnues. Indiquez-les ci-dessous.</p>}
        <Colonnage fichier={fichier} reglage={reglage ?? { debut: 0, colonnes: {} }} changer={setReglage} ouvert={!reglage || !complet(reglage.colonnes)} />
        {extrait && <>
          <p role="status">{extrait.lues.length > 1 ? `${extrait.lues.length} opérations lues` : extrait.lues.length ? 'Une opération lue' : 'Aucune opération lue'}{extrait.rejets.length > 0 && `, ${extrait.rejets.length > 1 ? `${extrait.rejets.length} lignes à regarder` : 'une ligne à regarder'}`}.</p>
          <ul className="extrait-f">{extrait.lues.slice(0, 3).map((l) => <li key={l.rang}><span>{jourCourt(l.jour)}</span><span>{l.libelle || 'Sans libellé'}</span><strong>{signes(l.montantCentimes)}</strong></li>)}</ul>
          <fieldset className="section serre"><legend>De quel compte vient ce relevé ?</legend>
            <div className="filtres"><button type="button" className="bouton" aria-pressed={!autre} onClick={() => setAutre(false)}>Mon compte principal</button><button type="button" className="bouton" aria-pressed={autre} onClick={() => setAutre(true)}>Un autre compte</button></div>
            {autre && <label>Nom de ce compte<input value={nomCompte} maxLength={60} list="comptes-f" onChange={(e) => setNomCompte(e.target.value)} /><datalist id="comptes-f">{comptes.map((c) => <option key={c} value={c} />)}</datalist></label>}
            <p className="discret">{autre ? 'Ses opérations ne changeront pas le solde affiché. Gardez le même nom à chaque import : il sert à reconnaître les doublons.' : 'Celui dont vous indiquez le solde dans Siloto.'}</p>
          </fieldset>
          <button type="button" className="bouton principal" disabled={!extrait.lues.length || !compte} onClick={() => setSuite(true)}>Vérifier les opérations</button>
        </>}
      </div>}
      {tout.imports.length > 0 && <section className="section serre" aria-label="Relevés importés"><h2>Relevés importés</h2>{[...tout.imports].sort((a, b) => b.champs.creeLe.localeCompare(a.champs.creeLe)).map((i) => <details key={i.id} className="carte"><summary><span><strong>{i.champs.nomFichier}</strong><span className="discret sous">{i.champs.compte}, {i.champs.debut && i.champs.fin ? `du ${jourCourt(i.champs.debut)} au ${jourCourt(i.champs.fin)}` : 'période inconnue'}</span></span></summary><BilanImport i={i.champs} /></details>)}</section>}
    </section>
  );
}

function BilanImport({ i }: { i: ImportBancaire }) {
  return <>
    <dl className="fiche-f trois-f"><div><dt>Lignes lues</dt><dd>{i.lues}</dd></div><div><dt>Ajoutées</dt><dd>{i.ajoutees}</dd></div><div><dt>Reliées à une saisie</dt><dd>{i.reliees}</dd></div><div><dt>Déjà présentes</dt><dd>{i.dejaLa}</dd></div><div><dt>Non retenues</dt><dd>{i.nonRetenues.length}</dd></div></dl>
    {i.nonRetenues.length > 0 && <details className="plus-f"><summary>Lignes non retenues ({i.nonRetenues.length})</summary><ul className="trace-f">{i.nonRetenues.map((r, n) => <li key={n}><strong>{r.raison}</strong><span className="discret">{r.texte}</span></li>)}</ul></details>}
  </>;
}

function Colonnage({ fichier, reglage, changer, ouvert }: { fichier: Fichier; reglage: Reglage; changer: (r: Reglage) => void; ouvert: boolean }) {
  const large = Math.max(...fichier.lignes.map((l) => l.length)), titres = reglage.debut ? fichier.lignes[reglage.debut - 1]! : [], exemple = fichier.lignes[reglage.debut] ?? [];
  return (
    <details className="plus-f" open={ouvert || undefined}><summary>Colonnes du fichier</summary><div className="section">
      <label>Première ligne d’opérations<select value={reglage.debut} onChange={(e) => changer({ ...reglage, debut: Number(e.target.value) })}>{fichier.lignes.slice(0, 40).map((l, i) => <option key={i} value={i}>{i + 1} : {l.filter(Boolean).join(', ').slice(0, 60)}</option>)}</select></label>
      <div className="colonnage">{CHAMPS.map(([k, n]) => <label key={k}>{n}<select value={reglage.colonnes[k] ?? ''} onChange={(e) => { const { [k]: _, ...c } = reglage.colonnes; changer({ ...reglage, colonnes: e.target.value === '' ? c : { ...c, [k]: Number(e.target.value) } }); }}><option value="">{k === 'date' || k === 'libelle' ? 'À choisir' : 'Absente'}</option>{Array.from({ length: large }, (_, j) => <option key={j} value={j}>{titres[j] || `Colonne ${j + 1}`}{exemple[j] ? ` (${exemple[j]!.slice(0, 24)})` : ''}</option>)}</select></label>)}</div>
      <p className="discret">Il faut au moins la date, le libellé, et soit le montant, soit le débit et le crédit.</p>
    </div></details>
  );
}

function Validation({ fichier, reglage, compte, horsSolde, tout, retour, fini }: { fichier: Fichier; reglage: Reglage; compte: string; horsSolde: boolean; tout: Tout; retour: () => void; fini: (i: ImportBancaire) => void }) {
  // Analysé une fois à l'ouverture : enregistrer les premières lignes ne doit pas changer les suivantes sous les yeux.
  const [{ depart, rejets }] = useState(() => { const { lues, rejets: r } = extraire(fichier.lignes, reglage); return { depart: analyser(lues, { mouvements: tout.mouvements, supprimes: tout.supprimes, recurrents: tout.recurrents, enveloppes: tout.enveloppes, coffres: tout.coffres, compte }), rejets: r }; });
  const [l, setL] = useState(depart), [envoi, setEnvoi] = useState<number | null>(null), [erreur, setErreur] = useState('');
  const changer = (i: number, c: Partial<Proposition>) => { setErreur(''); setL((x) => x.map((p, n) => (n === i ? { ...p, ...c } : p))); };
  const cats = useMemo(() => [...tout.enveloppes.map((e) => e.champs.nom), ...categoriesConnues(tout)], [tout]);
  const retenues = l.filter((p) => p.groupe !== 'deja' && p.choix && p.choix !== 'ignorer'), trop = tropRembourses(l, tout.mouvements), manques = l.filter((p) => manque(p) || trop.has(p)), sans = l.filter((p) => p.choix === null).length;
  async function enregistrer() {
    if (manques.length) { setErreur(`${manques.length > 1 ? `${manques.length} lignes demandent` : 'Une ligne demande'} une précision : ${manque(manques[0]!) ?? TROP}`); document.querySelector('.ligne-import.manque')?.scrollIntoView({ block: 'center' }); return; }
    const fiches = preparer(l, rejets, { importId: crypto.randomUUID(), nomFichier: fichier.nom, compte, horsSolde, le: maintenant(), enveloppes: tout.enveloppes, coffres: tout.coffres });
    try {
      for (const [n, f] of fiches.entries()) {
        setEnvoi(n);
        if (f.type === 'mouvement' && tout.corbeille.has(f.id)) await saisir('mouvement', f.id, 'restaurer');
        await saisir(f.type, f.id, 'modifier', f.champs);
      }
      fini(fiches.at(-1)!.champs as unknown as ImportBancaire);
    } catch { setEnvoi(null); setErreur('L’enregistrement s’est arrêté. Ce qui a déjà été ajouté est conservé : importez de nouveau ce fichier, seules les lignes manquantes seront proposées.'); }
  }
  const groupe = (g: Proposition['groupe']) => l.map((p, i) => [p, i] as const).filter(([p]) => p.groupe === g), nouvelles = groupe('nouvelle'), verifier = groupe('verifier'), deja = groupe('deja');
  const lignes = (x: typeof nouvelles) => <ul className="carte liste-import">{x.map(([p, i]) => <LigneImport key={i} p={p} trop={trop.has(p)} tout={tout} changer={(c) => changer(i, c)} />)}</ul>;
  return (
    <section className="section" aria-label="Vérifier le relevé">
      <datalist id="cats-f">{cats.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="actions"><button type="button" className="bouton" onClick={retour}><Icone nom="avant" />Retour</button></div>
      <dl className="fiche-f trois-f carte"><div><dt>Nouvelles</dt><dd>{nouvelles.length}</dd></div><div><dt>À vérifier</dt><dd>{verifier.length}</dd></div><div><dt>Déjà présentes</dt><dd>{deja.length}</dd></div><div><dt>Illisibles</dt><dd>{rejets.length}</dd></div></dl>
      {verifier.length > 0 && <section className="section serre" aria-label="À vérifier"><h2>À vérifier</h2><p className="note-f">Une ligne laissée sans choix n’est pas ajoutée. Elle reste notée dans le bilan de ce relevé.</p>{lignes(verifier)}</section>}
      {nouvelles.length > 0 && <section className="section serre" aria-label="Nouvelles opérations"><h2>Nouvelles opérations</h2><p className="note-f">Les catégories sont des propositions. Corrigez-les ou videz-les librement.</p>{lignes(nouvelles)}</section>}
      {deja.length > 0 && <details className="carte"><summary>Déjà présentes ({deja.length}), rien ne sera ajouté</summary><ul className="trace-f">{deja.map(([p, i]) => <li key={i}><strong>{p.ligne.libelle || 'Sans libellé'}</strong><span className="discret">{jourEntier(p.ligne.jour)}, {signes(p.ligne.montantCentimes)}</span></li>)}</ul></details>}
      {rejets.length > 0 && <details className="carte" open><summary>Lignes illisibles ou inutilisables ({rejets.length})</summary><ul className="trace-f">{rejets.map((r, i) => <li key={i}><strong>{r.raison}</strong><span className="discret">{r.texte}</span></li>)}</ul></details>}
      <div className="carte valider-f">
        {sans > 0 && <p>{sans > 1 ? `${sans} lignes n’ont` : 'Une ligne n’a'} pas encore de choix et ne {sans > 1 ? 'seront' : 'sera'} pas ajoutée{sans > 1 ? 's' : ''}.</p>}
        {erreur && <p role="alert" className="alerte">{erreur}</p>}
        <button type="button" className="bouton principal grand-b" disabled={envoi !== null} onClick={() => void enregistrer()}>{envoi !== null ? `Enregistrement, ${envoi} sur ${retenues.length}` : retenues.length > 1 ? `Enregistrer ${retenues.length} opérations` : retenues.length ? 'Enregistrer une opération' : 'Enregistrer le bilan de ce relevé'}</button>
      </div>
    </section>
  );
}

const TROP = 'Ce remboursement dépasse ce qu’il reste à rembourser sur cet achat. Choisissez un autre achat, ou « Aucun achat précis ».';
const SOURCES = { habitude: 'comme la dernière fois', enseigne: 'd’après l’enseigne', banque: 'd’après votre banque' };
function LigneImport({ p, trop, tout, changer }: { p: Proposition; trop: boolean; tout: Tout; changer: (c: Partial<Proposition>) => void }) {
  const entree = p.ligne.montantCentimes > 0, ajoute = p.choix === 'ajouter', natures: readonly Mouvement['sens'][] = entree ? NATURES.entree : NATURES.sortie, trou = manque(p) ?? (trop ? TROP : null), nom = p.ligne.libelle || 'Sans libellé';
  const epargnes: F<{ nom: string }>[] = tout.coffres.filter((c) => c.champs.genre === 'epargne'), enCours = prets(tout).filter((x) => x.etat.statut !== 'rembourse');
  const bouton = (c: Proposition['choix'], mot: string) => <button type="button" className="bouton" aria-pressed={p.choix === c} onClick={() => changer({ choix: p.choix === c ? null : c })}>{mot}</button>;
  return (
    <li className={`ligne-import${trou ? ' manque' : ''}`} aria-label={nom}>
      <div className="tete-import"><span><strong>{nom}</strong><small>{jourCourt(p.ligne.jour)}{p.ligne.jourValeur && p.ligne.jourValeur !== p.ligne.jour ? `, valeur ${jourCourt(p.ligne.jourValeur)}` : ''}</small></span><span className="somme" data-ton={entree ? 'revenu' : 'depense'}>{signes(p.ligne.montantCentimes)}</span></div>
      {p.raisons.map((r) => <p key={r} className="raison-f">{r}</p>)}
      {p.existante && <p className="discret">Déjà noté : {nomOperation(p.existante.champs, tout)}, {jourCourt(p.existante.champs.jour)}, {euros(p.existante.champs.montantCentimes)}</p>}
      {p.echeance && <p className="discret">Échéance : {p.echeance.recurrent.champs.nom}, prévue le {jourCourt(p.echeance.jour)}{p.echeance.recurrent.champs.montantCentimes != null && `, ${euros(p.echeance.recurrent.champs.montantCentimes)}`}</p>}
      <div className="filtres" role="group" aria-label={`Que faire de ${nom}`}>{p.existante && !p.existante.champs.banque && bouton('relier', 'C’est la même')}{p.echeance && bouton('echeance', 'Confirme l’échéance')}{bouton('ajouter', p.existante || p.echeance ? 'Ajouter à part' : 'Ajouter')}{bouton('ignorer', 'Ne pas ajouter')}</div>
      {ajoute && <div className="champs-import">
        <label>Nature<select value={p.sens} onChange={(e) => { const sens = e.target.value as Mouvement['sens']; changer({ sens, coffreId: null, rembourseId: null, enveloppeId: sens === 'depense' ? budgetDe(p.categorie, tout.enveloppes) : null }); }}>{natures.filter((n) => entre(n) === entree).map((n) => <option key={n} value={n}>{NATURE[n].nom}</option>)}</select></label>
        <label>Nom<input value={p.libelle} maxLength={200} onChange={(e) => changer({ libelle: e.target.value })} /></label>
        {(p.sens === 'depense' || p.sens === 'revenu') && <label>Catégorie{p.source && p.categorie ? <small> {SOURCES[p.source]}</small> : null}<input value={p.categorie ?? ''} list="cats-f" maxLength={100} placeholder="À classer" onChange={(e) => changer({ categorie: e.target.value || null, source: null, enveloppeId: p.sens === 'depense' ? budgetDe(e.target.value, tout.enveloppes) : null })} /></label>}
        {(p.sens === 'epargne' || p.sens === 'retrait') && <label>Épargne<select value={p.coffreId ?? ''} onChange={(e) => changer({ coffreId: e.target.value || null })}><option value="">À choisir</option>{epargnes.map((c) => <option key={c.id} value={c.id}>{c.champs.nom}</option>)}</select></label>}
        {p.sens === 'rendu' && <label>Prêt remboursé<select value={p.coffreId ?? ''} onChange={(e) => changer({ coffreId: e.target.value || null })}><option value="">À choisir</option>{enCours.map((c) => <option key={c.id} value={c.id}>{c.champs.nom}</option>)}</select></label>}
        {p.sens === 'avoir' && <ChoixAchat tout={tout} valeur={p.rembourseId ?? ''} changer={(v) => changer({ rembourseId: v || null })} proche={(m) => memeMarchand(p.ligne.libelle, m)} />}
        {p.sens === 'pret' && <label>Prêté à<input value={p.personne ?? ''} maxLength={100} onChange={(e) => changer({ personne: e.target.value, coffreId: null })} /></label>}
        {p.enveloppeId && <p className="discret">Compte dans le budget {tout.enveloppes.find((e) => e.id === p.enveloppeId)?.champs.nom}.</p>}
      </div>}
      {trou && <p className="alerte">{trou}{(p.sens === 'epargne' || p.sens === 'retrait') && !epargnes.length ? ' Créez d’abord un objectif dans Épargne.' : p.sens === 'rendu' && !enCours.length ? ' Notez d’abord ce prêt dans Prêts.' : ''}</p>}
    </li>
  );
}
