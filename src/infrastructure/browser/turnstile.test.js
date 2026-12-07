import { afterEach, describe, expect, it, vi } from 'vitest'

const scripts = () => document.head.querySelectorAll('script[src*="challenges.cloudflare.com"]')

afterEach(() => {
  scripts().forEach((s) => s.remove())
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('carga de Turnstile', () => {
  it('añade el script oficial una sola vez y devuelve window.turnstile al cargar', async () => {
    const { loadTurnstile } = await import('./turnstile')

    const first = loadTurnstile()
    const second = loadTurnstile()
    expect(scripts()).toHaveLength(1)
    expect(scripts()[0].src).toBe('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit')

    const turnstile = { render: vi.fn() }
    vi.stubGlobal('turnstile', turnstile)
    scripts()[0].onload()
    expect(await first).toBe(turnstile)
    expect(await second).toBe(turnstile)
  })

  it('si el script falla, lo quita y deja reintentar', async () => {
    const { loadTurnstile } = await import('./turnstile')

    const attempt = loadTurnstile()
    scripts()[0].onerror()
    await expect(attempt).rejects.toThrow('No se pudo cargar Turnstile')
    expect(scripts()).toHaveLength(0)

    loadTurnstile()
    expect(scripts()).toHaveLength(1)
  })
})
