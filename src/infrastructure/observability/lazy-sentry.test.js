import { describe, expect, it, vi } from 'vitest'
import { createLazySentry } from './lazy-sentry'

function fakeSentry() {
  const handle = vi.fn()
  return { handle, Sentry: { reactErrorHandler: vi.fn(() => handle) } }
}

describe('createLazySentry', () => {
  it('guarda los errores de React que llegan antes de cargar Sentry y los envía al cargar', async () => {
    const { Sentry, handle } = fakeSentry()
    let resolve
    const lazy = createLazySentry(() => new Promise((r) => (resolve = r)))
    const onError = lazy.reactErrorHandler()

    onError(new Error('pronto'), { componentStack: 'A' })
    expect(handle).not.toHaveBeenCalled()

    resolve(Sentry)
    await lazy.ready
    expect(handle).toHaveBeenCalledWith(new Error('pronto'), { componentStack: 'A' })
  })

  it('con Sentry ya cargado, envía el error directamente', async () => {
    const { Sentry, handle } = fakeSentry()
    const lazy = createLazySentry(() => Promise.resolve(Sentry))
    await lazy.ready

    lazy.reactErrorHandler()(new Error('tarde'), {})
    expect(handle).toHaveBeenCalledTimes(1)
  })

  it('si Sentry no carga (sin red, bloqueador), los errores no rompen la app', async () => {
    const lazy = createLazySentry(() => Promise.reject(new Error('bloqueado')))
    await lazy.ready

    expect(() => lazy.reactErrorHandler()(new Error('x'), {})).not.toThrow()
  })
})
