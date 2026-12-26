import { accessEvent } from '../../domain/access-event'

/**
 * @param {{ authGateway: import('../ports/auth').AuthGateway, profileRepository: import('../ports/auth').ProfileRepository,
 *   accessLog: import('../ports/auth').AccessLog, beforeSignOut?: () => Promise<unknown> }} deps `beforeSignOut` quita del dispositivo los avisos push y las notas a medias
 */
export function createAuthUseCases({ authGateway, profileRepository, accessLog, beforeSignOut = async () => {} }) {
  // Registra el intento y, si ha fallado, devuelve el código de ayuda. Un registro roto nunca impide entrar.
  function record({ event, method, errorCode, traceId }) {
    const entry = accessEvent({ event, method, errorCode, traceId, correlationId: accessLog.correlationId() })
    try {
      accessLog.write(entry)
    } catch {
      // sin registro, el código sigue sirviendo para buscar la traza en los logs de Supabase
    }
    return event.endsWith('.failed') ? entry.help_code : null
  }

  return {
    getCurrentSession: () => authGateway.getSession(),
    watchSession: (listener) => authGateway.onSessionChange(listener),
    getProfile: (userId) => profileRepository.getById(userId),

    async signInWithPassword(credentials) {
      const { error, errorCode, traceId } = await authGateway.signInWithPassword(credentials)
      const event = error ? 'access.sign_in.failed' : 'access.sign_in.succeeded'
      return { error, helpCode: record({ event, method: 'email', errorCode, traceId }) }
    },

    // Sin error no significa que haya cuenta: Supabase responde lo mismo, y el aviso de la pantalla tampoco lo dice.
    async requestRecoveryCode(request) {
      const { error, errorCode, traceId } = await authGateway.requestRecoveryCode(request)
      const event = error ? 'access.recovery_code.failed' : 'access.recovery_code.requested'
      return { error, helpCode: record({ event, method: 'email', errorCode, traceId }) }
    },

    async resetPassword(recovery) {
      const { error, errorCode, traceId } = await authGateway.resetPassword(recovery)
      const event = error ? 'access.recovery.failed' : 'access.recovery.succeeded'
      return { error, helpCode: record({ event, method: 'email', errorCode, traceId }) }
    },

    // Sin error solo ha empezado: el resto pasa en Google.
    async signInWithGoogle() {
      const { error, errorCode, traceId } = await authGateway.signInWithGoogle()
      const event = error ? 'access.sign_in.failed' : 'access.sign_in.started'
      return { error, helpCode: record({ event, method: 'google', errorCode, traceId }) }
    },

    /**
     * Fallos fuera del formulario: el captcha no carga, o se vuelve de Google o de un enlace sin sesión.
     * @param {{ stage: 'captcha' | 'redirect', errorCode: string }} failure
     * @returns {string} código de ayuda
     */
    reportAccessFailure: ({ stage, errorCode }) =>
      record({ event: `access.${stage}.failed`, errorCode, traceId: authGateway.takeTraceId() }),

    async signOut() {
      // Sin esto, el siguiente que entre en el mismo móvil recibiría los avisos del anterior.
      await beforeSignOut().catch(() => {})
      await authGateway.signOut()
    },

    async signUp(credentials) {
      const { hasSession, error, errorCode, traceId } = await authGateway.signUp(credentials)
      const event = error ? 'access.sign_up.failed' : 'access.sign_up.succeeded'
      const helpCode = record({ event, method: 'email', errorCode, traceId })
      if (error) return { status: 'error', message: error, helpCode }
      // Con la confirmación de correo activa, el registro no abre sesión todavía.
      if (!hasSession)
        return { status: 'confirmation-required', message: 'Revisa tu correo para confirmar la cuenta.', helpCode }
      return { status: 'signed-in', message: null, helpCode }
    },
  }
}
