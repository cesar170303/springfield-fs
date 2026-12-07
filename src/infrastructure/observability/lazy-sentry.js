/**
 * Sentry pesa casi la mitad del JavaScript y solo hace falta cuando algo falla: se carga después de pintar.
 * Los errores de render de React que lleguen antes esperan en cola; si Sentry no carga, se descartan.
 * @param {() => Promise<any>} load importa @sentry/react y lo arranca; devuelve el módulo
 */
export function createLazySentry(load) {
  let handler = null
  let queue = []

  const ready = load().then(
    (Sentry) => {
      handler = Sentry.reactErrorHandler()
      for (const [error, info] of queue) handler(error, info)
      queue = []
    },
    () => {
      queue = null // sin Sentry (sin red, bloqueador): nada que enviar
    },
  )

  return {
    ready,
    reactErrorHandler: () => (error, info) => {
      if (handler) handler(error, info)
      else queue?.push([error, info])
    },
  }
}
