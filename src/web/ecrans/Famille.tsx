import { useState } from 'react';
import { agenda } from '../../partage/agenda.ts';
import { aVenir, dans, dernierContact, direRepetition, estFamille, faitsDe, ilYA, nomEchange, prochaineDate, statut, type Vue } from '../../partage/famille.ts';
import { dateDe, decaler, jourDe } from '../../partage/salat.ts';
import type { Echange, Evenement, Proche, Suivi, Tache } from '../../partage/types-fiches.ts';
import { useMaintenant, visibles, type F } from '../composants.tsx';
import { style, Vide } from '../decor.tsx';
import { changer, saisir, useFiches } from '../etat.ts';
import { jourLong } from '../formulaire.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import { Panneaux } from '../panneaux.tsx';
import { PROTEGEE } from '../mode.ts';
import { reglerNotifications, useNotificationsFamille } from '../rappels-famille.tsx';
import { autorisation } from '../rappels-jeune.tsx';
import { ICONES_CONTACT, useFamille, type Ouvert } from './famille/boites.tsx';
import { PaysageFamille } from './famille/decor.tsx';
import { useBarreDuBas } from './sport/commun.tsx';

type Ouvrir = (o: Ouvert) => void;
interface Tout { proches: F<Proche>[]; evenements: F<Evenement>[]; suivis: F<Suivi>[]; echanges: F<Echange>[]; taches: F<Tache>[]; aujourdhui: string; ouvrir: Ouvrir }

const mots = (l: (string | false | null | undefined)[]) => l.filter(Boolean).join(' · ');
const court = (j: string) => { const t = dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); return t[0]!.toUpperCase() + t.slice(1); };
const heure = (h: string) => h.replace(':', ' h ');
/** Un dessin d'après les mots choisis par la personne, sinon celui de la rubrique. Purement décoratif. */
const iconeMoment = (e: Evenement): NomIcone => (/t[ée]l[ée]|\btv\b|film|s[ée]rie/i.test(e.titre) ? 'ecran' : /repas|d[iî]ner|d[ée]jeuner|resto|restaurant|pique/i.test(e.titre) ? 'restaurant' : /sortie|balade|promenade|rando|parc/i.test(e.titre) ? 'marche' : /visite/i.test(e.titre) ? 'maison' : e.genre === 'couple' ? 'coeur' : 'calendrier');
const iconeTache = (t: string): NomIcone => (/course|achat|acheter/i.test(t) ? 'courses' : /r[ée]par|robinet|ampoule|brico|changer/i.test(t) ? 'outil' : /papier|courrier|facture|dossier|administratif/i.test(t) ? 'papier' : 'maison');

/** Initiales d'un proche, dans une nuance de rose tirée de son nom : elle reste la même partout. */
function Portrait({ nom }: { nom: string }) {
  const lettres = nom.trim().split(/\s+/).map((m) => [...m][0]!.toUpperCase());
  return <span className="portrait-fa" aria-hidden="true" style={style({ '--n': `${[...nom].reduce((t, c) => t + c.codePointAt(0)!, 0) % 4}` })}>{lettres[0]}{lettres.length > 1 ? lettres.at(-1) : ''}</span>;
}

const Tete = ({ icone, nom, ajouter }: { icone: NomIcone; nom: string; ajouter?: () => void }) => <div className="titre-s"><Icone nom={icone} taille={30} /><h2>{nom}</h2>{ajouter && <button type="button" className="bouton ajout-fa" aria-label={`Ajouter, ${nom}`} onClick={ajouter}><Icone nom="plus" taille={18} />Ajouter</button>}</div>;
const retour = (vers: string, mot: string, titre: string) => <header className="entete-h"><a href={vers} aria-label={mot}><Icone nom="avant" taille={26} /></a><h1>{titre}</h1></header>;

function LigneProche({ p, t }: { p: F<Proche>; t: Tout }) {
  const s = statut(p, t.evenements, t.suivis, t.echanges, t.aujourdhui), dernier = dernierContact(p.id, t.echanges), [fete] = agenda({ proche: [p] }, t.aujourdhui, decaler(t.aujourdhui, 30));
  return (
    <li className="proche-fa" aria-label={p.champs.nom}>
      <a href={`#/famille/proches/${p.id}`}><Portrait nom={p.champs.nom} /><span className="corps-s"><strong>{p.champs.nom}</strong><small>{dernier ? `Dernier contact : ${ilYA(dernier, t.aujourdhui)}` : 'Aucun contact noté'}{fete ? ` · Anniversaire ${dans(fete.jour, t.aujourdhui).toLowerCase()}` : ''}</small></span><Icone nom="apres" taille={20} /></a>
      {s?.genre === 'rappel' && <button type="button" className="pastille-fa" onClick={() => t.ouvrir({ quoi: 'evenement', id: s.vue.id, jour: s.vue.jour })}><Icone nom={ICONES_CONTACT[s.vue.e.contact!]} taille={20} />{s.texte}</button>}
      {s?.genre === 'nouvelles' && <button type="button" className="pastille-fa" onClick={() => t.ouvrir({ quoi: 'contact', proche: p })}><Icone nom="bulle" taille={20} />{s.texte}</button>}
      {s?.genre === 'aJour' && <span className="pastille-fa ajour-fa"><Icone nom="valide" taille={20} />{s.texte}</span>}
    </li>
  );
}

function LigneMoment({ v, t, tuile = false, fait = false }: { v: Vue; t: Tout; tuile?: boolean; fait?: boolean }) {
  const { e, jour } = v, d = dateDe(jour), noms = (e.procheIds ?? []).flatMap((id) => t.proches.find((p) => p.id === id)?.champs.nom ?? []).join(', '), passe = !fait && jour < t.aujourdhui;
  return (
    <li><button type="button" className="ligne-s moment-fa" onClick={() => t.ouvrir({ quoi: 'evenement', id: v.id, jour })}>
      {tuile && <span className="date-fa">{court(jour).split(' ')[0]}<strong>{d.getDate()}</strong>{d.toLocaleDateString('fr-FR', { month: 'short' })}</span>}
      <span className="pastille-s"><Icone nom={iconeMoment(e)} taille={24} /></span>
      <span className="corps-s"><strong>{e.titre}</strong><small>{mots([!tuile && court(jour), fait && 'Réalisé', passe && 'Date passée, à noter ou à reporter', noms, e.lieu, !noms && !e.lieu && e.note, e.repetition !== 'jamais' && direRepetition(e)])}</small></span>
      {e.heure && <span className="heure-p">{heure(e.heure)}</span>}<Icone nom="apres" taille={20} />
    </button></li>
  );
}

function CarteTache({ f, ouvrir }: { f: F<Tache>; ouvrir: Ouvrir }) {
  const { champs: c } = f;
  return (
    <li className="tache-fa"><input type="checkbox" aria-label={c.titre} checked={!!c.faite} onChange={() => void changer('tache', f.id, (a) => ({ faite: !a.faite }))} />
      <button type="button" onClick={() => ouvrir({ quoi: 'tache', fiche: f })} aria-label={`Modifier ${c.titre}`}><Icone nom={iconeTache(c.titre)} taille={28} /><strong className={c.faite ? 'fini' : undefined}>{c.titre}</strong>{(c.jour || c.note) && <small>{mots([c.jour && court(c.jour), c.note])}</small>}</button></li>
  );
}

function Foyer({ t }: { t: Tout }) {
  const [afaire, faites] = [false, true].map((x) => t.taches.filter((f) => !!f.champs.faite === x)) as [F<Tache>[], F<Tache>[]];
  return (
    <section className="panneau foyer-fa" aria-label="Foyer">
      <Tete icone="accueil" nom="Foyer" ajouter={() => t.ouvrir({ quoi: 'tache' })} />
      {!afaire.length ? <p className="rien-fa">{faites.length ? 'Tout est terminé pour le moment.' : 'Notez ici ce qui concerne la maison.'}</p> : <ul className="taches-fa">{afaire.map((f) => <CarteTache key={f.id} f={f} ouvrir={t.ouvrir} />)}</ul>}
      {faites.length > 0 && <details><summary>Terminées ({faites.length})</summary><ul className="taches-fa">{faites.map((f) => <CarteTache key={f.id} f={f} ouvrir={t.ouvrir} />)}</ul></details>}
    </section>
  );
}

function PageProche({ p, t }: { p: F<Proche>; t: Tout }) {
  const c = p.champs, [combien, setCombien] = useState(10), rappels = t.evenements.filter((e) => e.champs.contact && e.champs.procheIds?.[0] === p.id);
  const historique = t.echanges.filter((e) => e.champs.procheId === p.id).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour) || b.champs.creeLe.localeCompare(a.champs.creeLe)), moments = aVenir(t.evenements.filter((e) => !e.champs.contact && e.champs.procheIds?.includes(p.id)), t.suivis, t.aujourdhui);
  return (
    <>
      {retour('#/famille/proches', 'Revenir aux proches', c.nom)}
      <section className="panneau" aria-label="Fiche">
        <div className="fiche-fa"><Portrait nom={c.nom} /><span className="corps-s">{c.lien && <strong>{c.lien}</strong>}<small>{historique[0] ? `Dernier contact : ${ilYA(historique[0].champs.jour, t.aujourdhui)}` : 'Aucun contact noté'}</small>{c.anniversaire && <small>Date de naissance : {jourLong(c.anniversaire)}</small>}{c.frequenceJours && <small>À me rappeler après {c.frequenceJours} jour{c.frequenceJours > 1 ? 's' : ''} sans contact</small>}</span></div>
        {c.note && <p className="note-fa">{c.note}</p>}
        <div className="actions"><button type="button" className="bouton principal" onClick={() => t.ouvrir({ quoi: 'contact', proche: p })}><Icone nom="coche" />Noter un contact</button><button type="button" className="bouton" onClick={() => t.ouvrir({ quoi: 'proche', fiche: p })}><Icone nom="modifier" />Modifier la fiche</button></div>
      </section>
      <section className="panneau" aria-label="Rappels">
        <Tete icone="cloche" nom="Rappels" ajouter={() => t.ouvrir({ quoi: 'rappel', procheId: p.id })} />
        {!rappels.length ? <p className="rien-fa">Aucun rappel. Vous pouvez en ajouter un, une seule fois ou à répéter.</p> : <ul>{rappels.map((f) => {
          const e = f.champs, [v] = aVenir([f], t.suivis, t.aujourdhui), jour = v?.jour ?? prochaineDate({ ...e, pause: null }, t.aujourdhui) ?? e.jour, fait = faitsDe(f.id, t.suivis).has(jour);
          return (
            <li className="rappel-fa" key={f.id}><button type="button" className="ligne-s" onClick={() => t.ouvrir({ quoi: 'evenement', id: f.id, jour })}><span className="pastille-s"><Icone nom={ICONES_CONTACT[e.contact!]} taille={24} /></span><span className="corps-s"><strong>{e.titre}</strong><small>{e.pause ? mots(['Désactivé', direRepetition(e)]) : mots([fait ? 'Fait' : court(jour), e.heure && heure(e.heure), direRepetition(e)])}</small></span></button>
              <button type="button" role="switch" className="bascule-fa" aria-checked={!e.pause} aria-label={`Rappel actif, ${e.titre}`} onClick={() => void saisir('evenement', f.id, 'modifier', { pause: !e.pause })}><i /></button></li>
          );
        })}</ul>}
      </section>
      {moments.length > 0 && <section className="panneau" aria-label="Moments ensemble"><Tete icone="calendrier" nom="Moments ensemble" /><ul>{moments.map((v) => <LigneMoment key={v.id} v={v} t={t} />)}</ul></section>}
      <section className="panneau" aria-label="Historique des contacts">
        <Tete icone="historique" nom="Historique des contacts" />
        {!historique.length ? <p className="rien-fa">Les contacts que vous notez apparaîtront ici.</p> : <ul>{historique.slice(0, combien).map((f) => <li key={f.id}><button type="button" className="ligne-s" onClick={() => t.ouvrir({ quoi: 'contact', proche: p, fiche: f })}><span className="pastille-s"><Icone nom={ICONES_CONTACT[f.champs.genre]} taille={24} /></span><span className="corps-s"><strong>{nomEchange(f.champs)}</strong><small>{mots([jourLong(f.champs.jour), f.champs.note])}</small></span><Icone nom="modifier" taille={18} /></button></li>)}</ul>}
        {historique.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 20)}>Voir plus</button>}
      </section>
    </>
  );
}

/** Le choix vaut pour cet appareil. Il ne change ni les rappels, ni leur place dans le Planning. */
function Notifications() {
  const actives = useNotificationsFamille(), [permis, setPermis] = useState(autorisation);
  if (actives === undefined) return null;
  const basculer = () => { void reglerNotifications(!actives); if (!actives && permis === 'default') void Notification.requestPermission().then(setPermis); };
  return (
    <section className="panneau" aria-label="Notifications">
      <div className="rappel-fa"><span className="corps-s"><strong>Notifications de Famille</strong><small>{permis === 'denied' ? 'Les notifications sont refusées dans les réglages de cet appareil.' : permis === 'absente' ? 'Cet appareil ne propose pas les notifications ici.' : 'Seulement pour les rappels où vous avez choisi d’être prévenu, une seule fois chacun.'}</small></span>
        <button type="button" role="switch" className="bascule-fa" aria-checked={actives} aria-label="Notifications de Famille sur cet appareil" onClick={basculer}><i /></button></div>
      {actives && permis === 'default' && <button type="button" className="bouton" onClick={() => void Notification.requestPermission().then(setPermis)}>Autoriser sur cet appareil</button>}
      {PROTEGEE && actives && <a className="bouton" href="#/reglages/rappels">Recevoir aussi Siloto fermé</a>}
    </section>
  );
}

export function Famille({ adresse }: { adresse: string }) {
  const [, page = '', id = ''] = adresse.split('/'), aujourdhui = jourDe(useMaintenant()), { rendu, ouvrir } = useFamille();
  const fiches = { proche: useFiches('proche'), evenement: useFiches('evenement'), suivi: useFiches('suivi'), echange: useFiches('echange'), tache: useFiches('tache') };
  useBarreDuBas();
  if (Object.values(fiches).some((f) => !f)) return null;
  const t: Tout = {
    aujourdhui, ouvrir, proches: visibles<Proche>(fiches.proche).sort((a, b) => a.champs.nom.localeCompare(b.champs.nom, 'fr')), evenements: visibles<Evenement>(fiches.evenement).filter((e) => estFamille(e.champs)), suivis: visibles<Suivi>(fiches.suivi), echanges: visibles<Echange>(fiches.echange),
    taches: visibles<Tache>(fiches.tache).sort((a, b) => (a.champs.jour ?? '9').localeCompare(b.champs.jour ?? '9') || a.champs.creeLe.localeCompare(b.champs.creeLe)),
  };
  // D'abord ce qui a une date proche, puis l'ordre des noms.
  const rang = (p: F<Proche>) => { const s = statut(p, t.evenements, t.suivis, t.echanges, aujourdhui); return s?.genre === 'rappel' ? s.vue.jour : s?.genre === 'nouvelles' ? aujourdhui : '9'; };
  const proches = t.proches.map((p) => ({ p, r: rang(p) })).sort((a, b) => a.r.localeCompare(b.r)).map((x) => x.p);
  const lesMoments = t.evenements.filter((e) => !e.champs.contact), moments = aVenir(lesMoments, t.suivis, aujourdhui);
  const realises = lesMoments.flatMap(({ id: i, champs: e }) => [...faitsDe(i, t.suivis)].map((jour): Vue => ({ id: i, e, jour }))).sort((a, b) => b.jour.localeCompare(a.jour));
  const ajouterProche = () => ouvrir({ quoi: 'proche' }), ajouterMoment = () => ouvrir({ quoi: 'moment' }), choisi = page === 'proches' && t.proches.find((p) => p.id === id);
  const contenu = () => {
    if (choisi) return <PageProche key={choisi.id} p={choisi} t={t} />;
    if (page === 'proches') return <>{retour('#/famille', 'Revenir à Famille', 'Vos proches')}<section className="panneau" aria-label="Proches"><Tete icone="famille" nom="Proches" ajouter={ajouterProche} />{t.proches.length ? <ul>{t.proches.map((p) => <LigneProche key={p.id} p={p} t={t} />)}</ul> : <Vide>Ajoutez les personnes de votre choix.</Vide>}</section><Notifications /></>;
    if (page === 'moments') return (
      <>{retour('#/famille', 'Revenir à Famille', 'Vos moments')}
        <section className="panneau" aria-label="Moments à venir"><Tete icone="calendrier" nom="À venir" ajouter={ajouterMoment} />{moments.length ? <ul>{moments.map((v) => <LigneMoment key={v.id} v={v} t={t} />)}</ul> : <p className="rien-fa">Aucun moment prévu.</p>}</section>
        {realises.length > 0 && <section className="panneau" aria-label="Moments réalisés"><Tete icone="valide" nom="Réalisés" /><ul>{realises.slice(0, 50).map((v) => <LigneMoment key={v.id + v.jour} v={v} t={t} fait />)}</ul></section>}</>
    );
    return (
      <>
        <header className="entete-fa"><PaysageFamille /><span className="rond-s"><Icone nom="famille" taille={30} /></span><h1>Famille</h1><p>Entretenir les liens, partager des moments et organiser la vie de foyer.</p><button type="button" className="bouton principal" aria-label="Prévoir un moment" onClick={ajouterMoment}><Icone nom="calendrier" /><span className="mot-fa">Prévoir un moment</span></button></header>
        <Panneaux page="famille"><div className="haut-fa">
          <section className="panneau" aria-label="Proches">
            <Tete icone="famille" nom="Vos proches" ajouter={ajouterProche} />
            {t.proches.length ? <ul>{proches.slice(0, 3).map((p) => <LigneProche key={p.id} p={p} t={t} />)}</ul> : <Vide>Ajoutez les personnes dont vous voulez prendre des nouvelles.</Vide>}
            {t.proches.length > 0 && <a className="tout-fa" href="#/famille/proches">Voir tous les proches<Icone nom="apres" taille={18} /></a>}
          </section>
          <section className="panneau" aria-label="Moments">
            <Tete icone="calendrier" nom="Moments à organiser" ajouter={ajouterMoment} />
            {moments.length ? <ul>{moments.slice(0, 3).map((v, i) => <LigneMoment key={v.id} v={v} t={t} tuile={!i} />)}</ul> : <Vide>Les moments que vous prévoyez se placent aussi dans le Planning.</Vide>}
            {(moments.length > 3 || realises.length > 0) && <a className="tout-fa" href="#/famille/moments">Voir tous les moments<Icone nom="apres" taille={18} /></a>}
          </section>
        </div>
        <Foyer t={t} /></Panneaux>
      </>
    );
  };
  return <main className="page page-sport page-famille">{contenu()}{rendu}</main>;
}
