/**
 * Arranca Sentry (errores, rendimiento y replay). Sin DSN no hace nada: tests, CI y `dev-sin-supabase`.
 * En desarrollo envía por `/tunnel` (proxy de Vite, scripts/sentry-tunnel.mjs) para esquivar los bloqueadores.
 */
export function initSentry({ Sentry, dsn, dev }) {
  if (!dsn) return

  Sentry.init({
    dsn,
    tunnel: dev ? '/tunnel' : undefined,
    environment: dev ? 'development' : 'production',
    debug: dev,
    // Sin esto, la v11 lo recoge todo, también la IP (`sendDefaultPii` ya no existe). Lo promete la página de privacidad.
    dataCollection: { userInfo: false, cookies: false, httpBodies: [], urlQueryParams: false },
    integrations: [
      Sentry.browserTracingIntegration(),
      // Todo oculto en la grabación: la votación es anónima y la pantalla muestra notas y nombres.
      Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true }),
    ],
    tracesSampleRate: dev ? 1 : 0.2,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1,
  })
}
