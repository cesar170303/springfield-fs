import { describe, expect, it } from 'vitest'
import { pushSupport, urlBase64ToUint8Array } from './push'

const browser = {
  hasServiceWorker: true,
  hasPushManager: true,
  isIos: false,
  isStandalone: false,
  permission: 'default',
}

describe('pushSupport', () => {
  it('con Chrome, Edge o Firefox se pueden activar los avisos', () => {
    expect(pushSupport(browser)).toBe('ready')
    expect(pushSupport({ ...browser, permission: 'granted' })).toBe('ready')
  })

  it('si el usuario bloqueó los avisos, hay que reactivarlos en el navegador', () => {
    expect(pushSupport({ ...browser, permission: 'denied' })).toBe('denied')
  })

  it('en iPhone sin instalar la app, primero hay que añadirla a la pantalla de inicio', () => {
    expect(pushSupport({ ...browser, isIos: true, hasPushManager: false })).toBe('install-first')
    expect(pushSupport({ ...browser, isIos: true, hasPushManager: true, isStandalone: false })).toBe('install-first')
  })

  it('en iPhone con la app instalada funciona como en los demás', () => {
    expect(pushSupport({ ...browser, isIos: true, isStandalone: true })).toBe('ready')
  })

  it('un navegador sin Web Push no ofrece los avisos', () => {
    expect(pushSupport({ ...browser, hasPushManager: false })).toBe('unsupported')
    expect(pushSupport({ ...browser, hasServiceWorker: false })).toBe('unsupported')
  })
})

describe('urlBase64ToUint8Array', () => {
  it('convierte la clave pública VAPID (base64 de URL, sin relleno) en bytes', () => {
    expect([...urlBase64ToUint8Array('AQID-_8')]).toEqual([1, 2, 3, 251, 255])
  })
})
