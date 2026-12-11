import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'Idirion - Red Comunitaria de Emergencias',
        short_name: 'Idirion',
        description: 'PWA para gestión comunitaria de albergues, alertas y brigadistas en Ecuador',
        theme_color: '#0F6B4F',
        background_color: '#eaf1ee',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // La política es una página aparte: no debe resolverse con index.html.
        navigateFallbackDenylist: [/^\/privacidad\.html/],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,geojson}'],
        // La vista 3D necesita internet: no se descarga al instalar la PWA.
        globIgnores: ['**/Map3D-*', '**/maplibre-gl*'],
      },
    }),
  ],
});

