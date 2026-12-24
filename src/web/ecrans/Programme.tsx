import { useState } from 'react';
import type { Toutes } from '../../partage/agenda.ts';
import { idReglement } from '../../partage/finances.ts';
import { avancement, programme, type Etat, type Prevu } from '../../partage/programme.ts';
import { Boite, ErreurSaisie, nombre, useEnvoi } from '../composants.tsx';
import { changer } from '../etat.ts';
import { marquer } from '../famille.ts';
import { Icone, type NomIcone } from '../icones.tsx';
import { iconeDe } from '../modules.ts';
import { ICONES_SPORT } from './Sport.tsx';

const ETATS: Record<Etat, string> = { aFaire: 'À faire', enCours: 'En cours', realise: 'Réalisé' };
const GENRES: Partial<Record<string, NomIcone>> = { sport: 'course', coran: 'livre', priere: 'dome', famille: 'proches', couple: 'proches', foyer: 'accueil', rendezVous: 'heure' };
const icone = (p: Prevu): NomIcone => (p.sport ? ICONES_SPORT[p.sport] : p.genre ? GENRES[p.genre] ?? 'calendrier' : iconeDe(p));

/** Enregistre au bon endroit : l'habitude, la tâche ou l'étape garde sa propre coche, l'événement a un suivi par jour, et une prise de nouvelles rejoint aussi l'historique du proche. */
function noter(p: Prevu, jour: string, fait: boolean, quantite?: number | null) {
  if (p.contact) return marquer(p.id, p.contact, jour, fait);
  if (p.type === 'habitude') return changer('pointage', idReglement(p.id, jour), () => ({ habitudeId: p.id, jour, fait }));
  if (p.type === 'evenement') return changer('suivi', idReglement(p.id, jour), () => ({ evenementId: p.id, jour, fait, quantite: quantite ?? null }));
  return changer(p.type, p.id, () => ({ faite: fait }));
}

function Avancee({ p, jour, fermer }: { p: Prevu; jour: string; fermer: () => void }) {
  const { envoi, erreur } = useEnvoi(async (d) => {
    const n = nombre(d, 'quantite');
    if (n !== null && n > 100_000) throw new ErreurSaisie('Ce nombre est trop grand.');
    await noter(p, jour, false, n);
  }, fermer);
  const v = p.vise!;
  return (
    <Boite titre={p.titre} fermer={fermer}>
      <form onSubmit={envoi}>
        <label>Déjà fait{v.unite ? `, en ${v.unite}` : ''}<input name="quantite" inputMode="decimal" autoComplete="off" defaultValue={p.fait === null ? '' : String(p.fait).replace('.', ',')} /></label>
        <p className="discret">Prévu : {avancement({ ...p, fait: null })}. Laissez vide pour ne rien indiquer.</p>
        {erreur}
        <div className="actions"><button className="bouton principal">Enregistrer</button><button type="button" className="bouton" onClick={() => void noter(p, jour, false, v.quantite).then(fermer)}>Tout est fait</button></div>
      </form>
    </Boite>
  );
}

export function Programme({ t, jour }: { t: Toutes; jour: string }) {
  const lignes = programme(t, jour), [ouvert, setOuvert] = useState<Prevu | null>(null);
  return (
    <section className="verriere programme" aria-label="Programme du jour">
      <h2><a href="#/calendrier"><Icone nom="calendrier" taille={28} />Programme du jour<Icone nom="apres" taille={24} /></a></h2>
      {!lignes.length ? <div className="programme-vide"><p>Rien de prévu aujourd'hui.</p><a className="etat-prevu" href="#/calendrier/nouveau">Prévoir une activité</a></div> : (
        <ul>{lignes.map((p) => {
          const mots = [p.heure?.replace(':', ' h '), avancement(p), p.detail].filter(Boolean).join(' · ');
          return (
            <li key={p.type + p.id} className={p.etat ?? undefined}>
              <a href={`#/${p.page}`}><Icone nom={icone(p)} taille={30} /><span><strong>{p.titre}</strong><span>{mots}</span>{p.vise && p.fait !== null && <progress max={p.vise.quantite} value={Math.min(p.fait, p.vise.quantite)} aria-label={avancement(p)} />}</span></a>
              {p.etat && (p.source === 'main'
                ? <button type="button" className="etat-prevu" aria-label={`${p.titre}, ${ETATS[p.etat].toLowerCase()}`} onClick={() => (p.vise ? setOuvert(p) : void noter(p, jour, p.etat !== 'realise'))}>{p.etat === 'realise' && <Icone nom="coche" taille={16} />}{ETATS[p.etat]}</button>
                : <span className="etat-prevu fixe">{p.etat === 'realise' && <Icone nom="coche" taille={16} />}{ETATS[p.etat]}</span>)}
            </li>
          );
        })}</ul>
      )}
      {ouvert && <Avancee p={ouvert} jour={jour} fermer={() => setOuvert(null)} />}
    </section>
  );
}
