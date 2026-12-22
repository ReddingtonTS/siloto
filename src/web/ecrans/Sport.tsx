import { useRef, useState } from 'react';
import { dateDe, decaler, jourDe } from '../../partage/salat.ts';
import { SPORTS, type Activite, type Entretien, type Sport as NomSport, type Velo } from '../../partage/types-fiches.ts';
import { Annulable, Boite, euros, nombre, texte, useEnvoi, visibles, type F } from '../composants.tsx';
import { saisir, useFiches } from '../etat.ts';
import { lireFit } from '../fit.ts';
import { lireGpx, type Trace } from '../gpx.ts';
import { Entete, Vide } from '../decor.tsx';
import { MiniBarres } from '../graphiques.tsx';
import { Icone, type NomIcone } from '../icones.tsx';
import { lundi } from './Objectifs.tsx';

export const NOMS_SPORT: Record<NomSport, string> = { veloRoute: 'Vélo de route', vtt: 'VTT', marche: 'Marche', football: 'Football', renforcement: 'Renforcement' };
export const ICONES_SPORT: Record<NomSport, NomIcone> = { veloRoute: 'veloRoute', vtt: 'vtt', marche: 'marche', football: 'football', renforcement: 'renforcement' };
const aVelo = (s: NomSport) => s === 'veloRoute' || s === 'vtt';
export const km = (m: number) => `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`;
const duree = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : `${Math.round(s / 60)} min`);
const quand = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });

export const recentes = (a: F<Activite>[]) => [...a].sort((x, y) => y.champs.jour.localeCompare(x.champs.jour) || y.champs.creeLe.localeCompare(x.champs.creeLe));

function Mesures({ a }: { a: Activite }) {
  const t = [
    a.distanceM != null && km(a.distanceM), a.dureeS != null && duree(a.dureeS), a.deniveleM != null && `${a.deniveleM} m de montée`,
    aVelo(a.sport) && a.distanceM && a.dureeS && `${((a.distanceM / a.dureeS) * 3.6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km/h de moyenne`,
  ].filter(Boolean);
  return t.length ? <span className="mesures">{t.map((x) => <b key={String(x)}>{x} </b>)}</span> : <span className="discret">Distance et durée non renseignées</span>;
}

type Ouvert = { quoi: 'activite'; fiche?: F<Activite>; trace?: Trace } | { quoi: 'velo'; fiche?: F<Velo> } | { quoi: 'entretien'; velo: F<Velo> };

export function Sport({ ajouter }: { ajouter: boolean }) {
  const activites = useFiches('activite');
  const velos = visibles<Velo>(useFiches('velo'));
  const entretiens = visibles<Entretien>(useFiches('entretien'));
  const [ouvert, setOuvert] = useState<Ouvert | null>(ajouter ? { quoi: 'activite' } : null);
  const [efface, setEfface] = useState<{ type: 'activite' | 'velo' | 'entretien'; id: string; texte: string } | null>(null);
  const [message, setMessage] = useState('');
  const [combien, setCombien] = useState(20);
  const fichier = useRef<HTMLInputElement>(null);

  const liste = recentes(visibles<Activite>(activites));
  const mois = jourDe(new Date()).slice(0, 7);
  const duMois = liste.filter((a) => a.champs.jour.startsWith(mois));

  const connuesMois = duMois.filter((a) => a.champs.distanceM != null), temps = duMois.filter((a) => a.champs.dureeS != null);
  const cetteSemaine = lundi(jourDe(new Date()));
  const semaines = Array.from({ length: 8 }, (_, i) => decaler(cetteSemaine, (i - 7) * 7)).map((d) => {
    const s = liste.filter((a) => a.champs.jour >= d && a.champs.jour < decaler(d, 7)), c = s.filter((a) => a.champs.distanceM != null);
    return { nom: `${d.slice(8)}/${d.slice(5, 7)}`, valeur: c.length ? c.reduce((t, a) => t + a.champs.distanceM!, 0) : null, ici: d === cetteSemaine };
  });
  const fermer = () => { setOuvert(null); if (location.hash !== '#/sport') history.replaceState(null, '', '#/sport'); };

  async function importer(f: File | undefined) {
    if (!f) return;
    setMessage('');
    try {
      if (f.size > 40_000_000) throw new Error('Ce fichier est trop volumineux.');
      const trace = /\.fit$/i.test(f.name) ? await lireFit(await f.arrayBuffer()) : lireGpx(await f.text());
      const deja = trace.debutLe && liste.some((a) => a.champs.debutLe === trace.debutLe);
      if (deja) setMessage('Cette sortie est déjà dans Siloto.');
      else setOuvert({ quoi: 'activite', trace });
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Fichier illisible.'); }
    if (fichier.current) fichier.current.value = '';
  }
  const supprimer = (type: 'activite' | 'velo' | 'entretien', id: string, t: string) => { void saisir(type, id, 'supprimer'); fermer(); setEfface({ type, id, texte: t }); };

  return (
    <main className="page">
      <Entete plein teinte="sport" icone="sport" titre="Sport" actions={<>
        <button type="button" className="bouton principal" onClick={() => setOuvert({ quoi: 'activite' })}><Icone nom="plus" />Ajouter une activité</button>
        <button type="button" className="bouton" onClick={() => fichier.current?.click()}><Icone nom="importer" />Importer un fichier GPX ou FIT</button>
        <input ref={fichier} type="file" accept=".gpx,.fit,application/gpx+xml" aria-label="Fichier GPX ou FIT" hidden onChange={(e) => void importer(e.target.files?.[0])} />
      </>}>
        <div className="effort">
          <div><p>Ce mois-ci</p>
            <p className="chiffre grand">{connuesMois.length ? <>{km(connuesMois.reduce((t, a) => t + a.champs.distanceM!, 0)).replace(' km', '')} <span className="unite">km</span></> : duMois.length ? <>{duMois.length} <span className="unite">{duMois.length > 1 ? 'activités' : 'activité'}</span></> : <span className="attente">À vous de jouer</span>}</p>
            <p>{duMois.length ? `${duMois.length} activité${duMois.length > 1 ? 's' : ''}${temps.length ? `, ${duree(temps.reduce((t, a) => t + a.champs.dureeS!, 0))} d'effort noté` : ''}${connuesMois.length && connuesMois.length < duMois.length ? `, dont ${duMois.length - connuesMois.length} sans distance` : ''}` : 'Aucune activité notée ce mois-ci.'}</p></div>
          {semaines.some((s) => s.valeur) && <div><p>Distance par semaine, depuis huit semaines</p><MiniBarres titre={semaines.filter((s) => s.valeur).map((s) => `semaine du ${s.nom}, ${km(s.valeur!)}`).join(' ; ')} points={semaines} /></div>}
        </div>
      </Entete>
      {message && <p role="status" className="carte alerte">{message}</p>}

      {duMois.length > 0 && <section className="section" aria-label="Par discipline">
        <h2>Par discipline</h2>
        <ul className="disciplines">{SPORTS.map((s) => ({ s, a: duMois.filter((x) => x.champs.sport === s) })).filter((x) => x.a.length).map(({ s, a }) => {
          const connues = a.filter((x) => x.champs.distanceM != null);
          return (
            <li key={s}><span className="tuile"><Icone nom={ICONES_SPORT[s]} taille={24} /></span><strong>{NOMS_SPORT[s]}</strong>
              <span className="chiffre">{connues.length ? km(connues.reduce((t, x) => t + x.champs.distanceM!, 0)) : a.length > 1 ? `${a.length} séances` : 'Une séance'}</span>
              <span className="discret">{a.length > 1 ? `${a.length} activités` : 'Une activité'}</span></li>
          );
        })}</ul>
      </section>}

      <div className="colonnes deux-tiers inverse">
      <section className="section">
        <div className="ligne"><h2>Vos vélos</h2><button type="button" className="bouton" onClick={() => setOuvert({ quoi: 'velo' })}><Icone nom="plus" taille={18} />Ajouter un vélo</button></div>
        {!velos.length && <Vide>Ajoutez un vélo pour suivre son kilométrage et ses entretiens.</Vide>}
        <div className="section">{velos.map((v) => {
          const sorties = liste.filter((a) => a.champs.veloId === v.id), sans = sorties.filter((a) => a.champs.distanceM == null).length;
          const total = (v.champs.departM ?? 0) + sorties.reduce((t, a) => t + (a.champs.distanceM ?? 0), 0);
          return (
            <article className="carte velo" key={v.id} aria-label={v.champs.nom}>
              <button type="button" className="fiche" onClick={() => setOuvert({ quoi: 'velo', fiche: v })}><span className="tuile"><Icone nom="sport" /></span><span><strong>{v.champs.nom}</strong><span className="discret">{total ? km(total) : 'Aucune distance notée'}{sans ? `, ${sans} sortie${sans > 1 ? 's' : ''} sans distance` : ''}{v.champs.departM == null && total ? ', kilométrage de départ non renseigné' : ''}</span></span></button>
              <ul className="section">{entretiens.filter((e) => e.champs.veloId === v.id).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour)).map((e) => (
                <li className="ligne" key={e.id}><div>{e.champs.quoi}<p className="discret">{quand(e.champs.jour)}{e.champs.coutCentimes != null ? `, ${euros(e.champs.coutCentimes)}` : ''}</p></div>
                  <button type="button" className="rond nu" aria-label={`Supprimer l'entretien ${e.champs.quoi}`} onClick={() => supprimer('entretien', e.id, 'Entretien supprimé')}><Icone nom="corbeille" /></button></li>
              ))}</ul>
              <button type="button" className="bouton" onClick={() => setOuvert({ quoi: 'entretien', velo: v })}><Icone nom="outil" />Noter un entretien</button>
            </article>
          );
        })}</div>
      </section>

      <section className="section">
        <h2>Historique</h2>
        {activites && !liste.length && <Vide>Vos activités apparaîtront ici.</Vide>}
        <div className="section sorties">{liste.slice(0, combien).map((a) => (
          <article key={a.id}><button type="button" className="fiche" onClick={() => setOuvert({ quoi: 'activite', fiche: a })}>
            <span className="tuile"><Icone nom={ICONES_SPORT[a.champs.sport]} taille={24} /></span><span><strong>{a.champs.titre || NOMS_SPORT[a.champs.sport]}</strong><span className="discret">{quand(a.champs.jour)}</span><Mesures a={a.champs} /></span></button></article>
        ))}</div>
        {liste.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 40)}>Voir plus</button>}
      </section>
      </div>
      <p><a className="bouton" href="#/corps"><Icone nom="corps" />Corps et sommeil</a></p>

      {ouvert?.quoi === 'activite' && <SaisieActivite fiche={ouvert.fiche} trace={ouvert.trace} velos={velos} fermer={fermer} supprimer={(id) => supprimer('activite', id, 'Activité supprimée')} />}
      {ouvert?.quoi === 'velo' && <SaisieVelo fiche={ouvert.fiche} fermer={() => setOuvert(null)} supprimer={(id) => supprimer('velo', id, 'Vélo supprimé')} />}
      {ouvert?.quoi === 'entretien' && <SaisieEntretien velo={ouvert.velo} fermer={() => setOuvert(null)} />}
      {efface && <Annulable key={efface.id} texte={efface.texte} annuler={() => void saisir(efface.type, efface.id, 'restaurer')} fin={() => setEfface(null)} />}
    </main>
  );
}

function sportDuFichier(t: string | null | undefined): NomSport | '' {
  if (!t) return '';
  if (/mountain|mtb|vtt/i.test(t)) return 'vtt';
  if (/cycl|bik|ride|v[ée]lo/i.test(t)) return 'veloRoute';
  if (/soccer|foot/i.test(t)) return 'football';
  if (/strength|training/i.test(t)) return 'renforcement';
  if (/walk|hik|march|rando/i.test(t)) return 'marche';
  return '';
}

function SaisieActivite({ fiche, trace, velos, fermer, supprimer }: { fiche?: F<Activite>; trace?: Trace; velos: F<Velo>[]; fermer: () => void; supprimer: (id: string) => void }) {
  const a = fiche?.champs;
  const [sport, setSport] = useState<NomSport | ''>(a?.sport ?? sportDuFichier(trace?.sport));
  const distance = a?.distanceM ?? trace?.distanceM, temps = a?.dureeS ?? trace?.dureeS, montee = a?.deniveleM ?? trace?.deniveleM;
  const { envoi, erreur } = useEnvoi(async (d) => {
    const dist = nombre(d, 'distance'), h = nombre(d, 'heures'), m = nombre(d, 'minutes'), den = nombre(d, 'denivele');
    const minutesAvant = temps == null ? null : Math.floor(temps / 60), minutesIci = h === null && m === null ? null : (h ?? 0) * 60 + (m ?? 0);
    await saisir('activite', fiche?.id ?? crypto.randomUUID(), 'modifier', {
      sport, jour: d.get('jour'), titre: texte(d, 'titre'), note: texte(d, 'note'),
      // Une valeur affichée arrondie et laissée telle quelle garde sa précision d'origine.
      distanceM: dist === null ? null : distance != null && dist === Math.round(distance / 10) / 100 ? distance : Math.round(dist * 1000),
      dureeS: minutesIci === minutesAvant ? (temps ?? null) : minutesIci === null ? null : Math.round(minutesIci * 60),
      deniveleM: den === null ? null : Math.round(den),
      veloId: sport && aVelo(sport) ? texte(d, 'velo') : null,
      ...(fiche ? {} : { debutLe: trace?.debutLe ?? null, creeLe: new Date().toISOString() }),
    });
  }, fermer);
  return (
    <Boite titre={fiche ? 'Activité' : trace ? 'Sortie importée' : 'Nouvelle activité'} fermer={fermer}>
      <form onSubmit={envoi}>
        {trace && <p className="discret">Vérifiez avant d'enregistrer. Avec un fichier GPX, la durée comprend les pauses et la montée est estimée. Le tracé du parcours n'est pas conservé.</p>}
        <label>Sport<select name="sport" required value={sport} onChange={(e) => setSport(e.target.value as NomSport)}><option value="" disabled>Choisir</option>{SPORTS.map((s) => <option key={s} value={s}>{NOMS_SPORT[s]}</option>)}</select></label>
        <label>Date<input name="jour" type="date" required defaultValue={a?.jour ?? jourDe(trace?.debutLe ? new Date(trace.debutLe) : new Date())} /></label>
        <p className="discret">Tout le reste est facultatif.</p>
        <div className="deux">
          <label>Distance (km)<input name="distance" inputMode="decimal" defaultValue={distance == null ? '' : String(Math.round(distance / 10) / 100).replace('.', ',')} /></label>
          <label>Montée (m)<input name="denivele" inputMode="numeric" defaultValue={montee ?? ''} /></label>
          <label>Heures<input name="heures" inputMode="numeric" defaultValue={temps == null ? '' : Math.floor(temps / 3600)} /></label>
          <label>Minutes<input name="minutes" inputMode="numeric" defaultValue={temps == null ? '' : Math.floor((temps % 3600) / 60)} /></label>
        </div>
        {sport && aVelo(sport) && velos.length > 0 && <label>Vélo<select name="velo" defaultValue={a?.veloId ?? (!fiche && velos.length === 1 ? velos[0]!.id : '')}><option value="">Non renseigné</option>{velos.map((v) => <option key={v.id} value={v.id}>{v.champs.nom}</option>)}</select></label>}
        <label>Titre<input name="titre" maxLength={200} defaultValue={a?.titre ?? trace?.nom ?? ''} /></label>
        <label>Note<textarea name="note" rows={3} maxLength={20000} defaultValue={a?.note ?? ''} /></label>
        {erreur}
        <div className="actions"><button className="bouton principal">Enregistrer</button>{fiche && <button type="button" className="bouton" onClick={() => supprimer(fiche.id)}><Icone nom="corbeille" />Supprimer</button>}</div>
      </form>
    </Boite>
  );
}

function SaisieVelo({ fiche, fermer, supprimer }: { fiche?: F<Velo>; fermer: () => void; supprimer: (id: string) => void }) {
  const { envoi, erreur } = useEnvoi(async (d) => {
    const depart = nombre(d, 'depart');
    await saisir('velo', fiche?.id ?? crypto.randomUUID(), 'modifier', { nom: texte(d, 'nom'), departM: depart === null ? null : Math.round(depart * 1000), ...(fiche ? {} : { creeLe: new Date().toISOString() }) });
  }, fermer);
  return (
    <Boite titre={fiche ? 'Vélo' : 'Nouveau vélo'} fermer={fermer}>
      <form onSubmit={envoi}>
        <label>Nom du vélo<input name="nom" required maxLength={100} defaultValue={fiche?.champs.nom} /></label>
        <label>Kilomètres déjà parcourus avant Siloto<input name="depart" inputMode="decimal" defaultValue={fiche?.champs.departM == null ? '' : String(fiche.champs.departM / 1000).replace('.', ',')} /></label>
        <p className="discret">Facultatif. Les sorties liées à ce vélo s'ajoutent ensuite.</p>
        {erreur}
        <div className="actions"><button className="bouton principal">Enregistrer</button>{fiche && <button type="button" className="bouton" onClick={() => supprimer(fiche.id)}><Icone nom="corbeille" />Supprimer</button>}</div>
      </form>
    </Boite>
  );
}

function SaisieEntretien({ velo, fermer }: { velo: F<Velo>; fermer: () => void }) {
  const { envoi, erreur } = useEnvoi(async (d) => {
    const cout = nombre(d, 'cout');
    await saisir('entretien', crypto.randomUUID(), 'modifier', { veloId: velo.id, jour: d.get('jour'), quoi: texte(d, 'quoi'), coutCentimes: cout === null ? null : Math.round(cout * 100), creeLe: new Date().toISOString() });
  }, fermer);
  return (
    <Boite titre={`Entretien, ${velo.champs.nom}`} fermer={fermer}>
      <form onSubmit={envoi}>
        <label>Intervention<input name="quoi" required maxLength={200} placeholder="Chaîne, freins, pneus" /></label>
        <label>Date<input name="jour" type="date" required defaultValue={jourDe(new Date())} /></label>
        <label>Coût en euros<input name="cout" inputMode="decimal" /></label>
        <p className="discret">Le coût est facultatif.</p>
        {erreur}
        <button className="bouton principal">Enregistrer</button>
      </form>
    </Boite>
  );
}
