// Avisos push (docs/SPEC.md §8). Lo carga el service worker de la PWA con importScripts (vite.config.js).
// El contenido lo envía la Edge Function send-push: { title, body, kind, matchId }.

// A dónde lleva cada aviso al pulsarlo.
const URL_BY_KIND = { voting_open: '/votar', voting_reminder: '/votar' }

self.addEventListener('push', (event) => {
  const { title, body, kind, matchId } = event.data?.json() ?? {}
  // Siempre se enseña algo: Chrome y Safari retiran el permiso a quien recibe un push sin aviso visible.
  event.waitUntil(
    self.registration.showNotification(title ?? 'Springfield FS', {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      lang: 'es',
      tag: kind ? `${kind}-${matchId}` : undefined,
      data: { url: URL_BY_KIND[kind] ?? '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url ?? '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows.find((win) => win.url.startsWith(self.location.origin))
      if (!open) return self.clients.openWindow(url)
      await open.navigate?.(url)
      return open.focus()
    }),
  )
})
