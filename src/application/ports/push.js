// Ports de los avisos push (docs/SPEC.md §8): el navegador del dispositivo y dónde se guarda su suscripción.
// Solo documentación (JSDoc): JavaScript no tiene interfaces.

/**
 * @typedef {{ endpoint: string, p256dh: string, auth: string }} DeviceSubscription la dirección push del
 *   dispositivo (la da el navegador: Google, Mozilla o Apple) y sus dos claves de cifrado
 *
 * @typedef {object} PushDevice
 * @property {() => { hasServiceWorker: boolean, hasPushManager: boolean, isIos: boolean, isStandalone: boolean,
 *   permission: NotificationPermission }} capabilities lo que ofrece este navegador ahora mismo
 * @property {() => Promise<NotificationPermission>} requestPermission pregunta al usuario (tras un toque)
 * @property {() => Promise<DeviceSubscription | null>} getSubscription la suscripción actual, si hay
 * @property {(applicationServerKey: Uint8Array) => Promise<DeviceSubscription>} subscribe
 * @property {() => Promise<void>} unsubscribe
 *
 * @typedef {object} PushRepository
 * @property {(subscription: DeviceSubscription) => Promise<void>} save la guarda para la cuenta actual
 * @property {(endpoint: string) => Promise<void>} remove
 */

export {}
