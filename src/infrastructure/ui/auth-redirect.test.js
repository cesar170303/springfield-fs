import { describe, expect, it } from 'vitest'
import { authRedirectNotice } from './auth-redirect'

describe('aviso al volver de un enlace de Auth', () => {
  it('sin nada en la URL no hay aviso', () => {
    expect(authRedirectNotice({ search: '?temporada=1', hash: '' })).toBeNull()
  })

  it('con ?code= y sin sesión, el correo se confirmó en otro navegador: que entre con su contraseña', () => {
    expect(authRedirectNotice({ search: '?code=abc', hash: '' })).toEqual({
      tone: 'info',
      text: 'Correo confirmado. Entra con tu contraseña.',
      errorCode: 'code_not_exchanged',
    })
  })

  it('un enlace caducado o ya usado lo explica', () => {
    const search = '?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid'
    expect(authRedirectNotice({ search, hash: '' })).toEqual({
      tone: 'error',
      text: 'El enlace ha caducado o ya se usó. Entra con tu contraseña o vuelve a registrarte para recibir otro.',
      errorCode: 'otp_expired',
    })
  })

  it('cualquier otro error del enlace da una frase genérica, sin el texto de Supabase', () => {
    expect(authRedirectNotice({ search: '', hash: '#error=server_error&error_description=Boom' })).toEqual({
      tone: 'error',
      text: 'No se pudo completar el acceso. Vuelve a intentarlo.',
      errorCode: 'server_error',
    })
  })
})
