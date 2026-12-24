// Ajouté au service worker : toucher un rappel ouvre sa rubrique, Jeûnes ou Famille.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const adresse = new URL(e.notification.data?.adresse === 'famille' ? '#/famille' : '#/religion/jeunes', self.registration.scope).href;
    const [fenetre] = await self.clients.matchAll({ type: 'window' });
    try {
      if (!fenetre) throw new Error('Siloto est fermé');
      await fenetre.focus();
      await fenetre.navigate(adresse);
    } catch {
      await self.clients.openWindow(adresse);
    }
  })());
});
