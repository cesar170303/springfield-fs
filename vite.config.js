import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, loadEnv } from 'vite'
import packageJson from './package.json' with { type: 'json' }
import { requireAppShell } from './scripts/require-app-shell.mjs'
import { sentryTunnelProxy } from './scripts/sentry-tunnel.mjs'
import { seoFilesPlugin, siteUrlFrom } from './scripts/seo-files.mjs'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Dominio para la imagen de previsualización (%VITE_SITE_URL% en index.html), robots y sitemap.
  const siteUrl = siteUrlFrom({ ...process.env, ...loadEnv(mode, process.cwd()) })
  process.env.VITE_SITE_URL = siteUrl
  // Vercel Analytics solo existe en Vercel: fuera de allí su script daría 404.
  process.env.VITE_VERCEL_ANALYTICS = process.env.VERCEL ? 'on' : ''
  // Versión de la app en el registro de accesos (src/infrastructure/observability/access-log.js).
  process.env.VITE_APP_VERSION = packageJson.version
  return {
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
          // Fuentes (woff2) y svg también: sin red, la app sale con Archivo y el icono de Google.
          globPatterns: ['**/*.{js,css,html,woff2,svg}'],
          // El panel de admin solo lo usa el staff (docs/SPEC.md §12); la fuente vietnamita no la usa ningún texto.
          globIgnores: ['**/AdminRoutes-*.js', '**/*vietnamese*.woff2'],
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
      seoFilesPlugin(siteUrl),
    ],
  }
})
