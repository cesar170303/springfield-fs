import { describe, expect, it, vi } from 'vitest'
import { createSupabaseAuthGateway } from './auth-gateway'

// Cliente falso: solo la parte de `auth` que usa el gateway.
function setup(auth = {}) {
  const client = { auth }
  return { client, gateway: createSupabaseAuthGateway(client, { takeTraceId: () => 'traza-1' }) }
}

const session = { user: { id: 'u1', email: 'jugador@example.com', app_metadata: {} }, access_token: 'x' }
const credentials = { email: 'jugador@example.com', password: 'secreto123' }

describe('gateway de auth de Supabase', () => {
  it('getSession devuelve solo id y correo del usuario', async () => {
    const { gateway } = setup({ getSession: vi.fn().mockResolvedValue({ data: { session } }) })

    expect(await gateway.getSession()).toEqual({ id: 'u1', email: 'jugador@example.com' })
  })

  it('getSession devuelve null si no hay sesión', async () => {
    const { gateway } = setup({ getSession: vi.fn().mockResolvedValue({ data: { session: null } }) })

    expect(await gateway.getSession()).toBeNull()
  })

  it('onSessionChange traduce cada cambio y permite darse de baja', () => {
    const unsubscribe = vi.fn()
    const onAuthStateChange = vi.fn().mockReturnValue({ data: { subscription: { unsubscribe } } })
    const { gateway } = setup({ onAuthStateChange })
    const listener = vi.fn()

    const stop = gateway.onSessionChange(listener)
    const emit = onAuthStateChange.mock.calls[0][0]
    emit('SIGNED_IN', session)
    emit('SIGNED_OUT', null)
    stop()

    expect(listener).toHaveBeenNthCalledWith(1, { id: 'u1', email: 'jugador@example.com' })
    expect(listener).toHaveBeenNthCalledWith(2, null)
    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('signInWithPassword: sin error devuelve error null', async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({ data: { session }, error: null })
    const { gateway } = setup({ signInWithPassword })

    expect(await gateway.signInWithPassword(credentials)).toEqual({ error: null, errorCode: null, traceId: 'traza-1' })
    expect(signInWithPassword).toHaveBeenCalledWith(credentials)
  })

  // Códigos de https://supabase.com/docs/guides/auth/debugging/error-codes. Nunca se enseña el texto de Supabase.
  it.each([
    ['invalid_credentials', 'Correo o contraseña incorrectos. Si te acabas de registrar, confirma antes tu correo.'],
    ['email_not_confirmed', 'Correo o contraseña incorrectos. Si te acabas de registrar, confirma antes tu correo.'],
    ['over_request_rate_limit', 'Demasiados intentos. Espera unos minutos y vuelve a probar.'],
    ['over_email_send_rate_limit', 'Demasiados intentos. Espera unos minutos y vuelve a probar.'],
    ['captcha_failed', 'No se pudo comprobar que no eres un robot. Vuelve a intentarlo.'],
    ['unexpected_failure', 'No se pudo completar. Inténtalo de nuevo.'],
  ])('signInWithPassword traduce %s a un aviso en español', async (code, text) => {
    const { gateway } = setup({
      signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: { code, message: 'English text' } }),
    })

    expect(await gateway.signInWithPassword(credentials)).toEqual({ error: text, errorCode: code, traceId: 'traza-1' })
  })

  // Supabase los distingue: `user_banned` sale sin mirar la contraseña y `email_not_confirmed`, solo si es correcta.
  it('una cuenta que no existe, sin confirmar o bloqueada y una contraseña mala dan el mismo aviso', async () => {
    const texts = []
    for (const code of ['invalid_credentials', 'email_not_confirmed', 'user_banned']) {
      const { gateway } = setup({ signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: { code } }) })
      texts.push((await gateway.signInWithPassword(credentials)).error)
    }

    expect(new Set(texts).size).toBe(1)
    expect(texts[0]).toContain('confirma antes tu correo') // a quien se acaba de registrar le sigue sirviendo
  })

  it('sin conexión lo dice, en vez del error de red de Supabase', async () => {
    // AuthRetryableFetchError (auth-js): sin `code`, status 0.
    const error = { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' }
    const { gateway } = setup({ signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error }) })

    expect(await gateway.signInWithPassword(credentials)).toEqual({
      error: 'Sin conexión. Revisa la red e inténtalo de nuevo.',
      errorCode: 'offline',
      traceId: 'traza-1',
    })
  })

  it('un fallo del servidor (5xx) no dice «sin conexión»: la red va bien', async () => {
    // auth-js también usa AuthRetryableFetchError para un 500 (p. ej., el SMTP rechaza el envío), con su status.
    const error = { name: 'AuthRetryableFetchError', status: 500, message: 'Error sending confirmation email' }
    const { gateway } = setup({ signUp: vi.fn().mockResolvedValue({ data: {}, error }) })

    expect(await gateway.signUp(credentials)).toMatchObject({
      error: 'El servidor no ha podido completarlo. Inténtalo dentro de unos minutos.',
      errorCode: 'server_error',
    })
  })

  it('un error sin código conocido da una frase genérica, nunca el texto técnico', async () => {
    const { gateway } = setup({
      signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: { message: 'Database error querying schema' } }),
    })

    expect(await gateway.signInWithPassword(credentials)).toEqual({
      error: 'No se pudo completar. Inténtalo de nuevo.',
      errorCode: 'unknown',
      traceId: 'traza-1',
    })
  })

  it('signInWithPassword manda el token del captcha cuando lo hay', async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({ data: { session }, error: null })
    const { gateway } = setup({ signInWithPassword })

    await gateway.signInWithPassword({ ...credentials, captchaToken: 'tok' })

    expect(signInWithPassword).toHaveBeenCalledWith({ ...credentials, options: { captchaToken: 'tok' } })
  })

  it('signUp indica si el registro abrió sesión', async () => {
    const signUp = vi.fn().mockResolvedValue({ data: { session: null }, error: null })
    const { gateway } = setup({ signUp })

    expect(await gateway.signUp(credentials)).toEqual({
      hasSession: false,
      error: null,
      errorCode: null,
      traceId: 'traza-1',
    })
    expect(signUp).toHaveBeenCalledWith(credentials)
  })

  it('signUp con sesión', async () => {
    const { gateway } = setup({ signUp: vi.fn().mockResolvedValue({ data: { session }, error: null }) })

    expect(await gateway.signUp(credentials)).toEqual({
      hasSession: true,
      error: null,
      errorCode: null,
      traceId: 'traza-1',
    })
  })

  it.each(['user_already_exists', 'email_exists'])(
    'signUp con %s no confirma que el correo existe',
    async (code) => {
      const { gateway } = setup({
        signUp: vi.fn().mockResolvedValue({ data: {}, error: { code, message: 'User already registered' } }),
      })

      expect(await gateway.signUp(credentials)).toEqual({
        hasSession: false,
        error: 'No se pudo crear la cuenta. Si ya tienes una, entra con tu contraseña.',
        errorCode: code,
        traceId: 'traza-1',
      })
    },
  )

  it('signUp manda el token del captcha cuando lo hay', async () => {
    const signUp = vi.fn().mockResolvedValue({ data: { session: null }, error: null })
    const { gateway } = setup({ signUp })

    await gateway.signUp({ ...credentials, captchaToken: 'tok' })

    expect(signUp).toHaveBeenCalledWith({ ...credentials, options: { captchaToken: 'tok' } })
  })

  it('signUp con contraseña débil devuelve el aviso en español, no el de Supabase', async () => {
    // Forma de AuthWeakPasswordError (auth-js): code 'weak_password' y los motivos en `reasons`.
    const error = { code: 'weak_password', reasons: ['length'], message: 'Password should be at least 8 characters.' }
    const { gateway } = setup({ signUp: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error }) })

    expect(await gateway.signUp(credentials)).toEqual({
      hasSession: false,
      error: 'La contraseña no es lo bastante segura: usa al menos 8 caracteres, con letras y números.',
      errorCode: 'weak_password',
      traceId: 'traza-1',
    })
  })

  it('signInWithGoogle redirige de vuelta a la app', async () => {
    const signInWithOAuth = vi.fn().mockResolvedValue({ error: null })
    const { gateway } = setup({ signInWithOAuth })

    expect(await gateway.signInWithGoogle()).toEqual({ error: null, errorCode: null, traceId: 'traza-1' })
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
  })

  it('signOut cierra la sesión en Supabase', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null })
    const { gateway } = setup({ signOut })

    await gateway.signOut()

    expect(signOut).toHaveBeenCalledTimes(1)
  })
})
