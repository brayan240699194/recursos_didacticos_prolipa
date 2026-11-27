import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' permite servir la app desde cualquier subcarpeta (servidor escolar, USB + servidor local, GitHub Pages…)
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Recursos Didácticos Prolipa',
        short_name: 'Prolipa',
        description: 'Aprende jugando: lectura, inglés, robótica y ciencia. Funciona sin internet.',
        lang: 'es-EC',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#e9ebee',
        theme_color: '#0b5ed7',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        // El currículo NO se precachea: así el equipo editorial puede editar
        // dist/curriculo-data.json sin recompilar. Se cachea en tiempo de ejecución.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
        // MediaPipe (~22 MB) tampoco se precachea: solo lo descarga quien usa Lengua de señas.
        globIgnores: ['**/curriculo-data.json', '**/mediapipe/**'],
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith('/curriculo-data.json'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'curriculo',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 4 },
            },
          },
          {
            // Reconocimiento de manos: local (/mediapipe/) o CDN; tras el primer uso queda offline.
            urlPattern: ({ url }) =>
              url.pathname.includes('/mediapipe/') ||
              url.href.includes('@mediapipe/tasks-vision') ||
              url.hostname === 'storage.googleapis.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'mediapipe',
              expiration: { maxEntries: 10 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Audios/imágenes opcionales que el equipo editorial agregue en /media
            urlPattern: ({ url }) => url.pathname.includes('/media/'),
            handler: 'CacheFirst',
            options: { cacheName: 'media', expiration: { maxEntries: 200 } },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2019', // compatible con navegadores de equipos escolares antiguos
    chunkSizeWarningLimit: 600,
  },
});
