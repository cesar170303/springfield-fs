/**
 * Qué puede hacer este dispositivo con los avisos push (docs/SPEC.md §8).
 * - 'ready': se pueden activar o desactivar.
 * - 'install-first': iPhone o iPad sin la app en la pantalla de inicio (Safari solo da push a la app instalada).
 * - 'denied': el usuario los bloqueó; solo se reactivan desde los ajustes del navegador.
 * - 'unsupported': el navegador no tiene Web Push.
 * @param {{ hasServiceWorker: boolean, hasPushManager: boolean, isIos: boolean, isStandalone: boolean, permission: NotificationPermission }} device
 * @returns {'ready' | 'install-first' | 'denied' | 'unsupported'}
 */
export function pushSupport({ hasServiceWorker, hasPushManager, isIos, isStandalone, permission }) {
  if (isIos && !isStandalone) return 'install-first'
  if (!hasServiceWorker || !hasPushManager) return 'unsupported'
  if (permission === 'denied') return 'denied'
  return 'ready'
}

/** La clave pública VAPID llega en base64 de URL; pushManager.subscribe la quiere en bytes. */
export function urlBase64ToUint8Array(key) {
  const base64 = (key + '='.repeat((4 - (key.length % 4)) % 4)).replaceAll('-', '+').replaceAll('_', '/')
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}
