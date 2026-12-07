import { describe, expect, it } from 'vitest'
import { sentryTunnelProxy } from './sentry-tunnel.mjs'

describe('sentryTunnelProxy', () => {
  it('sin DSN no hay proxy', () => {
    expect(sentryTunnelProxy('')).toEqual({})
    expect(sentryTunnelProxy(undefined)).toEqual({})
  })

  it('reenvía /tunnel al endpoint de sobres del proyecto del DSN', () => {
    const { '/tunnel': proxy } = sentryTunnelProxy('https://public@o1.ingest.de.sentry.io/42')
    expect(proxy.target).toBe('https://o1.ingest.de.sentry.io')
    expect(proxy.changeOrigin).toBe(true)
    expect(proxy.rewrite('/tunnel')).toBe('/api/42/envelope/')
  })
})
