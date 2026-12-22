import { useEffect, useRef, useState } from 'react';
import { nomsPage, passages } from '../../../partage/mushaf.ts';
import { sourate } from '../../../partage/coran.ts';
import type { Traduction } from '../../../partage/types-fiches.ts';
import { chargerPage, chargerTraduction, ErreurCoran } from '../../coran/pages.ts';
import { TRADUCTEURS } from '../../coran/sources.ts';
import { rang } from '../../../partage/coran.ts';

/**
 * Partie visible du dessin officiel : seules les marges blanches de la feuille imprimée sont écartées.
 * Les pages de droite et de gauche n'ont pas la même marge ; les deux premières ont un cadre plus petit.
 */
const cadrage = (n: number) => (n < 3 ? '78 106 227 335' : n % 2 ? '18.400 24.500 342 496' : '22.200 24.500 342 496');
const dire = (e: unknown) => (e instanceof ErreurCoran ? e.message : "Cette page n'a pas pu être affichée.");

function Dessin({ page }: { page: number }) {
  const place = useRef<HTMLDivElement>(null);
  const [etat, setEtat] = useState<'attente' | 'pret' | string>('attente'), [essai, setEssai] = useState(0);
  useEffect(() => {
    let ici = true;
    setEtat('attente');
    chargerPage(page).then((t) => {
      if (!ici) return;
      const svg = new DOMParser().parseFromString(t, 'image/svg+xml').documentElement;
      if (svg.nodeName !== 'svg') throw new ErreurCoran("Cette page n'a pas pu être affichée.");
      svg.setAttribute('viewBox', cadrage(page));
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', `Page ${page} du Mushaf, ${nomsPage(page)}`);
      const dessin = document.importNode(svg, true) as unknown as SVGSVGElement;
      place.current!.replaceChildren(dessin);
      // Sans repère de hizb ou de prosternation dans la marge, le cadre est centré, à la même échelle.
      const b = dessin.getBBox();
      if (page > 2 && b.width && b.width < 310) dessin.setAttribute('viewBox', `${b.x + b.width / 2 - 171} 24.500 342 496`);
      setEtat('pret');
    }).catch((e: unknown) => { if (ici) setEtat(dire(e)); });
    return () => { ici = false; };
  }, [page, essai]);
  // Une page qui attendait le réseau s'affiche d'elle-même à son retour.
  useEffect(() => {
    if (etat === 'attente' || etat === 'pret') return;
    const f = () => setEssai((x) => x + 1);
    addEventListener('online', f);
    return () => removeEventListener('online', f);
  }, [etat]);
  return (
    <div className={`feuille${page < 3 ? ' ouverture' : ''}`} data-etat={etat === 'pret' || etat === 'attente' ? etat : 'erreur'}>
      <div ref={place} className="dessin" />
      {etat === 'attente' && <p className="feuille-mot" role="status">Page {page}</p>}
      {etat !== 'attente' && etat !== 'pret' && <div className="feuille-mot" role="alert"><p>{etat}</p><button type="button" className="bouton" onClick={() => setEssai((x) => x + 1)}>Réessayer</button></div>}
    </div>
  );
}

function Traduite({ page, traduction }: { page: number; traduction: Traduction }) {
  const [versets, setVersets] = useState<[string, string][] | string | null>(null);
  useEffect(() => {
    let ici = true;
    setVersets(null);
    chargerTraduction(traduction).then((v) => { if (ici) setVersets(v); }, () => { if (ici) setVersets("La traduction n'a pas pu être chargée. Elle s'affichera dès que vous aurez du réseau."); });
    return () => { ici = false; };
  }, [traduction]);
  const t = TRADUCTEURS[traduction];
  // Le texte est rendu tel que publié : seul le retour à la ligne « <br /> » devient un vrai retour à la ligne.
  const net = (x: string) => x.replaceAll('<br />', '\n');
  return (
    <section className="traduite" lang="fr" aria-label="Traduction française">
      <h2>Traduction du sens des versets</h2>
      {versets === null ? <p role="status">Chargement de la traduction.</p> : typeof versets === 'string' ? <p role="alert">{versets}</p> : passages(page).map((p) => (
        <div key={p.sourate}><h3>{sourate(p.sourate).nom}</h3>
          <ol start={p.de}>{Array.from({ length: p.a - p.de + 1 }, (_, i) => p.de + i).map((v) => {
            const [texte, notes] = versets[rang(p.sourate, v) - 1]!;
            return <li key={v} value={v}><p>{net(texte)}</p>{notes && <details><summary>Notes du verset {v}</summary><p>{net(notes)}</p></details>}</li>;
          })}</ol></div>
      ))}
      <p className="discret">{t.nom}, version {t.version}. Source : <a href={t.lien} target="_blank" rel="noopener noreferrer">QuranEnc.com</a>. Une traduction rend le sens et ne remplace pas le texte arabe.</p>
    </section>
  );
}

export function PageMushaf({ page, traduction, actuelle }: { page: number; traduction: Traduction | null; actuelle: boolean }) {
  return <div className="volet-page" aria-hidden={!actuelle} inert={!actuelle}><Dessin page={page} />{traduction && actuelle && <Traduite page={page} traduction={traduction} />}</div>;
}
