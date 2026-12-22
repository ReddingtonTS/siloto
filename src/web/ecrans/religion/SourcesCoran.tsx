import { useEffect, useRef } from 'react';
import { EMPREINTES, OCTETS } from '../../coran/pages.ts';
import { MUSHAF, TRADUCTEURS } from '../../coran/sources.ts';
import { TRADUCTIONS } from '../../../partage/types-fiches.ts';

const Lignes = ({ l }: { l: [string, React.ReactNode][] }) => <dl className="provenance">{l.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
const lien = (href: string, nom: string) => <a href={href} target="_blank" rel="noopener noreferrer">{nom}</a>;

/** Provenance du texte et des traductions. En lecture seule : rien de ce contenu ne se modifie dans Siloto. */
export default function SourcesCoran() {
  const haut = useRef<HTMLDivElement>(null);
  // Depuis le lecteur, le lien mène directement à cette partie des réglages.
  useEffect(() => { if (location.hash.endsWith('/coran')) haut.current!.parentElement!.scrollIntoView(); }, []);
  return (
    <div ref={haut} className="colonnes moities">
      <div className="carte"><h3>Texte du Coran</h3>
        <Lignes l={[
          ['Organisme', MUSHAF.organisme], ['Édition', MUSHAF.edition], ['Riwāya', MUSHAF.riwaya], ['Écriture', MUSHAF.ecriture], ['Pagination', '604 pages, 6 236 versets'], ['Version', MUSHAF.version], ["Date d'importation", MUSHAF.importation], ['Licence', MUSHAF.licence],
          ['Lien officiel', lien(MUSHAF.lien, 'qurancomplex.gov.sa')], ["Empreinte SHA-256 de l'archive officielle", <code>{MUSHAF.archive}</code>], ['Empreinte SHA-256 des 604 pages dans Siloto', <code>{EMPREINTES.mushaf}</code>],
        ]} />
        <p className="discret">Les tracés officiels sont repris sans aucune retouche. Siloto écarte seulement les marges blanches de la feuille et teinte le papier et l'encre selon votre choix. Chaque page est contrôlée à l'ouverture : si elle diffère de l'original importé, elle n'est pas affichée. Les 604 pages pèsent {Math.round(OCTETS / 1e6)} Mo.</p>
      </div>
      <div className="carte"><h3>Traductions françaises</h3>
        {TRADUCTIONS.map((t) => { const x = TRADUCTEURS[t]; return <Lignes key={t} l={[['Traduction', x.nom], ['Organisme', 'QuranEnc.com, Encyclopédie du noble Coran'], ['Version', `${x.version}, du ${x.date}`], ["Date d'importation", MUSHAF.importation], ['Licence', 'Republication gratuite permise, sans modification, avec mention de la source et de la version.'], ['Lien officiel', lien(x.lien, 'quranenc.com')], ['Empreinte SHA-256', <code>{EMPREINTES[t]}</code>]]} />; })}
        <p className="discret">Une traduction rend le sens des versets et ne remplace pas le texte arabe. Pour signaler une erreur de traduction, écrivez à QuranEnc.com.</p>
      </div>
      <div className="carte"><h3>Noms et repères</h3><p>Les noms des sourates et le découpage en juz viennent de quran-meta (licence MIT). La pagination est celle de l'édition affichée, recomptée page par page.</p></div>
    </div>
  );
}
