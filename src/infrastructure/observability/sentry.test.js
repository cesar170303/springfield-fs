import { describe, expect, it, vi } from 'vitest'
import { initSentry } from './sentry'

const DSN = 'https://public@o1.ingest.de.sentry.io/42'

function fakeSentry() {
  return {
    init: vi.fn(),
    browserTracingIntegration: vi.fn(() => 'tracing'),
    replayIntegration: vi.fn(() => 'replay'),
  }
}

describe('initSentry', () => {
  it('no arranca sin DSN', () => {
    const Sentry = fakeSentry()
    initSentry({ Sentry, dsn: '', dev: true })
    expect(Sentry.init).not.toHaveBeenCalled()
  })

  it('en desarrollo envía por el túnel, con debug', () => {
    const Sentry = fakeSentry()
    initSentry({ Sentry, dsn: DSN, dev: true })
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: DSN,
        tunnel: '/tunnel',
        environment: 'development',
        debug: true,
        integrations: ['tracing', 'replay'],
      }),
    )
  })

  it('en producción va directo a Sentry y sin debug', () => {
    const Sentry = fakeSentry()
    initSentry({ Sentry, dsn: DSN, dev: false })
    const options = Sentry.init.mock.calls[0][0]
    expect(options).toMatchObject({ environment: 'production', debug: false })
    expect(options.tunnel).toBeUndefined()
  })

  // Desde la v11, sin `dataCollection` lo recoge todo, y `sendDefaultPii` ya no existe.
  it('no recoge la IP, las cookies, los cuerpos ni los parámetros de la URL', () => {
    const Sentry = fakeSentry()
    initSentry({ Sentry, dsn: DSN, dev: false })
    expect(Sentry.init.mock.calls[0][0].dataCollection).toEqual({
      userInfo: false,
      cookies: false,
      httpBodies: [],
      urlQueryParams: false,
    })
  })

  it('solo graba la sesión cuando hay un error, con el texto y los medios ocultos', () => {
    const Sentry = fakeSentry()
    initSentry({ Sentry, dsn: DSN, dev: false })
    expect(Sentry.init.mock.calls[0][0]).toMatchObject({ replaysSessionSampleRate: 0, replaysOnErrorSampleRate: 1 })
    expect(Sentry.replayIntegration).toHaveBeenCalledWith({ maskAllText: true, blockAllMedia: true })
  })
})
