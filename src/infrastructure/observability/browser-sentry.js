import { createLazySentry } from './lazy-sentry'

const dsn = import.meta.env.VITE_SENTRY_DSN
const pageLoaded = new Promise((resolve) =>
  document.readyState === 'complete' ? resolve() : window.addEventListener('load', resolve, { once: true }),
)

// La única instancia: la usan main.jsx (errores de React) y composition.js (registro de accesos).
// Sentry va en su propio archivo y se descarga al terminar de cargar la página; sin DSN, nunca.
export const sentry = createLazySentry(async () => {
  if (!dsn) throw new Error('Sentry apagado: sin VITE_SENTRY_DSN')
  await pageLoaded
  const [Sentry, { initSentry }] = await Promise.all([import('@sentry/react'), import('./sentry')])
  initSentry({ Sentry, dsn, dev: import.meta.env.DEV })
  return Sentry
})
