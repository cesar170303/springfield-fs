import { describe, expect, it } from 'vitest'
import { accessEvent, helpCode } from './access-event'

const TRACE = '5afe0c12aabbccddeeff001122334455'
const base = {
  event: 'access.sign_in.failed',
  method: 'email',
  errorCode: 'invalid_credentials',
  traceId: TRACE,
  correlationId: '0b8e1234-0000-4000-8000-000000000000',
  now: new Date('2026-12-25T10:00:00Z'),
}

describe('evento de acceso', () => {
  it('lleva los campos del registro estructurado', () => {
    expect(accessEvent(base)).toEqual({
      timestamp: '2026-12-25T10:00:00.000Z',
      level: 'warn',
      event: 'access.sign_in.failed',
      login_method: 'email',
      error_code: 'invalid_credentials',
      trace_id: TRACE,
      correlation_id: '0b8e1234-0000-4000-8000-000000000000',
      help_code: '5AFE-0C12',
    })
  })

  it('nunca copia datos personales ni secretos, aunque se los pasen', () => {
    const entry = accessEvent({ ...base, email: 'jugador@example.com', password: 'secreto123', captchaToken: 'tok' })

    expect(JSON.stringify(entry)).not.toMatch(/jugador@example\.com|secreto123|tok"/)
  })

  it.each([
    ['access.sign_in.succeeded', null, 'info'],
    ['access.sign_in.started', null, 'info'],
    ['access.sign_in.failed', 'offline', 'warn'],
    ['access.sign_up.failed', 'server_error', 'error'],
  ])('%s con %s es de nivel %s', (event, errorCode, level) => {
    expect(accessEvent({ ...base, event, errorCode }).level).toBe(level)
  })

  // `error_code` puede venir de la URL, que la escribe cualquiera.
  it.each(['jugador@example.com', '<script>', 'a'.repeat(65), 'con espacios'])(
    'un código de error con otra forma (%s) queda como unknown',
    (errorCode) => {
      expect(accessEvent({ ...base, errorCode }).error_code).toBe('unknown')
    },
  )

  it('sin petición al servidor, el código de ayuda sale del recorrido', () => {
    expect(accessEvent({ ...base, traceId: null })).toMatchObject({ trace_id: null, help_code: '0B8E-1234' })
  })
})

describe('código de ayuda', () => {
  it('son los 8 primeros caracteres, en mayúsculas y en dos grupos', () => {
    expect(helpCode(TRACE)).toBe('5AFE-0C12')
  })
})
