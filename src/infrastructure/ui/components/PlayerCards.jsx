import { useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { groupByPosition, positionLabel, sortSquad } from '../../../domain/squad'
import { formatStat } from '../format'
import { countUp, gsap, useMotion } from '../motion'

/**
 * Vista «Jugadores» de la plantilla: una tarjeta por jugador (foto, dorsal, media y PJ · G · A · MVP) que lleva a su
 * ficha, con filtro por posición.
 */
export default function PlayerCards({ players }) {
  const [position, setPosition] = useState(null) // null = todos
  const groups = groupByPosition(players)
  const options = [
    { position: null, label: 'Todos', count: players.length },
    ...groups.map((g) => ({ position: g.position, label: g.label, count: g.players.length })),
  ]
  const shown = position ? groups.find((g) => g.position === position).players : sortSquad(players, 'shirt')

  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label="Posición"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0"
      >
        {options.map((o) => (
          <button
            key={o.position ?? 'all'}
            type="button"
            aria-pressed={o.position === position}
            onClick={() => setPosition(o.position)}
            className={`min-h-11 shrink-0 rounded-full border px-4 type-small font-semibold whitespace-nowrap ${o.position === position ? 'border-text bg-text text-bg' : 'border-border'}`}
          >
            {o.label} <span className="tabular-nums opacity-70">{o.count}</span>
          </button>
        ))}
      </div>
      {/* La key vuelve a montar la cuadrícula al cambiar de posición: así las tarjetas vuelven a entrar. */}
      <CardGrid key={position ?? 'all'} players={shown} />
    </div>
  )
}

function CardGrid({ players }) {
  const root = useRef(null)
  const { search } = useLocation()

  // Entran una tras otra y las cifras ruedan. Con «reducir movimiento», nada de esto se crea.
  useMotion(() => {
    gsap.from(root.current.querySelectorAll('article'), {
      y: 24,
      opacity: 0,
      duration: 0.45,
      stagger: 0.04,
      ease: 'power2.out',
    })
    countUp(root.current.querySelectorAll('[data-count]'))
  }, root)

  return (
    <ul ref={root} className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
      {players.map((p) => (
        <li key={p.id}>
          <Link to={{ pathname: `/jugador/${p.id}`, search }} className="group block rounded-2xl">
            <PlayerCard player={p} />
          </Link>
        </li>
      ))}
    </ul>
  )
}

const STATS = [
  { key: 'matchesPlayed', short: 'PJ', long: 'partidos jugados' },
  { key: 'goals', short: 'G', long: 'goles' },
  { key: 'assists', short: 'A', long: 'asistencias' },
  { key: 'mvps', short: 'MVP', long: 'MVPs' },
]

function PlayerCard({ player: p }) {
  const nameId = `player-card-${p.id}`
  return (
    <article
      aria-labelledby={nameId}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-colors group-hover:border-accent"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-line">
        {p.photoUrl && (
          <img src={p.photoUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-b from-transparent to-surface" />
        <span aria-hidden="true" className="absolute top-1 left-3 type-display text-[3.5rem] leading-none text-text">
          {p.shirtNumber}
        </span>
        {p.isCaptain && (
          <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-md bg-accent type-label font-bold text-on-accent">
            <span aria-hidden="true">C</span>
            <span className="sr-only">Capitán</span>
          </span>
        )}
        {p.avgRating !== null && (
          <span className="absolute right-2 bottom-2 rounded-full border-2 border-accent bg-bg/80 px-2.5 py-0.5 type-number text-accent-text">
            <span className="sr-only">Valoración media </span>
            {formatStat(p.avgRating, 1)}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-3 pb-3">
        <h2 id={nameId} className="type-name truncate text-2xl uppercase">
          {p.name}
        </h2>
        <p className="type-small truncate text-text-muted">{p.fullName}</p>
        <p className="mt-1 type-label tracking-widest text-accent-text uppercase">{positionLabel(p.position)}</p>

        <dl className="mt-auto flex border-t border-line pt-2">
          {STATS.map((s) => (
            <div key={s.key} className="flex flex-1 flex-col">
              <dt className="type-label text-text-muted">
                <span aria-hidden="true">{s.short}</span>
                <span className="sr-only">{s.long}</span>
              </dt>
              <dd key={p[s.key]} data-count={p[s.key]} className="type-number tabular-nums">
                {p[s.key]}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  )
}
