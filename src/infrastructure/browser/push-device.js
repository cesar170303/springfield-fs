// Adaptador del navegador para los avisos push: Notification, service worker y PushManager.
// Recibe `navigator` y `window` por parámetro para probarlo sin un navegador real.

const toDeviceSubscription = (subscription) => {
  const { endpoint, keys } = subscription.toJSON()
  return { endpoint, p256dh: keys.p256dh, auth: keys.auth }
}

/** @returns {import('../../application/ports/push').PushDevice} */
export function createBrowserPushDevice({ navigator, window }) {
  // Sin esperar a `ready`: sin service worker (en `npm run dev` no hay) se quedaría esperando para siempre.
  const currentRegistration = async () => (await navigator.serviceWorker?.getRegistration()) ?? null
  const current = async () => (await currentRegistration())?.pushManager.getSubscription() ?? null

  return {
    capabilities() {
      // El iPad se presenta como un Mac, pero con pantalla táctil.
      const isIos =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      return {
        hasServiceWorker: 'serviceWorker' in navigator,
        hasPushManager: 'PushManager' in window,
        isIos,
        isStandalone: window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
        permission: window.Notification?.permission ?? 'default',
      }
    },

    requestPermission: () => window.Notification.requestPermission(),

    async getSubscription() {
      const subscription = await current()
      return subscription ? toDeviceSubscription(subscription) : null
    },

    async subscribe(applicationServerKey) {
      const { pushManager } = await navigator.serviceWorker.ready
      // userVisibleOnly: Chrome lo exige; cada push enseña un aviso (public/push-sw.js).
      return toDeviceSubscription(await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }))
    },

    async unsubscribe() {
      await (await current())?.unsubscribe()
    },
  }
}
