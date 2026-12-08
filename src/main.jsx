import { inject } from '@vercel/analytics'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import { reloadOnStaleChunk } from './infrastructure/browser/stale-chunk-reload'
import { useCases } from './infrastructure/composition'
import { initAnalytics } from './infrastructure/observability/analytics'
import { createLazySentry } from './infrastructure/observability/lazy-sentry'
import App from './infrastructure/ui/App'
import { AuthProvider } from './infrastructure/ui/auth/AuthProvider'
import { UseCasesContext } from './infrastructure/ui/use-cases-context'

const dsn = import.meta.env.VITE_SENTRY_DSN
const pageLoaded = new Promise((resolve) =>
  document.readyState === 'complete' ? resolve() : window.addEventListener('load', resolve, { once: true }),
)
// Sentry va en su propio archivo y se descarga al terminar de cargar la página; sin DSN, nunca.
const sentry = createLazySentry(async () => {
  if (!dsn) throw new Error('Sentry apagado: sin VITE_SENTRY_DSN')
  await pageLoaded
  const [Sentry, { initSentry }] = await Promise.all([
    import('@sentry/react'),
    import('./infrastructure/observability/sentry'),
  ])
  initSentry({ Sentry, dsn, dev: import.meta.env.DEV })
  return Sentry
})
initAnalytics({ inject, enabled: import.meta.env.VITE_VERCEL_ANALYTICS })
reloadOnStaleChunk({ window, storage: sessionStorage })

// Errores de render de React 19: llegan a Sentry sin envolver App en un ErrorBoundary (en cola hasta que cargue).
createRoot(document.getElementById('root'), {
  onUncaughtError: sentry.reactErrorHandler(),
  onCaughtError: sentry.reactErrorHandler(),
  onRecoverableError: sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <UseCasesContext.Provider value={useCases}>
      <AuthProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </UseCasesContext.Provider>
  </StrictMode>,
)
