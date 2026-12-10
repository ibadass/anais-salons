const status = document.getElementById('offline-status');

if (!import.meta.env.PROD) {
  status.textContent = 'Le mode hors ligne est disponible dans la version construite.';
} else if (!('serviceWorker' in navigator) || !window.isSecureContext) {
  status.textContent = 'Mode hors ligne indisponible : utilise HTTPS ou localhost avec un navigateur compatible.';
} else {
  navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), { updateViaCache: 'none' })
    .then(registration => {
      const installing = registration.installing;
      if (installing) {
        installing.addEventListener('statechange', () => {
          if (installing.state === 'redundant' && !registration.active) {
            status.textContent = 'Préparation hors ligne impossible. Vérifie la connexion et recharge la page.';
          }
        });
      }
      return navigator.serviceWorker.ready;
    })
    .then(() => {
      status.textContent = 'Application prête hors ligne. Les liens officiels nécessitent une connexion.';
    })
    .catch(error => {
      console.error('Installation hors ligne impossible :', error);
      status.textContent = 'Préparation hors ligne impossible. Vérifie la connexion et recharge la page.';
    });
}
