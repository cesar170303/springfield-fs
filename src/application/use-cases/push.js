import { pushSupport, urlBase64ToUint8Array } from '../../domain/push'

/**
 * Casos de uso de los avisos push. Devuelven siempre `{ support, enabled }` (ver `pushSupport`).
 * @param {{ pushDevice: import('../ports/push').PushDevice, pushRepository: import('../ports/push').PushRepository,
 *   vapidPublicKey: string }} deps
 */
export function createPushUseCases({ pushDevice, pushRepository, vapidPublicKey }) {
  // Sin clave VAPID (p. ej. `dev-sin-supabase`) no hay con qué suscribirse.
  const support = () => (vapidPublicKey ? pushSupport(pushDevice.capabilities()) : 'unsupported')

  return {
    async getPushState() {
      if (support() !== 'ready' || pushDevice.capabilities().permission !== 'granted') {
        return { support: support(), enabled: false }
      }
      const subscription = await pushDevice.getSubscription()
      if (!subscription) return { support: 'ready', enabled: false }
      // El navegador puede renovar la suscripción: se vuelve a guardar al abrir la app (si falla, a la próxima).
      await pushRepository.save(subscription).catch(() => {})
      return { support: 'ready', enabled: true }
    },

    async enablePush() {
      const permission = await pushDevice.requestPermission()
      if (permission !== 'granted') return { support: permission === 'denied' ? 'denied' : 'ready', enabled: false }
      const subscription = await pushDevice.subscribe(urlBase64ToUint8Array(vapidPublicKey))
      try {
        await pushRepository.save(subscription)
      } catch {
        await pushDevice.unsubscribe()
        throw new Error('No se han podido activar los avisos. Inténtalo de nuevo.')
      }
      return { support: 'ready', enabled: true }
    },

    async disablePush() {
      const subscription = await pushDevice.getSubscription()
      if (subscription) {
        try {
          await pushRepository.remove(subscription.endpoint)
        } catch {
          throw new Error('No se han podido desactivar los avisos. Inténtalo de nuevo.')
        }
        await pushDevice.unsubscribe()
      }
      return { support: support(), enabled: false }
    },
  }
}
