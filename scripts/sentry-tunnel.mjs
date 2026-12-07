/**
 * Proxy de `vite dev` para el túnel de Sentry: /tunnel → https://<host del DSN>/api/<proyecto>/envelope/.
 * El SDK manda el DSN dentro de cada sobre, así que basta con reenviar el cuerpo tal cual.
 */
export function sentryTunnelProxy(dsn) {
  if (!dsn) return {}
  const { host, pathname } = new URL(dsn)
  const projectId = pathname.replace(/^\//, '')
  return {
    '/tunnel': {
      target: `https://${host}`,
      changeOrigin: true,
      rewrite: () => `/api/${projectId}/envelope/`,
    },
  }
}
