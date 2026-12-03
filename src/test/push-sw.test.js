import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

// public/push-sw.js lo carga el service worker de la PWA (importScripts). Aquí se ejecuta con un `self` falso.
const code = readFileSync('public/push-sw.js', 'utf8')

function loadWorker({ windows = [] } = {}) {
  const handlers = {}
  const self = {
    location: { origin: 'https://app.test' },
    addEventListener: (type, handler) => (handlers[type] = handler),
    registration: { showNotification: vi.fn().mockResolvedValue(undefined) },
    clients: { matchAll: vi.fn().mockResolvedValue(windows), openWindow: vi.fn().mockResolvedValue(undefined) },
  }
  new Function('self', code)(self)
  const fire = async (type, event) => {
    let pending
    handlers[type]({ ...event, waitUntil: (promise) => (pending = promise) })
    await pending
  }
  return { self, fire }
}

const pushEvent = (payload) => ({ data: { json: () => payload } })

describe('push-sw.js', () => {
  it('muestra el aviso con su título, texto e icono, y guarda a dónde lleva', async () => {
    const { self, fire } = loadWorker()

    await fire(
      'push',
      pushEvent({ title: 'Votación abierta', body: 'Ya puedes votar.', kind: 'voting_open', matchId: 7 }),
    )

    expect(self.registration.showNotification).toHaveBeenCalledWith(
      'Votación abierta',
      expect.objectContaining({
        body: 'Ya puedes votar.',
        icon: '/pwa-192x192.png',
        tag: 'voting_open-7',
        data: { url: '/votar' },
      }),
    )
  })

  it('siempre muestra algo, aunque el aviso llegue vacío (Chrome y Safari lo exigen)', async () => {
    const { self, fire } = loadWorker()

    await fire('push', { data: null })

    expect(self.registration.showNotification).toHaveBeenCalledWith('Springfield FS', expect.any(Object))
  })

  it('el aviso del MVP lleva al inicio', async () => {
    const { self, fire } = loadWorker()

    await fire('push', pushEvent({ title: 'Cris, MVP del partido', body: '…', kind: 'voting_closed', matchId: 7 }))

    expect(self.registration.showNotification.mock.calls[0][1].data).toEqual({ url: '/' })
  })

  it('al pulsar el aviso, enfoca la app abierta y la lleva a su pantalla', async () => {
    const win = { url: 'https://app.test/rankings', focus: vi.fn().mockResolvedValue(undefined), navigate: vi.fn() }
    const { self, fire } = loadWorker({ windows: [win] })
    const notification = { data: { url: '/votar' }, close: vi.fn() }

    await fire('notificationclick', { notification })

    expect(notification.close).toHaveBeenCalled()
    expect(win.navigate).toHaveBeenCalledWith('/votar')
    expect(win.focus).toHaveBeenCalled()
    expect(self.clients.openWindow).not.toHaveBeenCalled()
  })

  it('al pulsar el aviso sin la app abierta, la abre en su pantalla', async () => {
    const { self, fire } = loadWorker()

    await fire('notificationclick', { notification: { data: { url: '/votar' }, close: vi.fn() } })

    expect(self.clients.openWindow).toHaveBeenCalledWith('/votar')
  })
})
