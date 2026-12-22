(function () {
  window.addEventListener('error', function (event) {
    var msg = event && (event.message || (event.error && event.error.message));
    if (msg && /Loading chunk|ChunkLoadError/i.test(msg)) {
      var lastReload = sessionStorage.getItem('contagem_chunk_reload');
      var now = Date.now();
      if (!lastReload || now - parseInt(lastReload, 10) > 15000) {
        sessionStorage.setItem('contagem_chunk_reload', String(now));
        console.warn('ChunkLoadError detectado, recarregando bundles mais recentes...', msg);
        window.location.reload();
      }
    }
  });

  if (!('serviceWorker' in navigator)) {
    return;
  }

  var scriptEl =
    document.currentScript || document.querySelector('script[src="/sw-bootstrap.js"]');
  var isProd = Boolean(scriptEl && scriptEl.getAttribute('data-prod') === '1');

  if (!isProd) {
    navigator.serviceWorker.getRegistrations().then(function (regs) {
      for (var i = 0; i < regs.length; i++) {
        regs[i].unregister();
      }
    });
    return;
  }

  function registerServiceWorker() {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then(
        function (registration) {
          if (registration.waiting && navigator.serviceWorker.controller) {
            window.dispatchEvent(new CustomEvent('contagem:sw-update-available'));
          }
          registration.addEventListener('updatefound', function () {
            var installing = registration.installing;
            if (!installing) return;
            installing.addEventListener('statechange', function () {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                window.dispatchEvent(new CustomEvent('contagem:sw-update-available'));
              }
            });
          });
        },
        function (err) {
          console.warn('ServiceWorker registration failed:', err);
        }
      );
  }

  if (document.readyState === 'complete') {
    registerServiceWorker();
  } else {
    window.addEventListener('load', registerServiceWorker);
  }
})();
