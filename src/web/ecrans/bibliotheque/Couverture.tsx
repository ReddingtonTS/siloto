import { useEffect, useState } from 'react';
import { Icone } from '../../icones.tsx';

/** La première page du PDF, telle quelle. Sans elle, un simple emplacement neutre : aucune couverture n'est inventée. */
export function Couverture({ image, titre }: { image: ArrayBuffer | undefined; titre?: string }) {
  const [adresse, setAdresse] = useState('');
  useEffect(() => {
    if (!image) return setAdresse('');
    const a = URL.createObjectURL(new Blob([image], { type: 'image/jpeg' }));
    setAdresse(a);
    return () => URL.revokeObjectURL(a);
  }, [image]);
  return <span className="couverture-biblio">{adresse ? <img src={adresse} alt={titre ? `Couverture : ${titre}` : 'Première page du PDF'} /> : <Icone nom="livre" taille={38} />}</span>;
}
