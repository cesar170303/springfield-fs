import { useEffect, useRef } from 'react'
import { loadTurnstile } from '../../browser/turnstile'

// Widget de Turnstile. Casi siempre invisible: solo aparece si Cloudflare necesita que la persona pulse algo.
// Cada token vale para una sola petición: para otro, se vuelve a montar (cambiando su `key`).
export default function Turnstile({ siteKey, onToken, onError }) {
  const container = useRef(null)

  useEffect(() => {
    let cancelled = false
    let remove = () => {}
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled) return
        const widgetId = turnstile.render(container.current, {
          sitekey: siteKey,
          appearance: 'interaction-only',
          theme: 'dark',
          size: 'flexible',
          callback: onToken,
          'expired-callback': () => onToken(null),
          'error-callback': () => {
            onToken(null)
            onError()
          },
        })
        remove = () => turnstile.remove(widgetId)
      })
      .catch(() => {
        if (!cancelled) onError()
      })
    return () => {
      cancelled = true
      remove()
    }
  }, [siteKey, onToken, onError])

  return <div ref={container} data-testid="turnstile" className="w-full empty:hidden" />
}
