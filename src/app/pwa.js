// Registro del Service Worker generado por vite-plugin-pwa (Workbox).
// Con registerType 'autoUpdate' la app se actualiza sola cuando hay una versión nueva.
export function registrarServiceWorker() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  // Incrustada en la Plataforma (#/embed) la app es solo un reproductor dentro de un iframe: no registra el
  // service worker, que descargaría ~4 MB de la app completa en segundo plano por cada estudiante.
  // Los archivos con hash se siguen guardando en el caché normal del navegador.
  if (window.location.hash.startsWith('#/embed')) return;
  import('virtual:pwa-register')
    .then(({ registerSW }) =>
      registerSW({
        immediate: true,
        onOfflineReady() {
          console.info('Recursos Didácticos Prolipa listos para usarse sin internet.');
        },
      }),
    )
    .catch(() => {
      /* sin SW: la app sigue funcionando en línea */
    });
}
