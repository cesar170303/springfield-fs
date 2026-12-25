const KEY = 'correlation-id'

// Sentry borra («[Filtered]») todo valor con estas palabras, y son justo los motivos que hacen falta. La única cuenta
// externa es Google, así que «oauth» se puede llamar así.
const readable = (code) => code.replace('credentials', 'creds').replace('password', 'pass').replace('oauth', 'google')

/**
 * Registro de accesos. El `correlation_id` une todo lo que hace una persona para entrar, también la ida y vuelta de
 * Google: vive en `sessionStorage`, así que dura lo que la pestaña.
 * @param {{ log: (level: string, message: string, attributes: object) => void, storage: Storage, appVersion?: string }} deps
 * @returns {import('../../application/ports/auth').AccessLog}
 */
export function createAccessLog({ log, storage, appVersion }) {
  let id = null
  return {
    correlationId() {
      try {
        id ??= storage.getItem(KEY)
        if (!id) storage.setItem(KEY, (id = crypto.randomUUID()))
      } catch {
        id ??= crypto.randomUUID() // almacenamiento bloqueado: vale para esta página
      }
      return id
    },
    write(entry) {
      const errorCode = entry.error_code && readable(entry.error_code)
      const all = { ...entry, error_code: errorCode, app_version: appVersion }
      const filled = Object.entries(all).filter(([, value]) => value != null)
      log(entry.level, entry.event, Object.fromEntries(filled))
    },
  }
}
