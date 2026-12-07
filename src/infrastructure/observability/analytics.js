/**
 * Vercel Web Analytics: visitas sin cookies ni IP guardada, así que no hace falta banner (docs/SPEC.md, privacidad).
 * Solo en Vercel (`VITE_VERCEL_ANALYTICS`, lo pone vite.config.js): fuera de allí su script no existe.
 */
export function initAnalytics({ inject, enabled }) {
  if (!enabled) return
  inject({ mode: 'production' })
}
