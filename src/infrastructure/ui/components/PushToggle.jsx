import { useEffect, useState } from 'react'
import { useAsync } from '../use-async'
import { useUseCases } from '../use-cases-context'
import Icon from './Icon'

const DENIED =
  'Has bloqueado los avisos. Para recibirlos, permite las notificaciones de esta web en los ajustes del navegador.'

// Qué explica la campana cuando todavía no se pueden activar desde aquí.
const HELP = {
  'install-first':
    'En iPhone y iPad los avisos solo llegan a la app instalada: en Safari, pulsa Compartir y después «Añadir a pantalla de inicio». Ábrela desde allí y activa los avisos.',
  denied: DENIED,
}

/** Campana junto a «Salir»: activa o desactiva los avisos push en este dispositivo (docs/SPEC.md §8). */
export default function PushToggle() {
  const { getPushState, enablePush, disablePush } = useUseCases()
  const { data } = useAsync(getPushState)
  const [changed, setChanged] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)
  const [helpOpen, setHelpOpen] = useState(false)

  // El aviso flota sobre la pantalla: se quita solo a los 5 s.
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), 5000)
    return () => clearTimeout(timer)
  }, [message])

  const state = changed ?? data
  if (!state || state.support === 'unsupported') return null
  const help = HELP[state.support]

  async function toggle() {
    if (busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      // Sin await antes: Safari y Firefox solo enseñan la pregunta del permiso si sale directamente del toque.
      const next = await (state.enabled ? disablePush() : enablePush())
      setChanged(next)
      if (next.support === 'denied') setMessage(DENIED)
      else if (next.enabled) setMessage('Te avisaremos cuando haya votación y del MVP.')
      else if (state.enabled) setMessage('Avisos desactivados en este dispositivo.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  // Se ancla a la fila de arriba (App.jsx, `relative`), no a la campana: a su derecha va «Salir» y, anclado a ella,
  // en un móvil de 360 px se salía por la izquierda. Nunca más ancho que la pantalla menos los márgenes.
  const bubble =
    'absolute right-4 top-full z-10 mt-1 w-72 max-w-[calc(100%-2rem)] rounded-2xl bg-surface p-3 type-small'

  return (
    <div>
      <button
        type="button"
        onClick={help ? () => setHelpOpen((open) => !open) : toggle}
        aria-pressed={help ? undefined : state.enabled}
        aria-expanded={help ? helpOpen : undefined}
        aria-controls={help ? 'push-help' : undefined}
        aria-disabled={busy || undefined}
        className="flex min-h-11 items-center gap-2 rounded-full px-3 type-small text-text-muted transition hover:bg-text/10 hover:text-text aria-pressed:text-text"
      >
        <Icon name="bell" className={`size-4 shrink-0 ${state.enabled ? 'text-accent-text' : ''}`} />
        Avisos
      </button>
      {help && helpOpen && (
        <p id="push-help" className={`${bubble} text-text`}>
          {help}
        </p>
      )}
      <p role="status" className={message ? `${bubble} text-text` : 'sr-only'}>
        {message}
      </p>
      {error && (
        <p role="alert" className={`${bubble} text-danger`}>
          {error}
        </p>
      )}
    </div>
  )
}
