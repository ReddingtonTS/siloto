import { useState, type ReactNode } from 'react';
import { direDuree, direHoraire, dureeMinutes, versIcs } from '../../../partage/agenda.ts';
import { direRepetition, faitsDe, motFait, NOMS_CONTACT, reporter, titreContact, type Contact } from '../../../partage/famille.ts';
import { idReglement } from '../../../partage/finances.ts';
import { decaler, jourDe } from '../../../partage/salat.ts';
import { CONTACTS, type Echange, type Evenement, type Proche, type Suivi, type Tache } from '../../../partage/types-fiches.ts';
import { Boite, ErreurSaisie, nombre, texte, useEnvoi, visibles, type F } from '../../composants.tsx';
import { changer, saisir, useFiches } from '../../etat.ts';
import { marquer } from '../../famille.ts';
import { DureeSaisie, jourLong, verifierHoraire } from '../../formulaire.tsx';
import { Icone, type NomIcone } from '../../icones.tsx';
import { autorisation } from '../../rappels-jeune.tsx';
import { remettre } from '../../sans-compte/sauvegarde.ts';
import { useEffacer } from '../sport/commun.tsx';

export const ICONES_CONTACT: Record<Contact, NomIcone> = { appel: 'appel', message: 'bulle', visite: 'maison', autre: 'coeur' };
const RAPPELS = [['', 'Ne pas me prévenir'], ['0', 'À l’heure dite'], ['15', '15 minutes avant'], ['60', 'Une heure avant'], ['1440', 'La veille'], ['10080', 'Une semaine avant']] as const;
const REPETITIONS = [['jamais', 'Une seule fois'], ['jour', 'En jours'], ['semaine', 'En semaines'], ['mois', 'En mois'], ['an', 'En années']] as const;
const maintenant = () => new Date().toISOString();

export type Ouvert =
  | { quoi: 'evenement'; id: string; jour: string } | { quoi: 'rappel'; procheId?: string; fiche?: F<Evenement> } | { quoi: 'moment'; fiche?: F<Evenement> }
  | { quoi: 'proche'; fiche?: F<Proche> } | { quoi: 'effacer'; fiche: F<Proche> } | { quoi: 'contact'; proche: F<Proche>; fiche?: F<Echange> } | { quoi: 'tache'; fiche?: F<Tache> };

const Actions = ({ supprimer, children }: { supprimer?: (() => void) | undefined; children?: ReactNode }) => <div className="actions"><button className="bouton principal">Enregistrer</button>{children}{supprimer && <button type="button" className="bouton" onClick={supprimer}><Icone nom="corbeille" />Supprimer</button>}</div>;
const Texte = ({ nom, cle, defaut, requis = false, indice }: { nom: string; cle: string; defaut?: string | null | undefined; requis?: boolean; indice?: string }) => <label>{nom}<input name={cle} defaultValue={defaut ?? ''} required={requis} maxLength={cle.startsWith('contact') || cle === 'genreNom' ? 100 : 200} placeholder={indice} autoComplete="off" /></label>;
const Note = ({ defaut, nom = 'Note' }: { defaut?: string | null | undefined; nom?: string }) => <label>{nom}<textarea name="note" rows={3} maxLength={20_000} defaultValue={defaut ?? ''} /></label>;

/** Date, heure, répétition et rappel : les mêmes pour un moment et pour une prise de nouvelles. Seul un moment a une heure de fin. */
function Quand({ e, fin = false }: { e: Evenement | undefined; fin?: boolean }) {
  const [repetition, setRepetition] = useState<Evenement['repetition']>(e?.repetition ?? 'jamais');
  return (
    <>
      <div className={`deux${fin ? ' trois-fa' : ''}`}><label>Date<input type="date" name="jour" required defaultValue={e?.jour ?? jourDe(new Date())} /></label><label>Heure<input type="time" name="heure" defaultValue={e?.heure ?? ''} /></label>
        {fin && <label>Heure de fin<input type="time" name="heureFin" defaultValue={e?.heureFin ?? ''} /></label>}</div>
      {fin && <p className="discret"><DureeSaisie /></p>}
      <div className="deux"><label>Répétition<select name="repetition" value={repetition} onChange={(x) => setRepetition(x.target.value as Evenement['repetition'])}>{REPETITIONS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        {repetition !== 'jamais' && <label>Tous les<input name="tousLes" inputMode="numeric" autoComplete="off" required defaultValue={e?.tousLes ?? 1} /></label>}</div>
      <label>Me prévenir<select name="rappelMinutes" defaultValue={e?.rappelMinutes ?? ''}>{RAPPELS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      <p className="discret">Siloto vous prévient quand il est ouvert. Sinon, ajoutez ensuite la date à l’agenda du téléphone. Sans heure, le rappel compte à partir de 9 h.</p>
    </>
  );
}
/** Lit `Quand`. Une règle de répétition modifiée repart de zéro : les anciens reports n'auraient plus de sens. */
function lireQuand(d: FormData, e: Evenement | undefined) {
  const jour = String(d.get('jour')), repetition = d.get('repetition') as Evenement['repetition'], n = repetition === 'jamais' ? null : nombre(d, 'tousLes'), rappel = texte(d, 'rappelMinutes');
  if (n !== null && (!Number.isInteger(n) || n < 1 || n > 365)) throw new ErreurSaisie('Tous les : indiquez un nombre entier entre 1 et 365.');
  const tousLes = n === 1 ? null : n, meme = e && e.jour === jour && e.repetition === repetition && (e.tousLes ?? null) === tousLes;
  const heure = texte(d, 'heure'), fin = d.has('heureFin') ? { heureFin: texte(d, 'heureFin') } : {};
  verifierHoraire({ heure, ...fin });
  return { jour, heure, ...fin, repetition, tousLes, rappelMinutes: rappel === null ? null : Number(rappel), ...(meme ? {} : { reports: null }) };
}
/** Demandée seulement quand la personne vient de choisir d'être prévenue. */
const demanderPermission = (d: FormData) => { if (d.get('rappelMinutes') && autorisation() === 'default') void Notification.requestPermission(); };

const Choix = ({ contact, choisir }: { contact: Contact; choisir: (c: Contact) => void }) => <div className="choix" role="group" aria-label="Type de contact">{CONTACTS.map((c) => <button type="button" key={c} aria-pressed={contact === c} onClick={() => choisir(c)}>{c === 'autre' ? 'Personnalisé' : NOMS_CONTACT[c]}</button>)}</div>;

function SaisieRappel({ procheId, fiche, proches, fermer, supprimer }: { procheId: string | undefined; fiche: F<Evenement> | undefined; proches: F<Proche>[]; fermer: () => void; supprimer: () => void }) {
  const e = fiche?.champs, [contact, setContact] = useState<Contact>(e?.contact ?? 'appel'), [qui, setQui] = useState(e?.procheIds?.[0] ?? procheId ?? proches[0]?.id ?? ''), nom = (id: string | undefined) => proches.find((p) => p.id === id)?.champs.nom ?? '';
  const { envoi, erreur } = useEnvoi(async (d) => {
    const contactNom = contact === 'autre' ? texte(d, 'contactNom') : null;
    demanderPermission(d);
    await saisir('evenement', fiche?.id ?? crypto.randomUUID(), 'modifier', {
      ...(fiche ? {} : { genre: 'famille', creeLe: maintenant() }), titre: texte(d, 'titre') ?? titreContact(contact, nom(qui), contactNom), procheIds: [qui], contact, contactNom, contactFait: contact === 'autre' ? texte(d, 'contactFait') : null, ...lireQuand(d, e), note: texte(d, 'note'),
    });
  }, fermer);
  return (
    <Boite titre={fiche ? 'Modifier le rappel' : 'Nouveau rappel'} fermer={fermer}><form onSubmit={envoi}>
      <label>Personne<select name="qui" value={qui} onChange={(x) => setQui(x.target.value)}>{proches.map((p) => <option key={p.id} value={p.id}>{p.champs.nom}</option>)}</select></label>
      <Choix contact={contact} choisir={setContact} />
      {contact === 'autre' && <div className="deux"><Texte nom="Type" cle="contactNom" defaut={e?.contactNom} indice="Envoyer une carte" /><Texte nom="Noter une fois fait" cle="contactFait" defaut={e?.contactFait} indice="Carte envoyée" /></div>}
      <Texte nom="Intitulé, facultatif" cle="titre" defaut={e && e.titre !== titreContact(e.contact!, nom(e.procheIds?.[0]), e.contactNom) ? e.titre : ''} indice={titreContact(contact, nom(qui))} />
      <Quand e={e} />
      <Note defaut={e?.note} nom="Commentaire" />
      {erreur}
      <Actions supprimer={fiche && supprimer} />
    </form></Boite>
  );
}

function SaisieMoment({ fiche, proches, fermer, supprimer }: { fiche: F<Evenement> | undefined; proches: F<Proche>[]; fermer: () => void; supprimer: () => void }) {
  const e = fiche?.champs;
  const { envoi, erreur } = useEnvoi(async (d) => {
    demanderPermission(d);
    const inconnus = (e?.procheIds ?? []).filter((id) => !proches.some((p) => p.id === id));
    await saisir('evenement', fiche?.id ?? crypto.randomUUID(), 'modifier', { ...(fiche ? {} : { creeLe: maintenant() }), titre: texte(d, 'titre'), genre: d.get('genre'), procheIds: [...d.getAll('procheIds').map(String), ...inconnus], ...lireQuand(d, e), lieu: texte(d, 'lieu'), note: texte(d, 'note') });
  }, fermer);
  return (
    <Boite titre={fiche ? 'Modifier le moment' : 'Prévoir un moment'} fermer={fermer}><form onSubmit={envoi}>
      <Texte nom="Nom du moment" cle="titre" defaut={e?.titre} requis />
      <label>Type<select name="genre" defaultValue={e?.genre ?? 'famille'}><option value="famille">Moment en famille</option><option value="couple">Moment en couple</option></select></label>
      <Quand e={e} fin />
      {proches.length > 0 && <fieldset><legend>Personnes concernées, facultatif</legend><div className="qui-fa">{proches.map((p) => <label className="case" key={p.id}><input type="checkbox" name="procheIds" value={p.id} defaultChecked={e?.procheIds?.includes(p.id)} />{p.champs.nom}</label>)}</div></fieldset>}
      <Texte nom="Lieu" cle="lieu" defaut={e?.lieu} />
      <Note defaut={e?.note} />
      {erreur}
      <Actions supprimer={fiche && supprimer} />
    </form></Boite>
  );
}

function SaisieProche({ fiche, evenements, fermer, supprimer }: { fiche: F<Proche> | undefined; evenements: F<Evenement>[]; fermer: () => void; supprimer: () => void }) {
  const p = fiche?.champs;
  const { envoi, erreur } = useEnvoi(async (d) => {
    const nom = texte(d, 'nom'), jours = nombre(d, 'frequenceJours');
    if (!nom) throw new ErreurSaisie('Nom : ce champ est nécessaire.');
    if (jours !== null && (!Number.isInteger(jours) || jours < 1 || jours > 730)) throw new ErreurSaisie('Délai : indiquez un nombre entier entre 1 et 730.');
    await saisir('proche', fiche?.id ?? crypto.randomUUID(), 'modifier', { ...(fiche ? {} : { creeLe: maintenant() }), nom, lien: texte(d, 'lien'), frequenceJours: jours, anniversaire: texte(d, 'anniversaire'), note: texte(d, 'note') });
    // Un intitulé proposé par Siloto suit le nouveau nom. Un intitulé écrit par la personne ne change pas.
    if (p && p.nom !== nom) for (const { id, champs: e } of evenements) if (e.contact && e.procheIds?.[0] === fiche.id && e.titre === titreContact(e.contact, p.nom, e.contactNom)) await changer('evenement', id, () => ({ titre: titreContact(e.contact!, nom, e.contactNom) }));
  }, fermer);
  return (
    <Boite titre={fiche ? 'Modifier la fiche' : 'Nouveau proche'} fermer={fermer}><form onSubmit={envoi}>
      <Texte nom="Nom" cle="nom" defaut={p?.nom} requis />
      <Texte nom="Relation, facultatif" cle="lien" defaut={p?.lien} />
      <Note defaut={p?.note} />
      <label>Date de naissance<input type="date" name="anniversaire" defaultValue={p?.anniversaire ?? ''} /></label>
      <label>Me le rappeler après combien de jours sans contact<input name="frequenceJours" inputMode="numeric" autoComplete="off" defaultValue={p?.frequenceJours ?? ''} /></label>
      <p className="discret">Seul le nom est nécessaire. Laissez vide ce que vous ne voulez pas noter.</p>
      {erreur}
      <Actions supprimer={fiche && supprimer} />
    </form></Boite>
  );
}

function SaisieContact({ proche, fiche, fermer, supprimer }: { proche: F<Proche>; fiche: F<Echange> | undefined; fermer: () => void; supprimer: () => void }) {
  const e = fiche?.champs, [genre, setGenre] = useState<Contact>(e?.genre ?? 'appel');
  const { envoi, erreur } = useEnvoi(async (d) => { await saisir('echange', fiche?.id ?? crypto.randomUUID(), 'modifier', { ...(fiche ? {} : { procheId: proche.id, creeLe: maintenant() }), genre, genreNom: genre === 'autre' ? texte(d, 'genreNom') : null, jour: d.get('jour'), note: texte(d, 'note') }); }, fermer);
  return (
    <Boite titre={fiche ? 'Modifier ce contact' : `Contact avec ${proche.champs.nom}`} fermer={fermer}><form onSubmit={envoi}>
      <Choix contact={genre} choisir={setGenre} />
      {genre === 'autre' && <Texte nom="Ce qui a été fait" cle="genreNom" defaut={e?.genreNom} indice="Carte envoyée" />}
      <label>Date<input type="date" name="jour" required max={jourDe(new Date())} defaultValue={e?.jour ?? jourDe(new Date())} /></label>
      <Note defaut={e?.note} />
      {erreur}
      <Actions supprimer={fiche && supprimer} />
    </form></Boite>
  );
}

function SaisieTache({ fiche, fermer, supprimer }: { fiche: F<Tache> | undefined; fermer: () => void; supprimer: () => void }) {
  const { envoi, erreur } = useEnvoi(async (d) => { await saisir('tache', fiche?.id ?? crypto.randomUUID(), 'modifier', { ...(fiche ? {} : { creeLe: maintenant() }), titre: texte(d, 'titre'), jour: texte(d, 'jour'), note: texte(d, 'note') }); }, fermer);
  return (
    <Boite titre={fiche ? 'Modifier la tâche' : 'À faire à la maison'} fermer={fermer}><form onSubmit={envoi}>
      <Texte nom="À faire" cle="titre" defaut={fiche?.champs.titre} requis />
      <label>Date, facultative<input type="date" name="jour" defaultValue={fiche?.champs.jour ?? ''} /></label>
      <Note defaut={fiche?.champs.note} />
      {erreur}
      <Actions supprimer={fiche && supprimer} />
    </form></Boite>
  );
}

/** Une date d'un moment ou d'un rappel : la noter, la reporter, ou changer l'ensemble. La même boîte sert dans Famille et dans le Planning. */
function Evenement1({ fiche, jour, proches, fait, fermer, modifier, supprimer }: { fiche: F<Evenement>; jour: string; proches: F<Proche>[]; fait: boolean; fermer: () => void; modifier: () => void; supprimer: () => void }) {
  const { id, champs: e } = fiche, [report, setReport] = useState(false), aujourdhui = jourDe(new Date()), noms = (e.procheIds ?? []).flatMap((x) => proches.find((p) => p.id === x)?.champs.nom ?? []), repete = e.repetition !== 'jamais';
  const { envoi, erreur } = useEnvoi(async (d) => { const vers = String(d.get('vers')); await changer('evenement', id, (a) => reporter(a as unknown as Evenement, jour, vers)); }, fermer);
  const noter = (f: boolean) => void marquer(id, e, jour, f).then(fermer);
  return (
    <Boite titre={e.titre} fermer={fermer}><div className="detail-p">
      <p><strong>{jourLong(jour)}{e.heure ? `, ${direHoraire(e)}` : ''}</strong>{dureeMinutes(e) !== null && ` · ${direDuree(dureeMinutes(e)!)}`}</p>
      {(repete || noms.length > 0 || e.lieu) && <p>{[repete && direRepetition(e), noms.join(', '), e.lieu].filter(Boolean).join(' · ')}</p>}
      {e.note && <p className="note-fa">{e.note}</p>}
      {report ? (
        <form onSubmit={envoi}>
          <label>Reporter au<input type="date" name="vers" required defaultValue={decaler(jour < aujourdhui ? aujourdhui : jour, 1)} /></label>
          {repete && <p className="discret">Seule cette date se déplace. Les suivantes ne changent pas.</p>}
          {erreur}
          <div className="actions"><button className="bouton principal">Reporter</button><button type="button" className="bouton" onClick={() => setReport(false)}>Annuler</button></div>
        </form>
      ) : <>
        {fait ? <><p className="fait-fa"><Icone nom="valide" />{e.contact ? motFait(e) : 'Réalisé'}</p><div className="actions"><button type="button" className="bouton" onClick={() => noter(false)}>Remettre à faire</button></div></>
          : <div className="actions">{(e.contact || jour <= aujourdhui) && <button type="button" className="bouton principal" onClick={() => noter(true)}><Icone nom="coche" />{e.contact ? motFait(e) : 'Marquer comme réalisé'}</button>}<button type="button" className="bouton" onClick={() => setReport(true)}><Icone nom="reporter" />Reporter</button></div>}
        <div className="actions"><button type="button" className="bouton" onClick={modifier}><Icone nom="modifier" />Modifier</button><button type="button" className="bouton" onClick={supprimer}><Icone nom="corbeille" />Supprimer</button></div>
        <button type="button" className="bouton" onClick={() => void remettre('rappel-siloto.ics', versIcs(id, e, new Date()), 'text/calendar').catch(() => {})}><Icone nom="calendrier" />Ajouter à l'agenda du téléphone</button>
        {repete && <p className="discret">Modifier ou supprimer vaut pour toutes les dates de cette répétition.</p>}
      </>}
    </div></Boite>
  );
}

/** Les boîtes de Famille et leur retour possible, communes à Famille et au Planning. */
export function useFamille() {
  const [o, setO] = useState<Ouvert | null>(null), effacement = useEffacer();
  const evenements = visibles<Evenement>(useFiches('evenement')), proches = visibles<Proche>(useFiches('proche')).sort((a, b) => a.champs.nom.localeCompare(b.champs.nom, 'fr')), suivis = visibles<Suivi>(useFiches('suivi'));
  const fermer = () => setO(null), rappelsDe = (id: string) => evenements.filter((e) => e.champs.contact && e.champs.procheIds?.[0] === id);
  const retirer = (l: { type: 'evenement' | 'proche' | 'tache'; id: string }[], mot: string) => { fermer(); void effacement.retirer(l[0]!.id, mot, async () => { for (const f of l) await saisir(f.type, f.id, 'supprimer'); }, async () => { for (const f of l) await saisir(f.type, f.id, 'restaurer'); }); };
  const boite = () => {
    if (!o) return null;
    switch (o.quoi) {
      case 'evenement': {
        const f = evenements.find((e) => e.id === o.id);
        return f && <Evenement1 key={`${o.id}${o.jour}`} fiche={f} jour={o.jour} proches={proches} fait={faitsDe(o.id, suivis).has(o.jour)} fermer={fermer} modifier={() => setO(f.champs.contact ? { quoi: 'rappel', fiche: f } : { quoi: 'moment', fiche: f })} supprimer={() => retirer([{ type: 'evenement', id: f.id }], f.champs.contact ? 'Rappel supprimé' : 'Moment supprimé')} />;
      }
      case 'rappel': return <SaisieRappel key="rappel" procheId={o.procheId} fiche={o.fiche} proches={proches} fermer={fermer} supprimer={() => retirer([{ type: 'evenement', id: o.fiche!.id }], 'Rappel supprimé')} />;
      case 'moment': return <SaisieMoment key="moment" fiche={o.fiche} proches={proches} fermer={fermer} supprimer={() => retirer([{ type: 'evenement', id: o.fiche!.id }], 'Moment supprimé')} />;
      case 'proche': return <SaisieProche key="proche" fiche={o.fiche} evenements={evenements} fermer={fermer} supprimer={() => setO({ quoi: 'effacer', fiche: o.fiche! })} />;
      case 'contact': return <SaisieContact key="contact" proche={o.proche} fiche={o.fiche} fermer={fermer} supprimer={() => {
        // Un contact venu d'un rappel : le rappel redevient à faire, et « Annuler » remet les deux.
        const { id, champs: c } = o.fiche!, suivre = async (fait: boolean) => { if (c.evenementId && c.prevuLe) await changer('suivi', idReglement(c.evenementId, c.prevuLe), () => ({ evenementId: c.evenementId, jour: c.prevuLe, fait, quantite: null })); };
        fermer();
        void effacement.retirer(id, 'Contact supprimé', async () => { await suivre(false); await saisir('echange', id, 'supprimer'); }, async () => { await suivre(true); await saisir('echange', id, 'restaurer'); });
      }} />;
      case 'tache': return <SaisieTache key="tache" fiche={o.fiche} fermer={fermer} supprimer={() => retirer([{ type: 'tache', id: o.fiche!.id }], 'Tâche supprimée')} />;
      case 'effacer': {
        const r = rappelsDe(o.fiche.id);
        return (
          <Boite key="effacer" titre={`Supprimer ${o.fiche.champs.nom} ?`} fermer={fermer}><div className="detail-p">
            <p>{r.length ? `Sa fiche et ${r.length > 1 ? `ses ${r.length} rappels` : 'son rappel'} quitteront Famille et le Planning.` : 'Sa fiche quittera Famille.'}</p>
            <p className="discret">Elle restera 30 jours dans la corbeille, dans Réglages. Si vous la remettez, son historique de contacts revient avec elle.</p>
            <div className="actions"><button type="button" className="bouton principal" onClick={() => { retirer([{ type: 'proche', id: o.fiche.id }, ...r.map((e) => ({ type: 'evenement' as const, id: e.id }))], 'Fiche supprimée'); if (location.hash.includes(o.fiche.id)) location.hash = '#/famille/proches'; }}><Icone nom="corbeille" />Supprimer la fiche</button><button type="button" className="bouton" onClick={fermer}>Garder</button></div>
          </div></Boite>
        );
      }
    }
  };
  return { ouvrir: setO, rendu: <>{boite()}{effacement.message}</> };
}
