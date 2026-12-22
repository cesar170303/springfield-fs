import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { isLastDay } from '../../../domain/vote'
import { timeLeftText } from '../match-format'

/**
 * Aviso de votación abierta con su cuenta atrás (docs/SPEC.md §6). Con compañeros pendientes lleva a votar; a los demás
 * solo les dice cuánto queda. El último día cambia a fondo oscuro con el tiempo en rojo: sobre el azul no se leería.
 */
export default function VoteNotice({ pending, closesAt, onClosed }) {
  const [now, setNow] = useState(() => new Date())
  const closed = closesAt <= now

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (closed) onClosed?.()
  }, [closed]) // eslint-disable-line react-hooks/exhaustive-deps -- `onClosed` puede ser una función nueva en cada render

  if (closed) return null

  const lastDay = isLastDay(closesAt, now)
  const box = `flex items-center justify-between gap-3 rounded-lg border px-4 py-3 ${lastDay ? 'border-danger bg-surface text-text' : 'border-accent bg-accent text-on-accent'}`
  const label = <span className="type-label font-semibold tracking-widest uppercase">Votación abierta</span>
  const timeColor = lastDay ? 'text-danger' : ''
  const time = timeLeftText(closesAt, now)

  if (pending === 0) {
    return (
      <div className={box}>
        <p className="flex flex-col">
          {label}
          <span className={`type-title ${timeColor}`}>{time}</span>
        </p>
      </div>
    )
  }
  return (
    <Link to="/votar" className={box}>
      <span className="flex flex-col">
        {label}
        <span className="type-title">{pending === 1 ? 'Te falta 1 compañero' : `Te faltan ${pending} compañeros`}</span>
        <span className={`type-body font-semibold ${timeColor}`}>{time}</span>
      </span>
      <span aria-hidden="true" className="type-name">
        →
      </span>
    </Link>
  )
}
