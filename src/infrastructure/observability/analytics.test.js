import { describe, expect, it, vi } from 'vitest'
import { initAnalytics } from './analytics'

describe('initAnalytics', () => {
  it('en Vercel carga Web Analytics en modo producción (sin cookies)', () => {
    const inject = vi.fn()
    initAnalytics({ inject, enabled: 'on' })
    expect(inject).toHaveBeenCalledWith({ mode: 'production' })
  })

  it('fuera de Vercel (local, tests, CI) no carga nada', () => {
    const inject = vi.fn()
    initAnalytics({ inject, enabled: '' })
    initAnalytics({ inject, enabled: undefined })
    expect(inject).not.toHaveBeenCalled()
  })
})
