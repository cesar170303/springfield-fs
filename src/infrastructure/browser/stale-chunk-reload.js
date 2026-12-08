// Tras un despliegue nuevo, una pestaña abierta pide pantallas (chunks de React.lazy) con el nombre
// antiguo, que ya no existe: Vite emite `vite:preloadError` y, sin esto, React desmonta la app (pantalla negra).
// Recargamos una vez para traer la versión nueva; si vuelve a fallar enseguida, dejamos pasar el error.
const KEY = 'stale-chunk-reload-at'
const LOOP_WINDOW_MS = 10_000

export function reloadOnStaleChunk({ window: win, storage, now = Date.now }) {
  win.addEventListener('vite:preloadError', (event) => {
    const last = Number(storage.getItem(KEY))
    if (last && now() - last < LOOP_WINDOW_MS) return
    storage.setItem(KEY, String(now()))
    event.preventDefault()
    win.location.reload()
  })
}
