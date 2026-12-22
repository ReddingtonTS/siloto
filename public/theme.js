// Chargé avant l'affichage pour éviter un éclair clair quand le thème sombre est choisi.
try {
  const t = localStorage.getItem('siloto-theme');
  if (t === 'clair' || t === 'sombre') document.documentElement.dataset.theme = t;
} catch {}
