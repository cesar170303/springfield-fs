import { describe, expect, it, vi } from 'vitest'
import { createAuthUseCases } from './auth'

// Fakes en memoria: cumplen los ports sin tocar Supabase.
function setup(overrides = {}) {
  const authGateway = {
    getSession: vi.fn().mockResolvedValue(null),
    onSessionChange: vi.fn().mockReturnValue(() => {}),
    signInWithPassword: vi.fn().mockResolvedValue({ error: null }),
    signUp: vi.fn().mockResolvedValue({ hasSession: true, error: null }),
    signInWithGoogle: vi.fn().mockResolvedValue({ error: null }),
    requestRecoveryCode: vi.fn().mockResolvedValue({ error: null }),
    resetPassword: vi.fn().mockResolvedValue({ error: null }),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
  const profileRepository = { getById: vi.fn().mockResolvedValue(null), ...overrides }
  const accessLog = { correlationId: () => '0b8e1234-recorrido', write: vi.fn(), ...overrides }
  const useCases = createAuthUseCases({ authGateway, profileRepository, accessLog })
  return { authGateway, profileRepository, accessLog, useCases }
}

const credentials = { email: 'jugador@example.com', password: 'secreto123' }

describe('casos de uso de auth', () => {
  it('getCurrentSession devuelve el usuario de la sesión', async () => {
    const user = { id: 'u1', email: 'jugador@example.com' }
    const { useCases } = setup({ getSession: vi.fn().mockResolvedValue(user) })

    expect(await useCases.getCurrentSession()).toEqual(user)
  })

  it('watchSession avisa de los cambios y devuelve cómo darse de baja', () => {
    const unsubscribe = vi.fn()
    const { useCases, authGateway } = setup({ onSessionChange: vi.fn().mockReturnValue(unsubscribe) })
    const listener = vi.fn()

    const stop = useCases.watchSession(listener)

    expect(authGateway.onSessionChange).toHaveBeenCalledWith(listener)
    expect(stop).toBe(unsubscribe)
  })

  it('getProfile pide el perfil de ese usuario', async () => {
    const profile = { id: 'u1', email: 'jugador@example.com', fullName: 'Jugador', role: 'admin' }
    const { useCases, profileRepository } = setup({ getById: vi.fn().mockResolvedValue(profile) })

    expect(await useCases.getProfile('u1')).toEqual(profile)
    expect(profileRepository.getById).toHaveBeenCalledWith('u1')
  })

  it('signInWithPassword entra con las credenciales y devuelve el error, si lo hay', async () => {
    const { useCases, authGateway } = setup({
      signInWithPassword: vi.fn().mockResolvedValue({ error: 'Invalid login credentials', traceId: '5afe0c12ff' }),
    })

    expect(await useCases.signInWithPassword(credentials)).toEqual({
      error: 'Invalid login credentials',
      helpCode: '5AFE-0C12',
    })
    expect(authGateway.signInWithPassword).toHaveBeenCalledWith(credentials)
  })

  it('signUp: con sesión, el usuario ya está dentro', async () => {
    const { useCases, authGateway } = setup()

    expect(await useCases.signUp(credentials)).toEqual({ status: 'signed-in', message: null, helpCode: null })
    expect(authGateway.signUp).toHaveBeenCalledWith(credentials)
  })

  it('signUp: sin sesión, hay que confirmar el correo', async () => {
    const { useCases } = setup({ signUp: vi.fn().mockResolvedValue({ hasSession: false, error: null }) })

    expect(await useCases.signUp(credentials)).toEqual({
      status: 'confirmation-required',
      message: 'Revisa tu correo para confirmar la cuenta.',
      helpCode: null,
    })
  })

  it('signUp: con error, devuelve su mensaje', async () => {
    const { useCases } = setup({
      signUp: vi.fn().mockResolvedValue({ hasSession: false, error: 'User already registered', traceId: '5afe0c12ff' }),
    })

    expect(await useCases.signUp(credentials)).toEqual({
      status: 'error',
      message: 'User already registered',
      helpCode: '5AFE-0C12',
    })
  })

  it.each(['requestRecoveryCode', 'resetPassword'])('%s devuelve el error y su código de ayuda', async (action) => {
    const outcome = { error: 'No se pudo.', errorCode: 'otp_expired', traceId: '5afe0c12ff' }
    const { useCases, authGateway } = setup({ [action]: vi.fn().mockResolvedValue(outcome) })

    expect(await useCases[action](credentials)).toEqual({ error: 'No se pudo.', helpCode: '5AFE-0C12' })
    expect(authGateway[action]).toHaveBeenCalledWith(credentials)
  })

  it('signInWithGoogle devuelve el error, si lo hay', async () => {
    const { useCases } = setup({ signInWithGoogle: vi.fn().mockResolvedValue({ error: 'provider disabled' }) })

    expect(await useCases.signInWithGoogle()).toEqual({ error: 'provider disabled', helpCode: '0B8E-1234' })
  })

  it('signOut cierra la sesión', async () => {
    const { useCases, authGateway } = setup()

    await useCases.signOut()

    expect(authGateway.signOut).toHaveBeenCalledTimes(1)
  })

  it('signOut quita antes los avisos del dispositivo, para que no le lleguen al siguiente que entre', async () => {
    const calls = []
    const authGateway = { signOut: vi.fn(async () => calls.push('signOut')) }
    const beforeSignOut = vi.fn(async () => calls.push('beforeSignOut'))
    const useCases = createAuthUseCases({ authGateway, profileRepository: {}, beforeSignOut })

    await useCases.signOut()

    expect(calls).toEqual(['beforeSignOut', 'signOut'])
  })

  it('signOut cierra la sesión aunque quitar los avisos falle', async () => {
    const authGateway = { signOut: vi.fn().mockResolvedValue(undefined) }
    const beforeSignOut = vi.fn().mockRejectedValue(new Error('sin red'))
    const useCases = createAuthUseCases({ authGateway, profileRepository: {}, beforeSignOut })

    await useCases.signOut()

    expect(authGateway.signOut).toHaveBeenCalledTimes(1)
  })
})

describe('registro de cada acceso', () => {
  const failed = { error: 'Correo o contraseña incorrectos.', errorCode: 'invalid_credentials', traceId: '5afe0c12ff' }

  it('un acceso fallido queda registrado con su traza y su recorrido', async () => {
    const { useCases, accessLog } = setup({ signInWithPassword: vi.fn().mockResolvedValue(failed) })

    await useCases.signInWithPassword(credentials)

    expect(accessLog.write).toHaveBeenCalledTimes(1)
    expect(accessLog.write).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'access.sign_in.failed',
        login_method: 'email',
        error_code: 'invalid_credentials',
        trace_id: '5afe0c12ff',
        correlation_id: '0b8e1234-recorrido',
      }),
    )
  })

  it.each([
    ['signInWithPassword', 'access.sign_in.succeeded', 'email'],
    ['signUp', 'access.sign_up.succeeded', 'email'],
    ['requestRecoveryCode', 'access.recovery_code.requested', 'email'],
    ['resetPassword', 'access.recovery.succeeded', 'email'],
    ['signInWithGoogle', 'access.sign_in.started', 'google'], // termina en Google: aquí solo sabemos que empieza
  ])('%s sin error registra %s', async (action, event, method) => {
    const { useCases, accessLog } = setup()

    await useCases[action](credentials)

    expect(accessLog.write).toHaveBeenCalledWith(
      expect.objectContaining({ event, login_method: method, error_code: null }),
    )
  })

  it('nunca registra el correo, la contraseña ni el token del captcha', async () => {
    const { useCases, accessLog } = setup({
      signInWithPassword: vi.fn().mockResolvedValue(failed),
      signUp: vi.fn().mockResolvedValue({ hasSession: false, ...failed }),
      resetPassword: vi.fn().mockResolvedValue(failed),
    })

    await useCases.signInWithPassword({ ...credentials, captchaToken: 'token-captcha' })
    await useCases.signUp({ ...credentials, captchaToken: 'token-captcha' })

    await useCases.resetPassword({ ...credentials, code: '482913' })

    expect(accessLog.write).toHaveBeenCalledTimes(3)
    expect(JSON.stringify(accessLog.write.mock.calls)).not.toMatch(/jugador@example|secreto123|token-captcha|482913/)
  })

  it('si el registro falla, se entra igual', async () => {
    const write = vi.fn(() => {
      throw new Error('registro roto')
    })
    const { useCases } = setup({ write })

    expect(await useCases.signInWithPassword(credentials)).toEqual({ error: null, helpCode: null })
  })

  it('reportAccessFailure registra lo que falla fuera del formulario y da su código', () => {
    const { useCases, accessLog } = setup({ takeTraceId: () => null })

    expect(useCases.reportAccessFailure({ stage: 'redirect', errorCode: 'otp_expired' })).toBe('0B8E-1234')
    expect(accessLog.write).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'access.redirect.failed', error_code: 'otp_expired' }),
    )
  })
})
