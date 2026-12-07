import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, loadEnv } from 'vite'
import { requireAppShell } from './scripts/require-app-shell.mjs'
import { sentryTunnelProxy } from './scripts/sentry-tunnel.mjs'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // Túnel de Sentry solo en `vite dev`: los bloqueadores cortan sentry.io (src/infrastructure/observability/sentry.js).
  server: { proxy: sentryTunnelProxy(loadEnv(mode, process.cwd()).VITE_SENTRY_DSN) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Iconos generados desde public/escudo-hd.png con `npm run icons` (pwa-assets.config.js).
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png'],
      workbox: {
        // El panel de admin solo lo usa el staff: no se precarga en los demás dispositivos (docs/SPEC.md §12).
        globIgnores: ['**/AdminRoutes-*.js'],
        manifestTransforms: [requireAppShell],
        // Avisos push: muestra la notificación y abre la pantalla al pulsarla (public/push-sw.js).
        importScripts: ['push-sw.js'],
      },
      manifest: {
        name: 'Springfield FS',
        short_name: 'Springfield',
        lang: 'es',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
}))
