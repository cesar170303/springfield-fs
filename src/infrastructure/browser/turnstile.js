// Script oficial de Cloudflare Turnstile, cargado solo cuando el login lo necesita (render explícito).
// https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
// En la CSP: script-src y frame-src https://challenges.cloudflare.com (vercel.json).
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let loading = null

export function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => resolve(window.turnstile)
    script.onerror = () => {
      loading = null // para poder reintentar
      script.remove()
      reject(new Error('No se pudo cargar Turnstile'))
    }
    document.head.append(script)
  })
  return loading
}
