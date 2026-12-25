/**
 * Sentry pesa casi la mitad del JavaScript y solo hace falta cuando algo falla: se carga después de pintar.
 * Lo que llegue antes (errores de render de React y registros) espera en cola; si Sentry no carga, se descarta.
 * @param {() => Promise<any>} load importa @sentry/react y lo arranca; devuelve el módulo
 */
export function createLazySentry(load) {
  let loaded = null
  let queue = []

  const ready = load().then(
    (Sentry) => {
      loaded = { logger: Sentry.logger, handler: Sentry.reactErrorHandler() }
      for (const send of queue) send(loaded)
      queue = []
    },
    () => {
      queue = null // sin Sentry (sin red, bloqueador): nada que enviar
    },
  )

  const whenLoaded = (send) => {
    if (loaded) send(loaded)
    else queue?.push(send)
  }

  return {
    ready,
    reactErrorHandler: () => (error, info) => whenLoaded(({ handler }) => handler(error, info)),
    log: (level, message, attributes) => whenLoaded(({ logger }) => logger[level](message, attributes)),
  }
}
