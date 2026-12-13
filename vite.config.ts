// Fuseau Africa/Dakar pour tous les tests (doit être en tête, avant les imports)
process.env.TZ = 'Africa/Dakar'

import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json'

// ─── FR40 : identité du build ────────────────────────────────────────────────
// La version du package.json change rarement : c'est l'identifiant de build (date ISO, unique à
// chaque build) qui permet de savoir si un téléphone a bien la dernière version.
// GIT_SHA est passé par la CI (build-arg Docker) ; absent en local.
const BUILD_DATE = new Date().toISOString()
const BUILD_COMMIT = (process.env.GIT_SHA ?? '').slice(0, 7)

/** Émet dist/version.json (servi en no-store par nginx, hors précache) : filet de sécurité de la mise à jour */
function versionJson(): Plugin {
  return {
    name: 'dinthialma-version-json',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: pkg.version, build: BUILD_DATE, commit: BUILD_COMMIT || undefined }),
      })
    },
  }
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(BUILD_DATE),
    __BUILD_DATE__: JSON.stringify(BUILD_DATE),
    __BUILD_COMMIT__: JSON.stringify(BUILD_COMMIT),
  },
  plugins: [
    react(),
    versionJson(),
    VitePWA({
      // FR40 : mise à jour automatique. Avec 'prompt', le nouveau SW restait « waiting » jusqu'à un
      // appui sur le bandeau ou la fermeture complète de l'app, ce qui n'arrive jamais sur Android.
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Dinthialma',
        short_name: 'Dinthialma',
        description: 'Gérez vos tontines en toute sérénité',
        theme_color: '#16a34a',
        background_color: '#f9fafb',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        lang: 'fr',
        icons: [
          { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Le nouveau sw.js s'active dès son installation : il remplace aussi l'ancien SW resté
        // « waiting » sur les téléphones, sans action de l'utilisateur.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/, /^\/health$/, /^\/version\.json$/],
        globIgnores: ['**/version.json'],
        // Pas de cache des réponses d'API (FR40) : la clé était l'URL seule, sans l'utilisateur
        // (données d'un autre compte sur un téléphone partagé, données périmées). Les anciens caches
        // 'api-tontines' et 'api-notifications' sont supprimés au démarrage (src/pwa/miseAJour.ts).
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-cache', expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
    },
  },
  server: {
    port: 4200,
  },
})
