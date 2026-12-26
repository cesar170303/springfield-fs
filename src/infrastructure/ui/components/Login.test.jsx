import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Login from './Login'
import { UseCasesContext } from '../use-cases-context'

// Casos de uso falsos: Login solo conoce lo que estos devuelven, no Supabase.
function renderLogin(overrides = {}) {
  const useCases = {
    signInWithPassword: vi.fn().mockResolvedValue({ error: null }),
    signUp: vi.fn().mockResolvedValue({ status: 'signed-in', message: null }),
    signInWithGoogle: vi.fn().mockResolvedValue({ error: null }),
    requestRecoveryCode: vi.fn().mockResolvedValue({ error: null }),
    resetPassword: vi.fn().mockResolvedValue({ error: null }),
    reportAccessFailure: vi.fn().mockReturnValue('0B8E-1234'),
    ...overrides,
  }
  render(
    <UseCasesContext.Provider value={useCases}>
      <Login />
    </UseCasesContext.Provider>,
  )
  return useCases
}

async function fillForm(email = 'jugador@example.com', password = 'secreto123') {
  await userEvent.type(screen.getByPlaceholderText('Correo'), email)
  await userEvent.type(screen.getByPlaceholderText('Contraseña'), password)
}

describe('Login', () => {
  it('al volver de confirmar el correo en otro navegador, avisa y limpia la URL', () => {
    window.history.replaceState(null, '', '/?code=abc')

    renderLogin()

    expect(screen.getByRole('status')).toHaveTextContent('Correo confirmado. Entra con tu contraseña.')
    expect(window.location.search).toBe('')
  })

  it('inicia sesión con el correo y la contraseña escritos', async () => {
    const useCases = renderLogin()

    await fillForm('jugador@example.com', 'secreto123')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(useCases.signInWithPassword).toHaveBeenCalledWith({ email: 'jugador@example.com', password: 'secreto123' })
    expect(useCases.signUp).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('muestra el error al iniciar sesión', async () => {
    renderLogin({ signInWithPassword: vi.fn().mockResolvedValue({ error: 'Invalid login credentials' }) })

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid login credentials')
  })

  it('tras un fallo da el código de ayuda, dentro del mismo aviso, y lo quita al volver a probar', async () => {
    const signInWithPassword = vi
      .fn()
      .mockResolvedValueOnce({ error: 'Correo o contraseña incorrectos.', helpCode: '5AFE-0C12' })
      .mockReturnValueOnce(new Promise(() => {}))
    renderLogin({ signInWithPassword })

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('5AFE-0C12')

    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(screen.queryByText(/5AFE-0C12/)).not.toBeInTheDocument()
  })

  it('también da el código si falla el registro', async () => {
    renderLogin({
      signUp: vi.fn().mockResolvedValue({ status: 'error', message: 'No se pudo.', helpCode: '5AFE-0C12' }),
    })

    await userEvent.click(screen.getByRole('button', { name: '¿No tienes cuenta? Regístrate' }))
    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('5AFE-0C12')
  })

  it('al volver de un enlace caducado, lo registra y da el código', () => {
    window.history.replaceState(null, '', '/?error=access_denied&error_code=otp_expired')

    const useCases = renderLogin()

    expect(useCases.reportAccessFailure).toHaveBeenCalledTimes(1)
    expect(useCases.reportAccessFailure).toHaveBeenCalledWith({ stage: 'redirect', errorCode: 'otp_expired' })
    expect(screen.getByRole('alert')).toHaveTextContent('0B8E-1234')
  })

  it('«Correo confirmado» no es un fallo para el usuario: se registra, pero sin código', () => {
    window.history.replaceState(null, '', '/?code=abc')

    const useCases = renderLogin()

    expect(useCases.reportAccessFailure).toHaveBeenCalledWith({ stage: 'redirect', errorCode: 'code_not_exchanged' })
    expect(screen.getByRole('status')).not.toHaveTextContent('0B8E-1234')
  })

  it('deshabilita el botón mientras se envía el formulario', async () => {
    renderLogin({ signInWithPassword: vi.fn().mockReturnValue(new Promise(() => {})) }) // nunca termina

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()
  })

  it('al cambiar a "Regístrate" crea la cuenta en vez de iniciar sesión', async () => {
    const useCases = renderLogin()

    await userEvent.click(screen.getByRole('button', { name: '¿No tienes cuenta? Regístrate' }))
    await fillForm('nuevo@example.com', 'secreto123')
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(useCases.signUp).toHaveBeenCalledWith({ email: 'nuevo@example.com', password: 'secreto123' })
    expect(useCases.signInWithPassword).not.toHaveBeenCalled()
  })

  it('si hay que confirmar el correo, lo dice como aviso (no como error) y deja volver a entrar', async () => {
    renderLogin({
      signUp: vi.fn().mockResolvedValue({
        status: 'confirmation-required',
        message: 'Revisa tu correo para confirmar la cuenta.',
      }),
    })

    await userEvent.click(screen.getByRole('button', { name: '¿No tienes cuenta? Regístrate' }))
    await fillForm('nuevo@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent('Revisa tu correo')
    expect(notice).toHaveTextContent('nuevo@example.com')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Ir a entrar' }))
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('un error del registro sigue saliendo como alerta', async () => {
    renderLogin({
      signUp: vi.fn().mockResolvedValue({ status: 'error', message: 'No se pudo crear la cuenta.' }),
    })

    await userEvent.click(screen.getByRole('button', { name: '¿No tienes cuenta? Regístrate' }))
    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo crear la cuenta.')
  })

  // jsdom nunca marca un campo como demasiado corto (no distingue a una persona de un script), así que se
  // comprueba la regla que aplica el navegador. El bloqueo de verdad se prueba en el navegador.
  it('al registrarse pide una contraseña de al menos 8 caracteres, el mínimo de Auth en la nube', async () => {
    renderLogin()

    await userEvent.click(screen.getByRole('button', { name: '¿No tienes cuenta? Regístrate' }))

    expect(screen.getByPlaceholderText('Contraseña')).toHaveAttribute('minlength', '8')
  })

  // Supabase Auth rechaza las de más de 72 (límite de bcrypt) con un error genérico: el campo no deja escribir más.
  it('al registrarse no deja escribir una contraseña de más de 72 caracteres, el máximo de Auth', async () => {
    renderLogin()

    await userEvent.click(screen.getByRole('button', { name: '¿No tienes cuenta? Regístrate' }))

    expect(screen.getByPlaceholderText('Contraseña')).toHaveAttribute('maxlength', '72')
  })

  it('al entrar no limita la longitud: hay cuentas de antes con contraseñas de 6 o 7 caracteres', () => {
    renderLogin()

    expect(screen.getByPlaceholderText('Contraseña')).not.toHaveAttribute('minlength')
  })

  it('continúa con Google', async () => {
    const useCases = renderLogin()

    await userEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }))

    expect(useCases.signInWithGoogle).toHaveBeenCalledTimes(1)
  })

  it('muestra el error de Google si falla', async () => {
    renderLogin({
      signInWithGoogle: vi.fn().mockResolvedValue({ error: 'provider is not enabled', helpCode: '5AFE-0C12' }),
    })

    await userEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/provider is not enabled.*5AFE-0C12/)
  })
})

describe('recuperar la contraseña', () => {
  const click = (name) => userEvent.click(screen.getByRole('button', { name }))

  async function askForCode() {
    await userEvent.type(screen.getByPlaceholderText('Correo'), 'jugador@example.com')
    await click('¿Has olvidado tu contraseña?')
    await click('Enviar código')
  }

  it('pide el código con el correo ya escrito y no dice si tiene cuenta', async () => {
    const useCases = renderLogin()

    await askForCode()

    expect(useCases.requestRecoveryCode).toHaveBeenCalledWith({ email: 'jugador@example.com' })
    expect(screen.getByRole('heading', { name: 'Revisa tu correo' })).toBeInTheDocument()
    expect(screen.getByText(/^Si/)).toHaveTextContent('Si jugador@example.com tiene cuenta, le ha llegado un código.')
  })

  it('manda el código y la contraseña nueva; el código se puede pegar con espacios', async () => {
    const useCases = renderLogin()

    await askForCode()
    expect(screen.getByPlaceholderText('Código')).toHaveFocus()
    await userEvent.paste(' 482 913 ')
    await userEvent.type(screen.getByPlaceholderText('Contraseña nueva'), 'nueva1234')
    await click('Guardar y entrar')

    expect(useCases.resetPassword).toHaveBeenCalledWith({
      email: 'jugador@example.com',
      code: '482913',
      password: 'nueva1234',
    })
  })

  it('no gasta el código con una contraseña que Supabase rechazaría', async () => {
    const useCases = renderLogin()

    await askForCode()
    await userEvent.type(screen.getByPlaceholderText('Código'), '482913')
    await userEvent.type(screen.getByPlaceholderText('Contraseña nueva'), 'sololetras')
    await click('Guardar y entrar')

    expect(useCases.resetPassword).not.toHaveBeenCalled()
  })

  it('si el código no vale, lo dice con el código de ayuda y deja pedir otro', async () => {
    renderLogin({
      resetPassword: vi.fn().mockResolvedValue({ error: 'El código no es correcto.', helpCode: '5AFE-0C12' }),
    })

    await askForCode()
    await userEvent.type(screen.getByPlaceholderText('Código'), '000000')
    await userEvent.type(screen.getByPlaceholderText('Contraseña nueva'), 'nueva1234')
    await click('Guardar y entrar')
    expect(await screen.findByRole('alert')).toHaveTextContent(/El código no es correcto.*5AFE-0C12/)

    await click('Enviar otro código')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByPlaceholderText('Correo')).toHaveValue('jugador@example.com')
  })

  it('si no se puede enviar, se queda en el correo y lo dice', async () => {
    renderLogin({ requestRecoveryCode: vi.fn().mockResolvedValue({ error: 'Demasiados intentos.' }) })

    await askForCode()

    expect(await screen.findByRole('alert')).toHaveTextContent('Demasiados intentos.')
    expect(screen.getByRole('button', { name: 'Enviar código' })).toBeInTheDocument()
  })

  it('se puede volver a entrar', async () => {
    renderLogin()

    await click('¿Has olvidado tu contraseña?')
    await click('Volver a entrar')

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })
})

// Turnstile falso: `render` da un token al momento, como cuando Cloudflare no necesita preguntar nada.
function fakeTurnstile() {
  let n = 0
  const turnstile = {
    render: vi.fn((_el, options) => {
      n += 1
      options.callback(`token-${n}`)
      return `widget-${n}`
    }),
    remove: vi.fn(),
  }
  vi.stubGlobal('turnstile', turnstile)
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key')
  return turnstile
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('Login con Turnstile', () => {
  it('sin clave de Turnstile (local y tests) no pinta el widget ni manda token', async () => {
    const useCases = renderLogin()

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(screen.queryByTestId('turnstile')).not.toBeInTheDocument()
    expect(useCases.signInWithPassword).toHaveBeenCalledWith({ email: 'jugador@example.com', password: 'secreto123' })
  })

  it('al entrar manda el token del captcha', async () => {
    const turnstile = fakeTurnstile()
    const useCases = renderLogin()

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(turnstile.render).toHaveBeenCalledWith(
      screen.getByTestId('turnstile'),
      expect.objectContaining({ sitekey: 'site-key' }),
    )
    expect(useCases.signInWithPassword).toHaveBeenCalledWith({
      email: 'jugador@example.com',
      password: 'secreto123',
      captchaToken: 'token-1',
    })
  })

  it('al registrarse manda el token del captcha', async () => {
    fakeTurnstile()
    const useCases = renderLogin()

    await userEvent.click(screen.getByRole('button', { name: '¿No tienes cuenta? Regístrate' }))
    await fillForm('nuevo@example.com', 'secreto123')
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(useCases.signUp).toHaveBeenCalledWith(
      expect.objectContaining({ captchaToken: expect.stringMatching(/^token-/) }),
    )
  })

  it('pedir el código manda el token del captcha; ponerlo no lo necesita', async () => {
    fakeTurnstile()
    const useCases = renderLogin()

    await userEvent.type(screen.getByPlaceholderText('Correo'), 'jugador@example.com')
    await userEvent.click(screen.getByRole('button', { name: '¿Has olvidado tu contraseña?' }))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar código' }))

    expect(useCases.requestRecoveryCode).toHaveBeenCalledWith({
      email: 'jugador@example.com',
      captchaToken: expect.stringMatching(/^token-/),
    })
    expect(screen.queryByTestId('turnstile')).not.toBeInTheDocument()
  })

  it('cada token se usa una vez: tras enviar, pide otro', async () => {
    const turnstile = fakeTurnstile()
    const useCases = renderLogin({
      signInWithPassword: vi.fn().mockResolvedValue({ error: 'Correo o contraseña incorrectos.' }),
    })

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await screen.findByRole('alert')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(turnstile.remove).toHaveBeenCalledWith('widget-1')
    expect(useCases.signInWithPassword).toHaveBeenLastCalledWith(expect.objectContaining({ captchaToken: 'token-2' }))
  })

  it('sin token todavía no envía y lo explica', async () => {
    const turnstile = fakeTurnstile()
    turnstile.render.mockImplementation(() => 'widget-1') // Cloudflare aún no ha respondido
    const useCases = renderLogin()

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(useCases.signInWithPassword).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Comprobando que no eres un robot')
  })

  it('si Cloudflare da error, lo dice y no deja el botón esperando', async () => {
    const turnstile = fakeTurnstile()
    turnstile.render.mockImplementation((_el, options) => {
      options['error-callback']('110200')
      return 'widget-1'
    })
    const useCases = renderLogin()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /No se pudo cargar la comprobación anti-robots.*0B8E-1234/,
    )
    expect(useCases.reportAccessFailure).toHaveBeenCalledWith({ stage: 'captcha', errorCode: 'captcha_unavailable' })
  })

  it('enlaza la privacidad y los términos', () => {
    renderLogin()

    expect(screen.getByRole('link', { name: 'Privacidad' })).toHaveAttribute('href', '/privacidad')
    expect(screen.getByRole('link', { name: 'Términos' })).toHaveAttribute('href', '/terminos')
  })
})
