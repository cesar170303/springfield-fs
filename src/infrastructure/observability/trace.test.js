import { describe, expect, it, vi } from 'vitest'
import { createTracer } from './trace'

const AUTH_URL = 'https://x.supabase.co/auth/v1/token?grant_type=password'
const REST_URL = 'https://x.supabase.co/rest/v1/seasons'

function setup() {
  const send = vi.fn().mockResolvedValue('respuesta')
  const tracer = createTracer(send)
  const traceparent = (call) => send.mock.calls[call][1].headers.get('traceparent')
  return { send, tracer, traceparent }
}

describe('trazas de las peticiones', () => {
  it('añade un traceparent W3C válido y devuelve la respuesta tal cual', async () => {
    const { tracer, traceparent } = setup()

    expect(await tracer.fetch(REST_URL)).toBe('respuesta')
    expect(traceparent(0)).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/)
  })

  it('cada petición lleva una traza distinta', async () => {
    const { tracer, traceparent } = setup()

    await tracer.fetch(REST_URL)
    await tracer.fetch(REST_URL)

    expect(traceparent(0)).not.toBe(traceparent(1))
  })

  it('conserva el método, el cuerpo y las cabeceras que ya había', async () => {
    const { send, tracer } = setup()

    await tracer.fetch(AUTH_URL, { method: 'POST', body: '{}', headers: { apikey: 'clave' } })

    const init = send.mock.calls[0][1]
    expect(init).toMatchObject({ method: 'POST', body: '{}' })
    expect(init.headers.get('apikey')).toBe('clave')
  })

  it('takeAuthTraceId da la traza de la última petición a Auth, una sola vez', async () => {
    const { tracer, traceparent } = setup()

    await tracer.fetch(AUTH_URL)
    await tracer.fetch(REST_URL)

    expect(tracer.takeAuthTraceId()).toBe(traceparent(0).split('-')[1])
    expect(tracer.takeAuthTraceId()).toBeNull()
  })

  it('sin red, la traza del intento se conserva: hace falta para el código de ayuda', async () => {
    const { send, tracer } = setup()
    send.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(tracer.fetch(AUTH_URL)).rejects.toThrow('Failed to fetch')
    expect(tracer.takeAuthTraceId()).toMatch(/^[0-9a-f]{32}$/)
  })
})
