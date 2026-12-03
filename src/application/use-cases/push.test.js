import { describe, expect, it, vi } from 'vitest'
import { createPushUseCases } from './push'

const subscription = { endpoint: 'https://push.example.com/1', p256dh: 'k', auth: 'a' }

function setup({ permission = 'default', current = null, requested = 'granted', isIos = false } = {}) {
  const pushDevice = {
    capabilities: vi.fn(() => ({
      hasServiceWorker: true,
      hasPushManager: true,
      isIos,
      isStandalone: false,
      permission,
    })),
    requestPermission: vi.fn().mockResolvedValue(requested),
    getSubscription: vi.fn().mockResolvedValue(current),
    subscribe: vi.fn().mockResolvedValue(subscription),
    unsubscribe: vi.fn().mockResolvedValue(undefined),
  }
  const pushRepository = { save: vi.fn().mockResolvedValue(undefined), remove: vi.fn().mockResolvedValue(undefined) }
  const useCases = createPushUseCases({ pushDevice, pushRepository, vapidPublicKey: 'AQID' })
  return { pushDevice, pushRepository, useCases }
}

describe('casos de uso de los avisos push', () => {
  it('getPushState: sin suscripción, se pueden activar pero están apagados', async () => {
    const { useCases } = setup()

    expect(await useCases.getPushState()).toEqual({ support: 'ready', enabled: false })
  })

  it('getPushState: con permiso y suscripción, están encendidos y se vuelve a guardar (el navegador puede renovarla)', async () => {
    const { useCases, pushRepository } = setup({ permission: 'granted', current: subscription })

    expect(await useCases.getPushState()).toEqual({ support: 'ready', enabled: true })
    expect(pushRepository.save).toHaveBeenCalledWith(subscription)
  })

  it('getPushState: si volver a guardar falla, siguen encendidos (se reintentará al abrir la app)', async () => {
    const { useCases, pushRepository } = setup({ permission: 'granted', current: subscription })
    pushRepository.save.mockRejectedValue(new Error('sin red'))

    expect(await useCases.getPushState()).toEqual({ support: 'ready', enabled: true })
  })

  it('getPushState: en iPhone sin instalar no pregunta al navegador por la suscripción', async () => {
    const { useCases, pushDevice } = setup({ isIos: true })

    expect(await useCases.getPushState()).toEqual({ support: 'install-first', enabled: false })
    expect(pushDevice.getSubscription).not.toHaveBeenCalled()
  })

  it('sin clave VAPID configurada, los avisos no se ofrecen', async () => {
    const { pushDevice, pushRepository } = setup()
    const useCases = createPushUseCases({ pushDevice, pushRepository, vapidPublicKey: '' })

    expect(await useCases.getPushState()).toEqual({ support: 'unsupported', enabled: false })
  })

  it('enablePush pide permiso, suscribe el dispositivo con la clave VAPID y lo guarda', async () => {
    const { useCases, pushDevice, pushRepository } = setup()

    expect(await useCases.enablePush()).toEqual({ support: 'ready', enabled: true })
    expect(pushDevice.subscribe).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]))
    expect(pushRepository.save).toHaveBeenCalledWith(subscription)
  })

  it('enablePush: si el usuario dice que no, no suscribe nada', async () => {
    const { useCases, pushDevice } = setup({ requested: 'denied' })

    expect(await useCases.enablePush()).toEqual({ support: 'denied', enabled: false })
    expect(pushDevice.subscribe).not.toHaveBeenCalled()
  })

  it('enablePush: si cierra el aviso sin elegir, sigue apagado', async () => {
    const { useCases } = setup({ requested: 'default' })

    expect(await useCases.enablePush()).toEqual({ support: 'ready', enabled: false })
  })

  it('enablePush: si guardar falla, deshace la suscripción para no dejar el dispositivo a medias', async () => {
    const { useCases, pushDevice, pushRepository } = setup()
    pushRepository.save.mockRejectedValue(new Error('sin red'))

    await expect(useCases.enablePush()).rejects.toThrow('No se han podido activar los avisos. Inténtalo de nuevo.')
    expect(pushDevice.unsubscribe).toHaveBeenCalled()
  })

  it('disablePush borra la suscripción de la base de datos y después la del navegador', async () => {
    const { useCases, pushDevice, pushRepository } = setup({ permission: 'granted', current: subscription })

    expect(await useCases.disablePush()).toEqual({ support: 'ready', enabled: false })
    expect(pushRepository.remove).toHaveBeenCalledWith(subscription.endpoint)
    expect(pushDevice.unsubscribe).toHaveBeenCalled()
  })

  it('disablePush: si la base de datos falla, no toca el navegador y lo dice', async () => {
    const { useCases, pushDevice, pushRepository } = setup({ permission: 'granted', current: subscription })
    pushRepository.remove.mockRejectedValue(new Error('sin red'))

    await expect(useCases.disablePush()).rejects.toThrow('No se han podido desactivar los avisos. Inténtalo de nuevo.')
    expect(pushDevice.unsubscribe).not.toHaveBeenCalled()
  })

  it('disablePush sin suscripción no hace nada', async () => {
    const { useCases, pushRepository } = setup()

    await useCases.disablePush()
    expect(pushRepository.remove).not.toHaveBeenCalled()
  })
})
