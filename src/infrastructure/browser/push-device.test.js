import { describe, expect, it, vi } from 'vitest'
import { createBrowserPushDevice } from './push-device'

const browserSubscription = {
  toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'k', auth: 'a' } }),
  unsubscribe: vi.fn().mockResolvedValue(true),
}

function setup({ userAgent = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140', standalone = false, current = null } = {}) {
  const pushManager = {
    getSubscription: vi.fn().mockResolvedValue(current),
    subscribe: vi.fn().mockResolvedValue(browserSubscription),
  }
  const registration = { pushManager }
  const navigator = {
    userAgent,
    platform: 'Win32',
    maxTouchPoints: 0,
    serviceWorker: { ready: Promise.resolve(registration), getRegistration: vi.fn().mockResolvedValue(registration) },
  }
  const window = {
    PushManager: function PushManager() {},
    Notification: { permission: 'default', requestPermission: vi.fn().mockResolvedValue('granted') },
    matchMedia: (query) => ({ matches: standalone && query === '(display-mode: standalone)' }),
  }
  return { pushManager, navigator, window, device: createBrowserPushDevice({ navigator, window }) }
}

describe('dispositivo push del navegador', () => {
  it('Chrome en el PC: tiene service worker y Web Push, y no es iPhone', () => {
    expect(setup().device.capabilities()).toEqual({
      hasServiceWorker: true,
      hasPushManager: true,
      isIos: false,
      isStandalone: false,
      permission: 'default',
    })
  })

  it('reconoce el iPhone y si la app está en la pantalla de inicio', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'
    expect(setup({ userAgent: iphone }).device.capabilities()).toMatchObject({ isIos: true, isStandalone: false })
    expect(setup({ userAgent: iphone, standalone: true }).device.capabilities()).toMatchObject({ isStandalone: true })
  })

  it('reconoce el iPad, que dice ser un Mac con pantalla táctil', () => {
    const { navigator, window } = setup()
    const ipad = {
      ...navigator,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      platform: 'MacIntel',
      maxTouchPoints: 5,
    }
    expect(createBrowserPushDevice({ navigator: ipad, window }).capabilities().isIos).toBe(true)
  })

  it('sin Web Push ni Notification (navegador antiguo), lo dice sin romperse', () => {
    const device = createBrowserPushDevice({
      navigator: { userAgent: '' },
      window: { matchMedia: () => ({ matches: false }) },
    })
    expect(device.capabilities()).toMatchObject({
      hasServiceWorker: false,
      hasPushManager: false,
      permission: 'default',
    })
  })

  it('pide permiso al navegador', async () => {
    const { device, window } = setup()
    expect(await device.requestPermission()).toBe('granted')
    expect(window.Notification.requestPermission).toHaveBeenCalled()
  })

  it('suscribe con avisos siempre visibles y la clave VAPID, y devuelve endpoint y claves', async () => {
    const { device, pushManager } = setup()
    const key = new Uint8Array([1, 2, 3])

    expect(await device.subscribe(key)).toEqual({ endpoint: 'https://fcm.googleapis.com/x', p256dh: 'k', auth: 'a' })
    expect(pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: key })
  })

  it('da la suscripción actual, o null si no hay (o si aún no hay service worker)', async () => {
    expect(await setup({ current: browserSubscription }).device.getSubscription()).toEqual({
      endpoint: 'https://fcm.googleapis.com/x',
      p256dh: 'k',
      auth: 'a',
    })
    expect(await setup().device.getSubscription()).toBeNull()
    const { navigator, window } = setup()
    navigator.serviceWorker.getRegistration.mockResolvedValue(undefined)
    expect(await createBrowserPushDevice({ navigator, window }).getSubscription()).toBeNull()
  })

  it('se da de baja en el navegador', async () => {
    const { device } = setup({ current: browserSubscription })
    await device.unsubscribe()
    expect(browserSubscription.unsubscribe).toHaveBeenCalled()
  })
})
