import { toSessionUser } from './mappers'

// Frases por `error.code` (https://supabase.com/docs/guides/auth/debugging/error-codes). El texto de Supabase
// nunca llega a la pantalla: va en inglés y puede dar pistas a un atacante.
const TOO_MANY = 'Demasiados intentos. Espera unos minutos y vuelve a probar.'
const MESSAGES = {
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed: 'Confirma tu correo antes de entrar: busca el enlace que te enviamos.',
  // Vale para los dos requisitos del Dashboard (longitud y letras con números), sin mirar `error.reasons`.
  weak_password: 'La contraseña no es lo bastante segura: usa al menos 8 caracteres, con letras y números.',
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

// El token de Turnstile va en `options.captchaToken`; sin token, la llamada queda como antes.
const withCaptcha = ({ captchaToken, ...credentials }) =>
  captchaToken ? { ...credentials, options: { captchaToken } } : credentials

/** @returns {import('../../application/ports/auth').AuthGateway} */
export function createSupabaseAuthGateway(client) {
  return {
    async getSession() {
      const { data } = await client.auth.getSession()
      return toSessionUser(data.session)
    },

    // El callback solo traduce y avisa: no hagas consultas a Supabase aquí dentro (bloquea el auth).
    onSessionChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => listener(toSessionUser(session)))
      return () => data.subscription.unsubscribe()
    },

    async signInWithPassword(credentials) {
      const { error } = await client.auth.signInWithPassword(withCaptcha(credentials))
      return { error: message(error) }
    },

    async signUp(credentials) {
      const { data, error } = await client.auth.signUp(withCaptcha(credentials))
      return { hasSession: Boolean(data?.session), error: message(error) }
    },

    async signInWithGoogle() {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      })
      return { error: message(error) }
    },

    async signOut() {
      await client.auth.signOut()
    },
  }
}
