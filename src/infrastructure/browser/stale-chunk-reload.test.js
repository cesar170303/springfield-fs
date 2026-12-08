import { describe, expect, it, vi } from 'vitest'
import { reloadOnStaleChunk } from './stale-chunk-reload'

function setup({ now = 1_000_000 } = {}) {
  const win = new EventTarget()
  win.location = { reload: vi.fn() }
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  const clock = { now }
  reloadOnStaleChunk({ window: win, storage, now: () => clock.now })
  const fail = () => {
    const event = new Event('vite:preloadError', { cancelable: true })
    win.dispatchEvent(event)
    return event
  }
  return { win, clock, fail }
}

describe('reloadOnStaleChunk', () => {
  it('recarga la página cuando falla la descarga de una pantalla tras un despliegue', () => {
    const { win, fail } = setup()

    const event = fail()

    expect(win.location.reload).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
  })

  it('no entra en bucle si vuelve a fallar justo después de recargar', () => {
    const { win, clock, fail } = setup()
    fail()
    clock.now += 2_000

    const event = fail()

    expect(win.location.reload).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(false)
  })

  it('vuelve a recargar si el fallo llega mucho después (otro despliegue)', () => {
    const { win, clock, fail } = setup()
    fail()
    clock.now += 60_000

    fail()

    expect(win.location.reload).toHaveBeenCalledTimes(2)
  })
})
