import { describe, expect, it, vi } from 'vitest'
import { createAccessLog } from './access-log'

function memoryStorage() {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}

const entry = { level: 'warn', event: 'access.sign_in.failed', trace_id: 'abc', error_code: null }

describe('registro de accesos', () => {
  it('manda el evento con su nivel, su nombre y la versión de la app, sin campos vacíos', () => {
    const log = vi.fn()
    createAccessLog({ log, storage: memoryStorage(), appVersion: '1.2.3' }).write(entry)

    expect(log).toHaveBeenCalledWith('warn', 'access.sign_in.failed', {
      level: 'warn',
      event: 'access.sign_in.failed',
      trace_id: 'abc',
      app_version: '1.2.3',
    })
  })

  // Sentry cambia por «[Filtered]» cualquier valor que contenga «password», «credentials» o «auth».
  it.each([
    ['invalid_credentials', 'invalid_creds'],
    ['weak_password', 'weak_pass'],
    ['bad_oauth_state', 'bad_google_state'],
    ['otp_expired', 'otp_expired'],
  ])('el motivo %s llega legible a Sentry como %s', (errorCode, sent) => {
    const log = vi.fn()
    createAccessLog({ log, storage: memoryStorage() }).write({ ...entry, error_code: errorCode })

    expect(log.mock.calls[0][2].error_code).toBe(sent)
  })

  it('el correlation_id es el mismo tras recargar la página (vuelta de Google)', () => {
    const storage = memoryStorage()
    const before = createAccessLog({ log: vi.fn(), storage }).correlationId()

    expect(before).toMatch(/^[0-9a-f-]{36}$/)
    expect(createAccessLog({ log: vi.fn(), storage }).correlationId()).toBe(before)
  })

  it('con el almacenamiento bloqueado, el correlation_id vale para esa página', () => {
    const blocked = () => {
      throw new Error('SecurityError')
    }
    const accessLog = createAccessLog({ log: vi.fn(), storage: { getItem: blocked, setItem: blocked } })

    expect(accessLog.correlationId()).toBe(accessLog.correlationId())
  })
})
