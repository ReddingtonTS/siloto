import { useEffect, useState } from 'react';
import { jourDe } from '../../../partage/salat.ts';
import { echeances, estVelo, kilometrage, velosPour } from '../../../partage/sport.ts';
import type { Discipline } from '../../../partage/types-fiches.ts';
import { Boite, montrer } from '../../composants.tsx';
import { AUCUN, ChoixVelo, NOMS_CHOIX, PROPOSEES, veloDepart } from './Activites.tsx';
import { duree, km, nomActivite, NOMS_SPORT, pluriel, quand, type Donnees } from './commun.tsx';
import { doublonDansLot, enregistrerSorties, lireSorties, type Lue } from './fichiers.ts';

interface Choix { /** `null` : pas encore décidé par la personne. */ garder: boolean | null; sport: Discipline | ''; velo: string; jour: string }

/** Le récapitulatif d'un import. Rien n'est enregistré avant la validation, et rien n'est deviné : ni la date, ni le vélo. */
export function Import({ fichiers, d, fermer, fini }: { fichiers: File[]; d: Donnees; fermer: () => void; fini: (texte: string) => void }) {
  const [lu, setLu] = useState<Awaited<ReturnType<typeof lireSorties>> | null>(null), [choix, setChoix] = useState<Record<string, Choix>>({}), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  useEffect(() => {
    let ici = true;
    void lireSorties(fichiers).then((r) => {
      if (!ici) return;
      setChoix(Object.fromEntries(r.lues.map((l) => [l.cle, { garder: null, sport: l.discipline, velo: veloDepart(d.velos, l.discipline), jour: l.jour ?? '' }])));
      setLu(r);
    });
    return () => { ici = false; };
    // Les vélos connus à l'ouverture suffisent : la boîte se ferme avant tout autre écran.
  }, [fichiers]);
  if (!lu) return <Boite titre="Importer des sorties" fermer={fermer}><p role="status">Lecture des fichiers.</p></Boite>;

  const lignes = lu.lues.map((l, i) => {
    const c = choix[l.cle]!, vue: Lue = { ...l, discipline: c.sport, jour: c.jour || null };
    const avant = lu.lues.slice(0, i).filter((x) => choix[x.cle]!.garder !== false).map((x) => ({ ...x, discipline: choix[x.cle]!.sport, jour: choix[x.cle]!.jour || null }));
    const double = doublonDansLot(vue, avant, d.activites);
    return { l, c, double, prise: double?.certain ? false : c.garder ?? !double };
  });
  const changer = (cle: string, x: Partial<Choix>) => { setErreur(''); setChoix((t) => ({ ...t, [cle]: { ...t[cle]!, ...x } })); };
  const sportChange = (s: Discipline, velo: string): Partial<Choix> => ({ sport: s, velo: estVelo(s) && velosPour(d.velos, s).some((v) => v.id === velo) ? velo : veloDepart(d.velos, s) });
  const prises = lignes.filter((x) => x.prise), doubles = lignes.filter((x) => x.double).length, aujourdhui = jourDe(new Date());
  const manque = prises.filter(({ c }) => !c.sport || !c.jour || (estVelo(c.sport) && !c.velo)).length;
  const connues = prises.filter((x) => x.l.distanceM != null);
  // Un entretien déjà noté plus tard que ces sorties : son kilométrage a été saisi sans elles.
  const avantEntretien = d.velos.filter((v) => prises.some(({ c }) => c.velo === v.id && d.entretiens.some((e) => e.champs.veloId === v.id && e.champs.planId && e.champs.compteurM != null && e.champs.jour >= c.jour)));

  async function valider() {
    if (manque) return setErreur(`Il manque une information sur ${pluriel(manque, 'sortie')} : date, activité ou vélo.`);
    setOccupe(true);
    try {
      const l = prises.map(({ l: lue, c }) => ({ lue, jour: c.jour, sport: c.sport as Discipline, veloId: estVelo(c.sport as Discipline) && c.velo !== AUCUN ? c.velo : null }));
      const ecartes = await enregistrerSorties(l, new Date().toISOString());
      fini(`${pluriel(l.length, 'sortie importée', 'sorties importées')}.${ecartes ? ` ${pluriel(ecartes, 'fichier d’origine n’a pas été gardé', 'fichiers d’origine n’ont pas été gardés')}, faute de place ; la date, la distance et la durée le sont.` : ''}`);
    } catch { setErreur('L’import n’a pas abouti. Rien n’a été enregistré.'); setOccupe(false); }
  }
  const pourToutes = (v: string) => { const velo = d.velos.find((x) => x.id === v); if (velo?.champs.genre) for (const { l, c } of lignes) if (!c.sport || estVelo(c.sport)) changer(l.cle, { sport: velo.champs.genre, velo: v }); };
  return (
    <Boite titre="Importer des sorties" fermer={fermer}>
      <div className="section import-s">
        <p role="status"><strong>{pluriel(lu.lues.length, 'sortie détectée', 'sorties détectées')}</strong>{doubles ? `, ${pluriel(doubles, 'doublon possible', 'doublons possibles')}` : ''}. Rien n’est encore enregistré.</p>
        {lu.refus.map((r) => <p key={r.nom} className="alerte">{r.nom} : {r.raison}</p>)}
        {lu.lues.length > 1 && d.velos.some((v) => v.champs.genre) && <label>Même vélo pour toutes les sorties à vélo<select value="" onChange={(e) => pourToutes(e.target.value)}><option value="">Choisir sortie par sortie</option>{d.velos.filter((v) => v.champs.genre).map((v) => <option key={v.id} value={v.id}>{v.champs.nom}</option>)}</select></label>}
        <ul className="lot-s">{lignes.map(({ l, c, double, prise }) => { const nom = l.nom ?? l.nomFichier; return (
          <li key={l.cle} aria-label={nom} className={prise ? undefined : 'ecartee'}>
            <label className="case"><input type="checkbox" checked={prise} disabled={!!double?.certain} onChange={(e) => changer(l.cle, { garder: e.target.checked })} /><strong>{nom}</strong></label>
            <p>{l.jour ? quand(l.jour) : 'Date absente du fichier'}{l.jour && l.heure ? ` à ${l.heure.replace(':', ' h ')}` : ''}, {l.distanceM != null ? km(l.distanceM) : 'distance non renseignée'}, {l.dureeS != null ? duree(l.dureeS) : 'durée non renseignée'}{l.deniveleM != null ? `, ${l.deniveleM} m de dénivelé` : ''}</p>
            {double && <p className="alerte">{double.certain ? 'Déjà dans Siloto' : 'Semble déjà présente'} : {nomActivite(double.activite.champs)}, {quand(double.activite.champs.jour)}{double.activite.champs.distanceM != null ? `, ${km(double.activite.champs.distanceM)}` : ''}{double.activite.champs.dureeS != null ? `, ${duree(double.activite.champs.dureeS)}` : ''}. {double.certain ? 'Elle ne sera pas ajoutée une seconde fois.' : 'Cochez-la seulement si c’est une autre sortie.'}</p>}
            {prise && <div className="deux">
              {!l.jour && <label>Date de la sortie<input type="date" required max={aujourdhui} value={c.jour} onChange={(e) => changer(l.cle, { jour: e.target.value })} /></label>}
              <label>Activité<select value={c.sport} onChange={(e) => changer(l.cle, sportChange(e.target.value as Discipline, c.velo))}><option value="" disabled>Choisir</option>{[...PROPOSEES.filter((s) => s !== 'autre' || l.nom), ...(l.discipline === 'marche' ? ['marche' as const] : [])].map((s) => <option key={s} value={s}>{s === 'marche' ? NOMS_SPORT.marche : NOMS_CHOIX[s]}</option>)}</select></label>
              {estVelo(c.sport) && velosPour(d.velos, c.sport).length > 0 && <ChoixVelo sport={c.sport} velos={d.velos} valeur={c.velo} changer={(velo) => changer(l.cle, { velo })} />}
            </div>}
          </li>); })}</ul>
        {prises.length > 0 && <ul className="apres-s" aria-label="Kilométrage après l’import">{d.velos.map((v) => { const plus = connues.filter((x) => x.c.velo === v.id).reduce((t, x) => t + x.l.distanceM!, 0), avant = kilometrage(v, d.activites).totalM ?? 0; if (!plus) return null; const e = echeances(v, d.plans, d.entretiens, avant + plus)[0]; return <li key={v.id}><strong>{v.champs.nom}</strong> : {km(avant)} puis {km(avant + plus)}{e?.resteM != null ? (e.resteM >= 0 ? `, entretien dans ${km(e.resteM)}` : ', entretien à prévoir') : ''}</li>; })}</ul>}
        {avantEntretien.length > 0 && <p className="discret">{avantEntretien.map((v) => v.champs.nom).join(', ')} : certaines sorties sont antérieures à un entretien déjà noté. Leurs kilomètres s’ajoutent au compteur. Si le kilométrage noté à cet entretien ne les comptait pas, corrigez-le dans la fiche du vélo.</p>}
        {lu.lues.length > 0 && <p className="discret">Avec un fichier GPX, la durée comprend les pauses et le dénivelé est estimé.</p>}
        {erreur && <p ref={montrer} role="alert" className="alerte">{erreur}</p>}
        <div className="actions">{lu.lues.length > 0 && <button type="button" className="bouton principal" disabled={!prises.length || occupe} onClick={() => void valider()}>{prises.length ? `Importer ${pluriel(prises.length, 'sortie')}` : 'Aucune sortie à importer'}</button>}<button type="button" className="bouton" onClick={fermer}>{lu.lues.length ? 'Ne rien importer' : 'Fermer'}</button></div>
      </div>
    </Boite>
  );
}
