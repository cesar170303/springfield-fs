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

  it('requestRecoveryCode pide el correo con el token del captcha', async () => {
    const resetPasswordForEmail = vi.fn().mockResolvedValue({ data: {}, error: null })
    const { gateway } = setup({ resetPasswordForEmail })

    expect(await gateway.requestRecoveryCode({ email: 'jugador@example.com', captchaToken: 't' })).toEqual({
      error: null,
      errorCode: null,
      traceId: 'traza-1',
    })
    expect(resetPasswordForEmail).toHaveBeenCalledWith('jugador@example.com', { captchaToken: 't' })
  })

  describe('resetPassword', () => {
    const recovery = { email: 'jugador@example.com', code: '482913', password: 'nueva1234' }

    // Como auth-js: canjear el código abre sesión y lo anuncia; cambiar la contraseña anuncia USER_UPDATED.
    function setupRecovery({ verifyError = null, updateErrors = [] } = {}) {
      let emit
      const errors = [...updateErrors]
      const auth = {
        onAuthStateChange: vi.fn((callback) => {
          emit = callback
          return { data: { subscription: { unsubscribe: vi.fn() } } }
        }),
        verifyOtp: vi.fn(async () => {
          if (!verifyError) emit('PASSWORD_RECOVERY', session)
          return { data: {}, error: verifyError }
        }),
        updateUser: vi.fn(async () => {
          const error = errors.shift() ?? null
          if (!error) emit('USER_UPDATED', session)
          return { data: {}, error }
        }),
        signInWithPassword: vi.fn(async () => {
          emit('SIGNED_IN', session)
          return { data: {}, error: null }
        }),
      }
      const { gateway } = setup(auth)
      const listener = vi.fn()
      gateway.onSessionChange(listener)
      return { auth, gateway, listener }
    }

    it('canjea el código, guarda la contraseña y entonces avisa de la sesión', async () => {
      const { auth, gateway, listener } = setupRecovery()

      expect(await gateway.resetPassword(recovery)).toEqual({ error: null, errorCode: null, traceId: 'traza-1' })
      expect(auth.verifyOtp).toHaveBeenCalledWith({ email: recovery.email, token: '482913', type: 'recovery' })
      expect(auth.updateUser).toHaveBeenCalledWith({ password: 'nueva1234' })
      expect(listener).toHaveBeenCalledTimes(1)
    })

    it('con un código malo o caducado lo dice y no toca la contraseña', async () => {
      const { auth, gateway } = setupRecovery({ verifyError: { code: 'otp_expired', message: 'English text' } })

      expect(await gateway.resetPassword(recovery)).toMatchObject({
        error: 'El código no es correcto o ha caducado. Revísalo o pide otro.',
        errorCode: 'otp_expired',
      })
      expect(auth.updateUser).not.toHaveBeenCalled()
    })

    it('si la contraseña no vale, no entra todavía, y al reintentar no gasta otra vez el código', async () => {
      const { auth, gateway, listener } = setupRecovery({ updateErrors: [{ code: 'same_password', message: 'x' }] })

      expect((await gateway.resetPassword(recovery)).error).toBe('Esa ya era tu contraseña. Elige una distinta.')
      expect(listener).not.toHaveBeenCalled()

      expect((await gateway.resetPassword({ ...recovery, password: 'otra12345' })).error).toBeNull()
      expect(auth.verifyOtp).toHaveBeenCalledTimes(1)
      expect(listener).toHaveBeenCalledTimes(1)
    })

    it('el código canjeado para un correo no sirve para cambiar la contraseña de otro', async () => {
      const { auth, gateway } = setupRecovery({ updateErrors: [{ code: 'weak_password', message: 'x' }] })

      await gateway.resetPassword(recovery)
      await gateway.resetPassword({ ...recovery, email: 'otro@example.com' })

      expect(auth.verifyOtp).toHaveBeenCalledTimes(2)
    })

    it('tras dejarlo a medias, entrar con contraseña sí abre la app', async () => {
      const { gateway, listener } = setupRecovery({ updateErrors: [{ code: 'weak_password', message: 'x' }] })

      await gateway.resetPassword(recovery)
      await gateway.signInWithPassword(credentials)

      expect(listener).toHaveBeenCalledTimes(1)
    })
  })

  it('signOut cierra la sesión en Supabase', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null })
    const { gateway } = setup({ signOut })

    await gateway.signOut()

    expect(signOut).toHaveBeenCalledTimes(1)
  })
})
