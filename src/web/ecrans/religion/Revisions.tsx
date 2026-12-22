import { useState } from 'react';
import { boiteSuivante, INTERVALLES, questionnaire, type Question } from '../../../partage/coran.ts';
import { decaler, jourDe } from '../../../partage/salat.ts';
import type { Carte } from '../../../partage/types-fiches.ts';
import { Boite, visibles } from '../../composants.tsx';
import { saisir, useFiches } from '../../etat.ts';
import { jourLong, Titre, useEditeur, Vide, type Champ } from '../../formulaire.tsx';

const MATIERES = [['tajwid', 'Tajwid'], ['sciences', 'Sciences islamiques'], ['coran', 'Coran'], ['arabe', 'Arabe'], ['autre', 'Autre']] as const;
const nomMatiere = (m: Carte['matiere']) => MATIERES.find(([k]) => k === m)![1];
const CHAMPS: Champ[] = [
  { cle: 'matiere', nom: 'Matière', genre: 'choix', choix: MATIERES, requis: true }, { cle: 'question', nom: 'Question', genre: 'long', requis: true, max: 2000 }, { cle: 'reponse', nom: 'Réponse', genre: 'long', requis: true, max: 5000 },
  { cle: 'source', nom: 'Source', genre: 'texte', requis: true, aide: 'Livre et page, cours ou lien. La source est nécessaire.' },
];

export function Revisions() {
  const cartes = visibles<Carte>(useFiches('carte')).sort((a, b) => a.champs.prochaine.localeCompare(b.champs.prochaine));
  const aujourdhui = jourDe(new Date()), dues = cartes.filter((c) => c.champs.prochaine <= aujourdhui);
  const { rendu, ouvrir } = useEditeur();
  const [revision, setRevision] = useState(false), [quiz, setQuiz] = useState<Question[] | null>(null);
  const [montree, setMontree] = useState(false);
  const ici = dues[0];
  const repondre = (sue: boolean) => {
    if (!ici) return;
    const boite = boiteSuivante(ici.champs.boite, sue);
    setMontree(false);
    void saisir('carte', ici.id, 'modifier', { boite, prochaine: decaler(aujourdhui, INTERVALLES[boite]!) });
  };
  return (
    <>
      <section className="carte teinte quiz" aria-label="Quiz des sourates"><h2>Quiz des sourates</h2><p>Dix questions sur les noms, les numéros, le nombre de versets et le lieu de révélation.</p><div><button type="button" className="bouton principal" onClick={() => setQuiz(questionnaire(10))}>Commencer le quiz</button></div>
        <p className="discret">Source : <a href="https://tanzil.net/docs/quran_metadata" target="_blank" rel="noopener noreferrer">repères de Tanzil</a>, lecture Hafs. Pour certaines sourates, les avis diffèrent sur le lieu de révélation.</p></section>
      <section className="section" aria-label="Vos cartes">
        <Titre nom="Vos cartes de révision" action="Ajouter">{() => ouvrir({ type: 'carte', titre: 'Nouvelle carte', champs: CHAMPS, fixe: { boite: 0, prochaine: aujourdhui } })}</Titre>
        {!cartes.length ? <Vide>Écrivez une question, sa réponse et sa source. Siloto vous la reposera de plus en plus tard, à mesure que vous la retenez.</Vide>
          : <div className="carte"><p>{dues.length ? `${dues.length} carte${dues.length > 1 ? 's' : ''} à revoir aujourd'hui.` : `Rien à revoir aujourd'hui. Prochaine carte le ${jourLong(cartes[0]!.champs.prochaine)}.`}</p>{dues.length > 0 && <div><button type="button" className="bouton principal" onClick={() => { setMontree(false); setRevision(true); }}>Réviser</button></div>}</div>}
        <div className="grille">{cartes.map((c) => <article className="carte fiche-revision" key={c.id} data-boite={c.champs.boite}><button type="button" className="fiche" onClick={() => ouvrir({ type: 'carte', titre: 'Carte', champs: CHAMPS, fiche: c })}><span><strong>{c.champs.question}</strong><span className="discret"><i className="boites" aria-hidden="true">{INTERVALLES.map((_, i) => <b key={i} className={i <= c.champs.boite ? 'ok' : undefined} />)}</i>{nomMatiere(c.champs.matiere)}, prochaine révision le {jourLong(c.champs.prochaine)}</span></span></button></article>)}</div>
      </section>
      {revision && <Boite titre="Révision" fermer={() => setRevision(false)}><div className="section">{!ici ? <><p>C'est terminé pour aujourd'hui.</p><button type="button" className="bouton principal" onClick={() => setRevision(false)}>Fermer</button></> : <>
        <p className="discret">{nomMatiere(ici.champs.matiere)}</p><p className="question">{ici.champs.question}</p>
        {montree ? <><p className="reponse">{ici.champs.reponse}</p><p className="discret">Source : {ici.champs.source}</p><div className="actions"><button type="button" className="bouton" onClick={() => repondre(false)}>À revoir</button><button type="button" className="bouton principal" onClick={() => repondre(true)}>Je savais</button></div></>
          : <button type="button" className="bouton principal" onClick={() => setMontree(true)}>Voir la réponse</button>}
      </>}</div></Boite>}
      {quiz && <Quiz questions={quiz} fermer={() => setQuiz(null)} />}
      {rendu}
    </>
  );
}

function Quiz({ questions, fermer }: { questions: Question[]; fermer: () => void }) {
  const [n, setN] = useState(0), [choix, setChoix] = useState<number | null>(null), [justes, setJustes] = useState(0);
  const q = questions[n];
  return (
    <Boite titre="Quiz des sourates" fermer={fermer}>
      {!q ? <div className="section"><p className="chiffre">{justes} sur {questions.length}</p><p>Vous pouvez recommencer quand vous voulez, avec d'autres questions.</p><button type="button" className="bouton principal" onClick={fermer}>Fermer</button></div> : (
        <div className="section">
          <p className="discret">Question {n + 1} sur {questions.length}</p><p className="question">{q.texte}</p>
          <div className="section">{q.choix.map((c, i) => <button type="button" key={c} className={`bouton${choix !== null && i === q.bonne ? ' principal' : ''}`} disabled={choix !== null && i !== q.bonne && i !== choix} aria-pressed={choix === i} onClick={() => { if (choix !== null) return; setChoix(i); if (i === q.bonne) setJustes(justes + 1); }}>{c}</button>)}</div>
          {choix !== null && <><p role="status">{choix === q.bonne ? 'Oui.' : 'Pas tout à fait.'} {q.explication}</p><button type="button" className="bouton" onClick={() => { setChoix(null); setN(n + 1); }}>Continuer</button></>}
        </div>
      )}
    </Boite>
  );
}
