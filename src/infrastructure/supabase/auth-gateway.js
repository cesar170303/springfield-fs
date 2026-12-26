import { toSessionUser } from './mappers'

// Frases por `error.code` (https://supabase.com/docs/guides/auth/debugging/error-codes). El texto de Supabase
// nunca llega a la pantalla: va en inglés y puede dar pistas a un atacante.
const TOO_MANY = 'Demasiados intentos. Espera unos minutos y vuelve a probar.'
// El mismo para los tres: si no, diría que la cuenta existe (bloqueada) o que la contraseña es buena (sin confirmar).
const CANNOT_SIGN_IN = 'Correo o contraseña incorrectos. Si te acabas de registrar, confirma antes tu correo.'
const MESSAGES = {
  invalid_credentials: CANNOT_SIGN_IN,
  email_not_confirmed: CANNOT_SIGN_IN,
  user_banned: CANNOT_SIGN_IN,
  // Vale para los dos requisitos del Dashboard (longitud y letras con números), sin mirar `error.reasons`.
  weak_password: 'La contraseña no es lo bastante segura: usa al menos 8 caracteres, con letras y números.',
  same_password: 'Esa ya era tu contraseña. Elige una distinta.',
  otp_expired: 'El código no es correcto o ha caducado. Revísalo o pide otro.', // Supabase no distingue los dos casos
  // Sin decir si el correo ya existe.
  user_already_exists: 'No se pudo crear la cuenta. Si ya tienes una, entra con tu contraseña.',
  email_exists: 'No se pudo crear la cuenta. Si ya tienes una, entra con tu contraseña.',
  over_request_rate_limit: TOO_MANY,
  over_email_send_rate_limit: TOO_MANY,
  captcha_failed: 'No se pudo comprobar que no eres un robot. Vuelve a intentarlo.',
}
const OFFLINE = 'Sin conexión. Revisa la red e inténtalo de nuevo.'
const SERVER_ERROR = 'El servidor no ha podido completarlo. Inténtalo dentro de unos minutos.'
const GENERIC = 'No se pudo completar. Inténtalo de nuevo.'

function message(error) {
  if (!error) return null
  // auth-js usa este error para la red caída (status 0) y para un 5xx del servidor: solo lo primero es «sin conexión».
  if (error.name === 'AuthRetryableFetchError') return error.status ? SERVER_ERROR : OFFLINE
  return MESSAGES[error.code] ?? GENERIC
}

// Motivo para el registro de accesos (el texto de Supabase, tampoco aquí).
function errorCode(error) {
  if (!error) return null
  if (error.name === 'AuthRetryableFetchError') return error.status ? 'server_error' : 'offline'
  return error.code ?? 'unknown'
}

// El token de Turnstile va en `options.captchaToken`; sin token, la llamada queda como antes.
const withCaptcha = ({ captchaToken, ...credentials }) =>
  captchaToken ? { ...credentials, options: { captchaToken } } : credentials

/**
 * @param {{ takeTraceId: () => string | null }} tracer traza de la última petición a Auth
 * @returns {import('../../application/ports/auth').AuthGateway}
 */
export function createSupabaseAuthGateway(client, { takeTraceId }) {
  const outcome = (error) => ({ error: message(error), errorCode: errorCode(error), traceId: takeTraceId() })
  // Correo cuyo código ya se ha canjeado sin guardar todavía la contraseña. Canjearlo abre sesión: si se anunciara, la
  // app taparía el formulario antes de cambiarla.
  let recovering = null
  return {
    takeTraceId,

    async getSession() {
      const { data } = await client.auth.getSession()
      return toSessionUser(data.session)
    },

    // El callback solo traduce y avisa: no hagas consultas a Supabase aquí dentro (bloquea el auth).
    onSessionChange(listener) {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (recovering && event !== 'USER_UPDATED') return
        recovering = null
        listener(toSessionUser(session))
      })
      return () => data.subscription.unsubscribe()
    },

    async signInWithPassword(credentials) {
      recovering = null
      const { error } = await client.auth.signInWithPassword(withCaptcha(credentials))
      return outcome(error)
    },

    async signUp(credentials) {
      const { data, error } = await client.auth.signUp(withCaptcha(credentials))
      return { hasSession: Boolean(data?.session), ...outcome(error) }
    },

    async requestRecoveryCode({ email, ...captcha }) {
      const { error } = await client.auth.resetPasswordForEmail(email, captcha)
      return outcome(error)
    },

    // El código vale una vez: si falla la contraseña, el reintento sigue con la sesión que abrió.
    async resetPassword({ email, code, password }) {
      if (recovering !== email) {
        recovering = email
        const { error } = await client.auth.verifyOtp({ email, token: code, type: 'recovery' })
        if (error) {
          recovering = null
          return outcome(error)
        }
      }
      const { error } = await client.auth.updateUser({ password })
      return outcome(error)
    },

    async signInWithGoogle() {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      })
      return outcome(error)
    },

    async signOut() {
      await client.auth.signOut()
    },
  }
}
