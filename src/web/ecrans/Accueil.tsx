import { useSyncExternalStore } from 'react';
import { de } from '../../partage/agenda.ts';
import { dateDe, dateHegirienne, horaires, idJour, jourDe, prochaine } from '../../partage/salat.ts';
import { PRIERES, type Priere } from '../../partage/types-fiches.ts';
import { useMaintenant } from '../composants.tsx';
import { ArcJour, Logo, momentDe, Paysage } from '../decor.tsx';
import { SANS_COMPTE, useToutes } from '../etat.ts';
import { PROTEGEE } from '../mode.ts';
import { MENU } from '../modules.ts';
import { Icone } from '../icones.tsx';
import { EtatAppareil } from '../sans-compte/Copie.tsx';
import { EtatSynchro, Notifications } from './Notifications.tsx';
import { Programme } from './Programme.tsx';
import { delai, heure, NOMS, useReglagePriere } from './Salat.tsx';

const grandEcran = matchMedia('(min-width: 720px)');
const surLargeur = (f: () => void) => (grandEcran.addEventListener('change', f), () => grandEcran.removeEventListener('change', f));

const ACCES = ['religion', 'sport', 'finances', 'salat'].flatMap((p) => MENU.find((m) => m.page === p) ?? []);

/** Dans cet ordre : le jour, les prières, le programme, quatre accès rapides. Le reste vit dans le menu. */
export function Accueil({ nom }: { nom: string }) {
  const t = useToutes(), maintenant = useMaintenant(), { reglage, pret } = useReglagePriere();
  const etendu = useSyncExternalStore(surLargeur, () => grandEcran.matches);
  const aujourdhui = jourDe(maintenant), heures = maintenant.getHours();
  const p = reglage && prochaine(reglage, maintenant), h = reglage && horaires(reglage, aujourdhui), suivi = t && de<Priere>(t, 'priere').find((x) => x.id === idJour(aujourdhui))?.champs;
  return (
    <main className="page accueil">
      <h1 className="hors-vue">{heures >= 18 || heures < 4 ? 'Bonsoir' : 'Bonjour'} {nom}</h1>
      <header className="ciel">
        <Paysage moment={momentDe(maintenant, reglage)} />
        <a className="rond nu bouton-menu" href="#/plus" aria-label="Menu"><Icone nom="tiroir" taille={28} /></a>
        <Notifications t={t} aujourdhui={aujourdhui} />
        <div className="dates">
          <p className="date"><Icone nom="calendrier" taille={26} /><span>{dateDe(aujourdhui).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/ (?=\d)/g, '\u00a0')}</span></p>
          <p className="hegire"><Icone nom="lune" taille={20} /><span>{dateHegirienne(aujourdhui)} <span lang="ar">هـ</span></span></p>
        </div>
      </header>

      {p && h ? (
        <a className="verriere tuile-salat" href="#/salat" aria-label={`Salat, prochaine prière, ${NOMS[p.nom]} à ${heure(p.le)}`}>
          <span className="tuile-titre"><Logo taille={34} />Salat</span>
          <span className="ligne"><span>Prochaine prière<strong>{NOMS[p.nom]} {heure(p.le)}</strong></span><span className="compte"><Icone nom="minuteur" taille={24} />{delai(p.le, maintenant)}</span></span>
          <ArcJour reglage={reglage} jour={aujourdhui} maintenant={maintenant} large={etendu} faites={(n) => !!suivi?.[n]} />
          <span className="stations">{PRIERES.map((n) => <span key={n} className={n === p.nom ? 'prochaine' : undefined}>{NOMS[n]}<strong>{heure(n === p.nom ? p.le : h[n])}</strong></span>)}</span>
        </a>
      ) : pret && (
        <a className="verriere tuile-salat a-regler" href="#/salat"><span className="tuile-titre"><Logo taille={34} />Salat</span><span className="ligne"><span>Indiquez votre ville pour voir vos horaires, calculés sur cet appareil.</span><span className="compte">Régler les horaires</span></span></a>
      )}

      {t && <Programme t={t} jour={aujourdhui} />}
      <section className="verriere acces" aria-labelledby="titre-acces">
        <h2 id="titre-acces"><Icone nom="ajout" taille={26} />Accès rapides</h2>
        <div>{ACCES.map((m) => <a key={m.page} href={`#/${m.page}`}>{m.page === 'salat' ? <Logo taille={34} /> : <Icone nom={m.icone} taille={30} />}{m.nom}</a>)}</div>
      </section>
      {SANS_COMPTE && !PROTEGEE ? <EtatAppareil /> : <EtatSynchro />}
    </main>
  );
}
