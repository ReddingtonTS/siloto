import { useState } from 'react';
import { NOMS_EVENEMENT } from '../../partage/agenda.ts';
import { lister } from '../../partage/recherche.ts';
import { local, type Conflit } from '../base-locale.ts';
import { euros } from '../composants.tsx';
import { saisir, useConflits, useToutes } from '../etat.ts';
import { jourLong } from '../formulaire.tsx';
import { NATURE } from '../ecrans/finances/commun.tsx';
import { pareil } from './reunion.ts';
import { trancher } from './synchro.ts';

/** Le nom des informations, tel que les écrans de saisie le donnent. */
const CHAMPS: Record<string, string> = {
  nom: 'Nom', titre: 'Titre', libelle: 'Libellé', texte: 'Texte', note: 'Note', commentaire: 'Commentaire', description: 'Description', lien: 'Lien', jour: 'Date', heure: 'Heure', heureFin: 'Heure de fin', foisParSemaine: 'Jours visés par semaine', debut: 'Début', fin: 'Fin', echeance: 'Échéance', lieu: 'Lieu',
  montantCentimes: 'Montant', budgetCentimes: 'Budget', coutCentimes: 'Coût', departCentimes: 'Montant de départ', objectifCentimes: 'Montant visé', biensCentimes: 'Biens', sens: 'Nature', categorie: 'Catégorie', enveloppeId: 'Budget concerné', coffreId: 'Épargne ou prêt', rembourseId: 'Achat remboursé', recurrentId: 'Échéance réglée', horsSolde: 'Autre compte', frequence: 'Fréquence', periode: 'Période', rappelJours: 'Rappel, en jours', pauses: 'Suspensions', don: 'Type de don', beneficiaire: 'Bénéficiaire', icone: 'Icône', consommation: 'Consommation de budget', renouvele: 'Recommence automatiquement',
  distanceM: 'Distance', dureeS: 'Durée', deniveleM: 'Dénivelé', sport: 'Sport', veloId: 'Vélo', departM: 'Kilométrage de départ', quoi: 'Entretien', compteurM: 'Kilométrage à l’entretien', planId: 'Type d’entretien', intervalleM: 'Intervalle', marque: 'Marque', modele: 'Modèle', acheteLe: 'Acheté le', utiliseLe: 'Première utilisation', photo: 'Photographie', poidsG: 'Poids', notePoids: 'Commentaire', objectifPoidsG: 'Objectif de poids', tailleMm: 'Tour de taille', hanchesMm: 'Hanches', poitrineMm: 'Poitrine', brasMm: 'Bras', cuisseMm: 'Cuisse', sommeilMin: 'Sommeil', recuperation: 'Récupération',
  genre: 'Type', repetition: 'Répétition', rappelMinutes: 'Rappel, en minutes', tousLes: 'Intervalle', reports: 'Dates reportées', procheIds: 'Personnes', contact: 'Type de contact', contactNom: 'Type personnalisé', contactFait: 'Noté une fois fait', genreNom: 'Contact', prevuLe: 'Prévu le', quantite: 'Quantité', unite: 'Unité', faite: 'Terminée', fait: 'Fait', statut: 'État', anniversaire: 'Anniversaire', frequenceJours: 'Fréquence, en jours', priorite: 'Priorité', archive: 'Archivé', rang: 'Place', photoId: 'Photo', mouvementIds: 'Dépenses reliées', criteres: 'Critères', sousTaches: 'Sous-tâches', prixCentimes: 'Prix', budgetSuivi: 'Suivi du budget', misDeCoteCentimes: 'Somme mise de côté, notée à la main', budgetHistorique: 'Historique du budget', achatId: 'Achat envisagé', venteIds: 'Ventes envisagées', objectif: 'Objectif', cible: 'Objectif chiffré', valeur: 'Valeur',
  fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha', fajrMosquee: 'Fajr à la mosquée', dhuhrMosquee: 'Dhuhr à la mosquée', asrMosquee: 'Asr à la mosquée', maghribMosquee: 'Maghrib à la mosquée', ishaMosquee: 'Isha à la mosquée',
  etat: 'État', versets: 'Versets', verset: 'Verset', sourate: 'Sourate', revueLe: 'Revue le', le: 'Confirmé le', memoriseLe: 'Mémorisé le', auteur: 'Auteur', traducteur: 'Traducteur', redacteur: 'Rédacteur', reviseur: 'Réviseur', editeur: 'Éditeur', edition: 'Édition', source: 'Source', matiere: 'Matière', question: 'Question', reponse: 'Réponse', resultat: 'Résultat', boite: 'Étape de révision', prochaine: 'Prochaine révision', compte: 'Nombre',
};
const MOTS: Record<string, string> = {
  ...NOMS_EVENEMENT, ...Object.fromEntries(Object.entries(NATURE).map(([k, n]) => [k, n.nom])),
  faite: 'Faite', rattrapee: 'Rattrapée', validation: 'Oui', actif: 'En cours', avenir: 'À venir', haute: 'Haute', normale: 'Normale', basse: 'Basse', scenario: 'Scénario', achat: 'Achat envisagé', vente: 'Vente envisagée', pause: 'En pause', termine: 'Terminé', atteint: 'Atteint', clos: 'Clos', charge: 'Charge', abonnement: 'Abonnement', facture: 'Facture',
  unique: 'Une seule fois', hebdomadaire: 'Chaque semaine', mensuel: 'Chaque mois', bimestriel: 'Tous les deux mois', trimestriel: 'Chaque trimestre', semestriel: 'Chaque semestre', annuel: 'Chaque année', personnalise: 'Personnalisée', jamais: 'Jamais', jour: 'Chaque jour', semaine: 'Chaque semaine', mois: 'Chaque mois', an: 'Chaque année',
  memorise: 'Mémorisé', memorisee: 'Mémorisée', enCours: 'En cours', aReviser: 'À réviser', aRevoir: 'À revoir', reussie: 'Réussie', partielle: 'Partielle', veloRoute: 'Vélo de route', vtt: 'VTT', marche: 'Marche', football: 'Football', renforcement: 'Renforcement', appel: 'Appel', message: 'Message', visite: 'Visite', autre: 'Autre', zakat: 'Zakat', sadaqa: 'Sadaqa',
};
/** Les champs où l'on écrit librement : un mot de la liste ci-dessus y reste tel qu'il a été saisi. */
const LIBRES = new Set(['nom', 'titre', 'contactNom', 'contactFait', 'genreNom', 'libelle', 'texte', 'note', 'commentaire', 'description', 'lien', 'lieu', 'beneficiaire', 'quoi', 'marque', 'modele', 'notePoids', 'question', 'reponse', 'source', 'auteur', 'unite', 'objectif', 'categorie']);

function dire(champ: string, v: unknown, noms: Map<string, string>): string {
  if (v === null || v === undefined || v === '') return 'Non renseigné';
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (typeof v === 'number') {
    const n = (x: number) => x.toLocaleString('fr-FR');
    return champ.endsWith('Centimes') ? euros(v) : ['distanceM', 'departM', 'compteurM', 'intervalleM'].includes(champ) ? `${n(v / 1000)} km` : champ === 'deniveleM' ? `${n(v)} m` : champ === 'dureeS' ? `${n(Math.round(v / 60))} min` : champ === 'sommeilMin' ? `${n(v)} min` : champ === 'poidsG' || champ === 'objectifPoidsG' ? `${n(v / 1000)} kg` : champ.endsWith('Mm') ? `${n(v / 10)} cm` : n(v);
  }
  if (typeof v !== 'string') return Array.isArray(v) ? `${v.length} élément${v.length > 1 ? 's' : ''}` : 'Plusieurs informations';
  if (champ === 'photo') return 'Une photographie';
  if (LIBRES.has(champ)) return v;
  if (champ.endsWith('Id')) return noms.get(v) ?? 'Un autre élément';
  return /^\d{4}-\d\d-\d\d$/.test(v) ? jourLong(v) : MOTS[v] ?? v;
}

/** Les informations changées différemment sur deux appareils. Rien n'est écarté avant le choix de la personne. */
export function AVerifier() {
  const conflits = useConflits(), t = useToutes(), [erreur, setErreur] = useState('');
  if (!conflits.length || !t) return null;
  const fiches = new Map(lister(t, t, true).map((x) => [x.id, x])), noms = new Map([...fiches].map(([id, x]) => [id, x.titre]));
  const choisir = (c: Conflit, g: 'appareil' | 'serveur') => { setErreur(''); trancher(local, c, g, (champs) => saisir(c.type, c.ficheId, 'modifier', champs)).catch(() => setErreur("Ce choix n'a pas pu être enregistré. Les deux versions sont conservées.")); };
  return (
    <section className="section" id="a-verifier"><h2>À vérifier</h2>
      <p>Ces informations ont été changées différemment sur deux appareils. En attendant votre choix, Siloto affiche la plus récente.</p>
      {erreur && <p role="alert" className="alerte">{erreur}</p>}
      {conflits.map((c) => {
        const f = fiches.get(c.ficheId), i = c.valeurAppareil as Record<string, unknown>, l = c.valeurServeur as Record<string, unknown>;
        const champs = c.champ ? [c.champ] : [...new Set([...Object.keys(i), ...Object.keys(l)])].filter((k) => CHAMPS[k] && !pareil(i[k], l[k]));
        const lignes = (v: unknown) => champs.map((k) => <p key={k}>{!c.champ && <span className="discret">{CHAMPS[k]} : </span>}{dire(k, c.champ ? v : (v as Record<string, unknown>)[k], noms)}</p>);
        return (
          <div className="carte" key={c.id}>
            <div><strong>{f ? f.titre || f.module : 'Élément de Siloto'}</strong><p className="discret">{[f?.module, c.champ ? CHAMPS[c.champ] ?? 'Information' : 'Plusieurs informations'].filter(Boolean).join(', ')}</p></div>
            <div data-version="ici"><p className="discret">Saisi sur cet appareil</p>{lignes(c.valeurAppareil)}</div>
            <div data-version="la"><p className="discret">Saisi sur un autre appareil</p>{lignes(c.valeurServeur)}</div>
            <div className="actions"><button type="button" className="bouton" onClick={() => choisir(c, 'appareil')}>Garder celle d'ici</button><button type="button" className="bouton" onClick={() => choisir(c, 'serveur')}>Garder l'autre</button></div>
          </div>
        );
      })}
    </section>
  );
}
