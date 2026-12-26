// Ports de autenticación: contratos que la aplicación necesita y que la infraestructura implementa.
// Solo documentación (JSDoc): JavaScript no tiene interfaces.

/**
 * @typedef {{ id: string, email: string }} SessionUser
 * @typedef {{ id: string, email: string, fullName: string | null, role: 'superadmin' | 'admin' | 'player' | 'viewer' }} Profile
 * @typedef {{ email: string, password: string }} Credentials
 *
 * Resultado de un intento: `error` es la frase para la pantalla; `errorCode` y `traceId`, para el registro.
 * @typedef {{ error: string | null, errorCode: string | null, traceId: string | null }} AuthOutcome
 *
 * @typedef {object} AuthGateway
 * @property {() => Promise<SessionUser | null>} getSession
 * @property {(listener: (user: SessionUser | null) => void) => () => void} onSessionChange devuelve la función para darse de baja
 * @property {(credentials: Credentials) => Promise<AuthOutcome>} signInWithPassword
 * @property {(credentials: Credentials) => Promise<AuthOutcome & { hasSession: boolean }>} signUp
 * @property {() => Promise<AuthOutcome>} signInWithGoogle
 * @property {(request: { email: string }) => Promise<AuthOutcome>} requestRecoveryCode envía por correo un código de un solo uso; sin error aunque el correo no tenga cuenta
 * @property {(recovery: Credentials & { code: string }) => Promise<AuthOutcome>} resetPassword canjea el código y guarda la contraseña nueva; la sesión se anuncia solo si se guarda
 * @property {() => string | null} takeTraceId traza de la última petición a Auth, si nadie la ha pedido ya
 * @property {() => Promise<void>} signOut
 *
 * @typedef {object} AccessLog
 * @property {() => string} correlationId identifica todo el recorrido de una persona para entrar
 * @property {(entry: ReturnType<typeof import('../../domain/access-event').accessEvent>) => void} write
 *
 * @typedef {object} ProfileRepository
 * @property {(userId: string) => Promise<Profile | null>} getById
 */

export {}
