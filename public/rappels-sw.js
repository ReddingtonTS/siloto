// Ajouté au service worker : reçoit les rappels quand Siloto est fermé, et ouvre la bonne rubrique quand on en touche un.
const RAPPELS = { base: 'siloto-rappels', table: 'etat' };
const surRappels = (mode, faire) => new Promise((oui, non) => {
  const o = indexedDB.open(RAPPELS.base, 1);
  o.onupgradeneeded = () => o.result.createObjectStore(RAPPELS.table);
  o.onerror = () => non(o.error);
  o.onsuccess = () => {
    const b = o.result, t = b.transaction(RAPPELS.table, mode), q = faire(t.objectStore(RAPPELS.table));
    t.oncomplete = () => { b.close(); oui(q.result); };
    t.onerror = t.onabort = () => { b.close(); non(t.error); };
  };
});

/** Le texte n'est lisible qu'ici, avec la clé de cet appareil. Appareil verrouillé ou texte masqué : la clé n'y est pas. */
async function lireRappel(donnees) {
  const { cle: nom, contenu } = donnees.json(), cle = await surRappels('readonly', (t) => t.get('cle'));
  if (!cle) return null;
  const o = Uint8Array.from(atob(contenu), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o.subarray(0, 12), additionalData: new TextEncoder().encode(nom) }, cle, o.subarray(12))));
}

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    const r = await lireRappel(e.data).catch(() => null), icon = new URL('icone-192.png', self.registration.scope).href;
    // Toujours une notification : iPhone retire l'autorisation à un site qui reçoit un envoi sans rien montrer.
    if (!r) return self.registration.showNotification('Siloto', { body: 'Vous avez un rappel.', tag: 'rappel', renotify: true, lang: 'fr', icon, data: { adresse: '' } });
    const montres = (await surRappels('readonly', (t) => t.get('montres')).catch(() => null)) ?? [], deja = montres.includes(r.id);
    // Déjà montré par Siloto ouvert : sans son ni vibration.
    await self.registration.showNotification('Siloto', { body: r.texte, tag: r.etiquette, renotify: !deja, silent: deja, lang: 'fr', icon, data: { adresse: r.adresse } });
    if (!deja) await surRappels('readwrite', (t) => t.put([...montres, r.id].slice(-100), 'montres')).catch(() => {});
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const page = e.notification.data?.adresse ?? 'religion/jeunes', adresse = new URL(`#/${/^[a-z/-]*$/.test(page) ? page : ''}`, self.registration.scope).href;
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
