// Registro del Service Worker generado por vite-plugin-pwa (Workbox).
// Con registerType 'autoUpdate' la app se actualiza sola cuando hay una versión nueva.
export function registrarServiceWorker() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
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
