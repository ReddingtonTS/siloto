import { useRef, useState, type FormEvent } from 'react';
import { dateDe, jourDe } from '../../partage/salat.ts';
import { SPORTS, type Activite, type Entretien, type Sport as NomSport, type Velo } from '../../partage/types-fiches.ts';
import type { Fiche } from '../base-locale.ts';
import { Annulable, Boite } from '../composants.tsx';
import { saisir, useFiches } from '../etat.ts';
import { lireGpx, type Trace } from '../gpx.ts';
import { Icone } from '../icones.tsx';

export const NOMS_SPORT: Record<NomSport, string> = { veloRoute: 'Vélo de route', vtt: 'VTT', marche: 'Marche', football: 'Football', renforcement: 'Renforcement' };
const aVelo = (s: NomSport) => s === 'veloRoute' || s === 'vtt';
export const km = (m: number) => `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`;
const duree = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : `${Math.round(s / 60)} min`);
const euros = (c: number) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const quand = (j: string) => dateDe(j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });

/** Vide : non renseigné. Illisible : refusé, jamais remplacé par zéro. */
function nombre(d: FormData, k: string): number | null {
  const t = String(d.get(k) ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d+)?$/.test(t)) throw new Error('Un nombre est mal écrit. Exemple attendu : 42,5');
  return Number(t);
}
const texte = (d: FormData, k: string) => String(d.get(k) ?? '').trim() || null;

type F<T> = Omit<Fiche, 'champs'> & { champs: T };
export const visibles = <T,>(f: Fiche[] | undefined) => (f ?? []).filter((x) => !x.supprimee) as unknown as F<T>[];
export const recentes = (a: F<Activite>[]) => [...a].sort((x, y) => y.champs.jour.localeCompare(x.champs.jour) || y.champs.creeLe.localeCompare(x.champs.creeLe));

export function details(a: Activite): string {
  const t = [
    a.distanceM != null && km(a.distanceM), a.dureeS != null && duree(a.dureeS), a.deniveleM != null && `${a.deniveleM} m de montée`,
    aVelo(a.sport) && a.distanceM && a.dureeS && `${((a.distanceM / a.dureeS) * 3.6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km/h de moyenne`,
  ].filter(Boolean);
  return t.length ? t.join(', ') : 'Distance et durée non renseignées';
}

type Ouvert = { quoi: 'activite'; fiche?: F<Activite>; trace?: Trace } | { quoi: 'velo'; fiche?: F<Velo> } | { quoi: 'entretien'; velo: F<Velo> };

export function Sport() {
  const activites = useFiches('activite');
  const velos = visibles<Velo>(useFiches('velo'));
  const entretiens = visibles<Entretien>(useFiches('entretien'));
  const [ouvert, setOuvert] = useState<Ouvert | null>(null);
  const [efface, setEfface] = useState<{ type: 'activite' | 'velo' | 'entretien'; id: string; texte: string } | null>(null);
  const [message, setMessage] = useState('');
  const [combien, setCombien] = useState(20);
  const fichier = useRef<HTMLInputElement>(null);

  const liste = recentes(visibles<Activite>(activites));
  const mois = jourDe(new Date()).slice(0, 7);
  const duMois = liste.filter((a) => a.champs.jour.startsWith(mois));

  async function importer(f: File | undefined) {
    if (!f) return;
    setMessage('');
    try {
      if (f.size > 40_000_000) throw new Error('Ce fichier est trop volumineux.');
      const trace = lireGpx(await f.text());
      const deja = trace.debutLe && liste.some((a) => a.champs.debutLe === trace.debutLe);
      if (deja) setMessage('Cette sortie est déjà dans Siloto.');
      else setOuvert({ quoi: 'activite', trace });
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Fichier illisible.'); }
    if (fichier.current) fichier.current.value = '';
  }
  const supprimer = (type: 'activite' | 'velo' | 'entretien', id: string, t: string) => { void saisir(type, id, 'supprimer'); setOuvert(null); setEfface({ type, id, texte: t }); };

  return (
    <main className="page">
      <div className="tete"><h1>Sport</h1></div>
      <div className="actions">
        <button type="button" className="bouton principal" onClick={() => setOuvert({ quoi: 'activite' })}><Icone nom="plus" />Ajouter une activité</button>
        <button type="button" className="bouton" onClick={() => fichier.current?.click()}>Importer un GPX</button>
        <input ref={fichier} type="file" accept=".gpx,application/gpx+xml" aria-label="Fichier GPX" hidden onChange={(e) => void importer(e.target.files?.[0])} />
      </div>
      {message && <p role="status" className="alerte">{message}</p>}

      <section className="section">
        <h2>Ce mois-ci</h2>
        {activites && !duMois.length && <p className="discret">Aucune activité notée ce mois-ci.</p>}
        <div className="grille">{SPORTS.map((s) => ({ s, a: duMois.filter((x) => x.champs.sport === s) })).filter((x) => x.a.length).map(({ s, a }) => {
          const connues = a.filter((x) => x.champs.distanceM != null), sans = a.length - connues.length;
          return (
            <div className="carte" key={s}><p>{NOMS_SPORT[s]}</p>
              <p className="chiffre">{connues.length ? km(connues.reduce((t, x) => t + x.champs.distanceM!, 0)) : a.length > 1 ? `${a.length} séances` : 'Une séance'}</p>
              <p className="discret">{a.length > 1 ? `${a.length} activités` : 'Une activité'}{connues.length && sans ? `, dont ${sans} sans distance` : ''}</p></div>
          );
        })}</div>
      </section>

      <section className="section">
        <div className="ligne"><h2>Vos vélos</h2><button type="button" className="bouton" onClick={() => setOuvert({ quoi: 'velo' })}>Ajouter un vélo</button></div>
        <div className="grille">{velos.map((v) => {
          const sorties = liste.filter((a) => a.champs.veloId === v.id), sans = sorties.filter((a) => a.champs.distanceM == null).length;
          const total = (v.champs.departM ?? 0) + sorties.reduce((t, a) => t + (a.champs.distanceM ?? 0), 0);
          return (
            <article className="carte" key={v.id} aria-label={v.champs.nom}>
              <button type="button" className="fiche" onClick={() => setOuvert({ quoi: 'velo', fiche: v })}><span className="tuile"><Icone nom="sport" /></span><span><strong>{v.champs.nom}</strong><span className="discret">{total ? km(total) : 'Aucune distance notée'}{sans ? `, ${sans} sortie${sans > 1 ? 's' : ''} sans distance` : ''}{v.champs.departM == null && total ? ', kilométrage de départ non renseigné' : ''}</span></span></button>
              <ul className="section">{entretiens.filter((e) => e.champs.veloId === v.id).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour)).map((e) => (
                <li className="ligne" key={e.id}><div>{e.champs.quoi}<p className="discret">{quand(e.champs.jour)}{e.champs.coutCentimes != null ? `, ${euros(e.champs.coutCentimes)}` : ''}</p></div>
                  <button type="button" className="rond" aria-label={`Supprimer l'entretien ${e.champs.quoi}`} onClick={() => supprimer('entretien', e.id, 'Entretien supprimé')}><Icone nom="corbeille" /></button></li>
              ))}</ul>
              <button type="button" className="bouton" onClick={() => setOuvert({ quoi: 'entretien', velo: v })}><Icone nom="outil" />Noter un entretien</button>
            </article>
          );
        })}</div>
      </section>

      <section className="section">
        <h2>Historique</h2>
        {activites && !liste.length && <div className="carte vide"><span className="tuile"><Icone nom="sport" /></span><p>Vos activités apparaîtront ici.</p></div>}
        <div className="grille">{liste.slice(0, combien).map((a) => (
          <article className="carte" key={a.id}><button type="button" className="fiche" onClick={() => setOuvert({ quoi: 'activite', fiche: a })}>
            <span className="tuile"><Icone nom="sport" /></span><span><strong>{a.champs.titre || NOMS_SPORT[a.champs.sport]}</strong><span className="discret">{quand(a.champs.jour)}<br />{details(a.champs)}</span></span></button></article>
        ))}</div>
        {liste.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 40)}>Voir plus</button>}
      </section>

      {ouvert?.quoi === 'activite' && <SaisieActivite fiche={ouvert.fiche} trace={ouvert.trace} velos={velos} fermer={() => setOuvert(null)} supprimer={(id) => supprimer('activite', id, 'Activité supprimée')} />}
      {ouvert?.quoi === 'velo' && <SaisieVelo fiche={ouvert.fiche} fermer={() => setOuvert(null)} supprimer={(id) => supprimer('velo', id, 'Vélo supprimé')} />}
      {ouvert?.quoi === 'entretien' && <SaisieEntretien velo={ouvert.velo} fermer={() => setOuvert(null)} />}
      {efface && <Annulable key={efface.id} texte={efface.texte} annuler={() => void saisir(efface.type, efface.id, 'restaurer')} fin={() => setEfface(null)} />}
    </main>
  );
}

/** Envoi commun : enregistre, ferme, ou explique ce qui bloque. */
function useEnvoi(faire: (d: FormData) => Promise<void>, fermer: () => void) {
  const [erreur, setErreur] = useState('');
  const envoi = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    void (async () => {
      try { await faire(d); fermer(); } catch (x) { setErreur(x instanceof Error && x.message.startsWith('Un nombre') ? x.message : 'Une valeur est invalide. Vérifiez les nombres et la date.'); }
    })();
  };
  return { envoi, erreur: erreur && <p role="alert" className="alerte">{erreur}</p> };
}

function sportDuFichier(t: string | null | undefined): NomSport | '' {
  if (!t) return '';
  if (/mountain|mtb|vtt/i.test(t)) return 'vtt';
  if (/cycl|bik|ride|v[ée]lo/i.test(t)) return 'veloRoute';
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
        {trace && <p className="discret">Vérifiez avant d'enregistrer. La durée comprend les pauses et la montée est estimée. Le tracé du parcours n'est pas conservé.</p>}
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
