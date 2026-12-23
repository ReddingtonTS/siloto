import { useState } from 'react';
import { joursEntre } from '../../partage/agenda.ts';
import { dateDe, idJour, jourDe } from '../../partage/salat.ts';
import type { Mesure } from '../../partage/types-fiches.ts';
import { Annulable, Boite, ErreurSaisie, nombre, useEnvoi, visibles, type F } from '../composants.tsx';
import { Vide } from '../decor.tsx';
import { saisir, useFiches } from '../etat.ts';
import { jourLong } from '../formulaire.tsx';
import { Courbe } from '../graphiques.tsx';
import { Icone } from '../icones.tsx';

export const kilos = (g: number) => `${(g / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kg`;

/**
 * Suivi du poids, dans Sport. Une fiche `mesure` par jour. Seul le poids se lit et s'écrit ici : le sommeil et les mensurations
 * d'une ancienne fiche restent en base, intacts, et se récupèrent par l'archive des Réglages.
 */
export function Poids() {
  const fiches = useFiches('mesure');
  const pesees = visibles<Mesure>(fiches).filter((m) => m.champs.poidsG != null).sort((a, b) => b.champs.jour.localeCompare(a.champs.jour));
  const [combien, setCombien] = useState(5), [ouvert, setOuvert] = useState<{ fiche?: F<Mesure> } | null>(null), [retire, setRetire] = useState<F<Mesure> | null>(null);
  const suite = [...pesees].reverse(), premier = suite[0]?.champs, dernier = pesees[0]?.champs;
  const noter = (id: string, jour: string, poidsG: number | null) => saisir('mesure', id, 'modifier', { jour, poidsG });
  return (
    <section className="section" aria-label="Suivi du poids">
      <div className="ligne"><h2>Suivi du poids</h2><button type="button" className="bouton" aria-label="Ajouter une mesure" onClick={() => setOuvert({})}><Icone nom="plus" taille={18} />Ajouter</button></div>
      {fiches && !pesees.length && <Vide>Aucun poids noté pour le moment.</Vide>}
      {premier && dernier && <div className="colonnes moities">
        <div className="carte">{pesees.length > 1
          ? <Courbe titre="Évolution" dire={kilos} points={suite.map(({ champs: c }) => ({ nom: dateDe(c.jour).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' }), valeur: c.poidsG!, x: joursEntre(premier.jour, c.jour) / joursEntre(premier.jour, dernier.jour) }))} />
          : <><p className="chiffre">{kilos(dernier.poidsG!)}</p><p className="discret">Le graphique apparaîtra à partir de deux mesures.</p></>}</div>
        <div className="section">
          <ul className="carte" aria-label="Poids notés">{pesees.slice(0, combien).map((m) => <li key={m.id}><button type="button" className="fiche" onClick={() => setOuvert({ fiche: m })}><span className="tuile"><Icone nom="poids" /></span><span><strong>{kilos(m.champs.poidsG!)}</strong><span className="discret">{jourLong(m.champs.jour)}</span></span></button></li>)}</ul>
          {pesees.length > combien && <button type="button" className="bouton" onClick={() => setCombien(combien + 20)}>Voir plus de poids</button>}
        </div>
      </div>}
      {ouvert && <SaisiePoids {...ouvert} pesees={pesees} noter={noter} fermer={() => setOuvert(null)} retirer={(m) => { void noter(m.id, m.champs.jour, null); setOuvert(null); setRetire(m); }} />}
      {retire && <Annulable key={retire.id} texte="Poids retiré" annuler={() => void noter(retire.id, retire.champs.jour, retire.champs.poidsG!)} fin={() => setRetire(null)} />}
    </section>
  );
}

function SaisiePoids({ fiche, pesees, noter, fermer, retirer }: { fiche?: F<Mesure>; pesees: F<Mesure>[]; noter: (id: string, jour: string, poidsG: number) => Promise<void>; fermer: () => void; retirer: (m: F<Mesure>) => void }) {
  const aujourdhui = jourDe(new Date()), [jour, setJour] = useState(fiche?.champs.jour ?? aujourdhui);
  const deja = fiche ? undefined : pesees.find((m) => m.champs.jour === jour);
  const { envoi, erreur } = useEnvoi(async (d) => {
    const kg = nombre(d, 'poids');
    if (kg === null || kg < 1 || kg > 500) throw new ErreurSaisie('Indiquez un poids entre 1 et 500 kg.');
    await noter((fiche ?? deja)?.id ?? idJour(jour, 4), jour, Math.round(kg * 1000));
  }, fermer);
  return (
    <Boite titre={fiche ? `Poids, ${jourLong(jour)}` : 'Nouvelle mesure'} fermer={fermer}>
      <form onSubmit={envoi}>
        {!fiche && <label>Date<input name="jour" type="date" required max={aujourdhui} value={jour} onChange={(e) => setJour(e.target.value)} /></label>}
        <label>Poids en kg<input name="poids" inputMode="decimal" required autoComplete="off" defaultValue={fiche ? String(fiche.champs.poidsG! / 1000).replace('.', ',') : ''} /></label>
        {deja && <p className="discret" role="status">Déjà noté ce jour : {kilos(deja.champs.poidsG!)}. Enregistrer le remplacera.</p>}
        {erreur}
        <div className="actions"><button className="bouton principal">Enregistrer</button>{fiche && <button type="button" className="bouton" onClick={() => retirer(fiche)}><Icone nom="corbeille" />Retirer ce poids</button>}</div>
      </form>
    </Boite>
  );
}
