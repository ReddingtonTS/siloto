// Ajouté au service worker de la version protégée. Le temps d'un rafraîchissement, il garde la clé en mémoire et jamais sur le disque.
// Il la rend une seule fois, au même onglet, ou l'oublie après quinze secondes.
const relais = new Map();
self.addEventListener('message', (e) => {
  const { type, billet, cle } = e.data ?? {};
  if (type === 'verrou:confier') {
    relais.set(billet, cle);
    e.waitUntil(new Promise((fin) => setTimeout(() => { relais.delete(billet); fin(); }, 15_000)));
  } else if (type === 'verrou:reprendre') {
    e.ports[0]?.postMessage(relais.get(billet) ?? null);
    relais.delete(billet);
  }
});
