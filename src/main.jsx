import * as Sentry from '@sentry/react'
import { inject } from '@vercel/analytics'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import { useCases } from './infrastructure/composition'
import { initAnalytics } from './infrastructure/observability/analytics'
import { initSentry } from './infrastructure/observability/sentry'
import App from './infrastructure/ui/App'
import { AuthProvider } from './infrastructure/ui/auth/AuthProvider'
import { UseCasesContext } from './infrastructure/ui/use-cases-context'

initSentry({ Sentry, dsn: import.meta.env.VITE_SENTRY_DSN, dev: import.meta.env.DEV })
initAnalytics({ inject, enabled: import.meta.env.VITE_VERCEL_ANALYTICS })

// Errores de render de React 19: llegan a Sentry sin envolver App en un ErrorBoundary.
createRoot(document.getElementById('root'), {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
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
