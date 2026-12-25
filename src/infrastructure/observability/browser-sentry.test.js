import { describe, expect, it } from 'vitest'
import { sentry } from './browser-sentry'

describe('Sentry del navegador', () => {
  it('sin DSN (tests, CI) no carga nada y registrar no rompe la app', async () => {
    await sentry.ready

    expect(() => sentry.log('warn', 'access.sign_in.failed', {})).not.toThrow()
  })
})
