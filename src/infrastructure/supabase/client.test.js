import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('cliente de Supabase', () => {
  it('en los tests usa variables falsas, nunca el proyecto real', () => {
    expect(import.meta.env.VITE_SUPABASE_URL).toBe('http://localhost:54321')
    expect(import.meta.env.VITE_SUPABASE_ANON_KEY).toBe('test-anon-key')
  })

  it('exporta un cliente cuando las variables están definidas', async () => {
    const { supabase } = await import('./client')

    expect(typeof supabase.auth.getSession).toBe('function')
    expect(typeof supabase.rpc).toBe('function')
  })

  it('usa el flujo PKCE: tras el login con Google vuelve un código de un solo uso, no los tokens en la URL', async () => {
    const { supabase } = await import('./client')

    expect(supabase.auth.flowType).toBe('pkce')
  })

  it('todas sus peticiones llevan traza, también las de Auth', async () => {
    const send = vi.fn().mockResolvedValue(new Response('{}', { status: 400 }))
    vi.stubGlobal('fetch', send)
    const { supabase, takeAuthTraceId } = await import('./client')

    await supabase.auth.signInWithPassword({ email: 'jugador@example.com', password: 'secreto123' })
    await supabase.from('seasons').select('id')

    const traces = send.mock.calls.map(([, init]) => new Headers(init.headers).get('traceparent'))
    expect(traces).toHaveLength(2)
    expect(traces[0].split('-')[1]).toBe(takeAuthTraceId())
    expect(traces[1]).toMatch(/^00-/)
  })

  it('lanza un error claro si falta la URL', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')

    await expect(import('./client')).rejects.toThrow('Faltan VITE_SUPABASE_URL')
  })

  it('lanza un error claro si falta la anon key', async () => {
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')

    await expect(import('./client')).rejects.toThrow('Faltan VITE_SUPABASE_URL')
  })
})
