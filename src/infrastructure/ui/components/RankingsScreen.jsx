import { useRef, useState } from 'react'
import { minRatedMatches, rankPlayers, RANKINGS } from '../../../domain/rankings'
import { formatStat } from '../format'
import { countUp, gsap, SplitText, useMotion } from '../motion'
import { useAsync } from '../use-async'
import { useUseCases } from '../use-cases-context'
import { useSeasonFilters } from '../use-season-filters'
import CardsCount from './CardsCount'
import PlayerAvatar from './PlayerAvatar'
import PlayerLink from './PlayerLink'
import SeasonChips from './SeasonChips'

const VISIBLE = 5 // el líder y hasta el 5.º; el resto, con «Ver todos»
const UNITS = {
  goals: 'goles',
  assists: 'asistencias',
  goalsPlusAssists: 'G + A',
  avgRating: 'de media',
  mvps: 'MVPs',
  matchesPlayed: 'partidos',
}

/**
 * Rankings del club (docs/SPEC.md §8): histórico por defecto o una temporada, y la competición, con un toque cada una.
 * Los totales salen de la RPC; aquí solo se ordenan (dominio).
 */
export default function RankingsScreen() {
  const { getRankings } = useUseCases()
  const season = useSeasonFilters({ allowAllSeasons: true })
  const { filters, seasonId, competitionId } = season
  const key = `${seasonId}-${competitionId}`
  // Se espera a los filtros: una temporada de la URL que ya no existe se corrige (al histórico) antes de pedir nada.
  const ready = filters && (seasonId === null || filters.seasons.some((s) => s.id === seasonId))
  const { data, error, reload } = useAsync(
    () => (ready ? getRankings({ seasonId, competitionId }) : new Promise(() => {})),
    ready ? key : null,
  )
  const root = useRef(null)

  useMotion(() => {
    const title = SplitText.create(root.current.querySelector('[data-split]'), { type: 'chars' })
    gsap.from(title.chars, { yPercent: 60, autoAlpha: 0, duration: 0.8, ease: 'power4.out', stagger: 0.075 })
  }, root)

  function content() {
    if (error || season.failed) {
      return (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="type-small text-danger">
            No se pudieron cargar los rankings.
          </p>
          <button
            type="button"
            onClick={season.failed ? season.retry : reload}
            className="min-h-11 rounded-md border border-border px-4 type-small"
          >
            Reintentar
          </button>
        </div>
      )
    }
    if (!data) return <p className="text-text-muted">Cargando…</p>
    if (data.players.length === 0) return <p className="text-text-muted">Todavía no hay estadísticas.</p>
    // La key vuelve a montar las tarjetas al cambiar de filtros: así las cifras vuelven a rodar.
    return <RankingGrid key={key} {...data} />
  }

  return (
    <main ref={root} className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 data-split className="type-display">
        Rankings
      </h1>
      <SeasonChips {...season} allSeasonsLabel="Histórico" />
      {content()}
    </main>
  )
}

function RankingGrid({ players, teamRatedMatches }) {
  const root = useRef(null)
  // Cifras que ruedan hasta su valor (docs/SPEC.md §11), como en las tarjetas de líderes.
  useMotion(() => countUp(root.current.querySelectorAll('[data-count]')), root)
  return (
    <div ref={root} className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {RANKINGS.map((ranking) => (
        <RankingCard
          key={ranking.key}
          ranking={ranking}
          ranked={rankPlayers(players, ranking, teamRatedMatches)}
          minRated={ranking.key === 'avgRating' ? minRatedMatches(teamRatedMatches) : null}
        />
      ))}
    </div>
  )
}

const ExPlayer = () => (
  <span className="ml-1.5 inline-block rounded-full border border-border px-1.5 align-middle type-label text-text-muted">
    Exjugador
  </span>
)

function RankingCard({ ranking, ranked, minRated }) {
  const [showAll, setShowAll] = useState(false)
  const decimals = ranking.key === 'avgRating' ? 1 : 0
  const [leader, ...others] = ranked
  const shown = showAll ? others : others.slice(0, VISIBLE - 1)

  function value(p, className) {
    if (ranking.key === 'cards') return <CardsCount yellow={p.yellowCards} red={p.redCards} />
    const v = ranking.value(p)
    // key={v}: si cambia la cifra, React crea otro nodo en vez de tocar el que movió GSAP.
    return (
      <span key={v} data-count={v} data-decimals={decimals} className={className}>
        {formatStat(v, decimals)}
      </span>
    )
  }

  return (
    <section aria-label={ranking.label} className="overflow-hidden rounded-lg bg-surface px-4 pt-4 pb-1">
      <h2 className="relative type-title">{ranking.label}</h2>
      {minRated !== null && (
        <p className="relative type-label text-text-muted">
          Mínimo {minRated} {minRated === 1 ? 'partido' : 'partidos'} con nota (un tercio de los del equipo)
        </p>
      )}
      {!leader ? (
        <p className="mt-2 border-t border-line py-3 type-small text-text-muted">Nadie todavía.</p>
      ) : (
        <>
          {/* El líder, protagonista: foto grande, apodo grande, su cifra en azul y un «1» enorme de fondo (como el
              dorsal de la ficha). */}
          <div data-leader className="relative -mx-4 flex min-h-36 items-center gap-4 px-4 py-4">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-9 -right-2 type-number text-[14rem] leading-none text-surface [-webkit-text-stroke:1.5px_color-mix(in_oklab,var(--color-border)_70%,transparent)] [mask-image:linear-gradient(to_bottom,black_35%,transparent_95%)]"
            >
              1
            </span>
            <PlayerAvatar
              name={leader.name}
              photoUrl={leader.photoUrl}
              className="relative size-22 type-name ring-3 ring-accent"
            />
            <div className="relative flex min-w-0 flex-col items-start gap-2">
              <PlayerLink id={leader.id} className="max-w-full truncate type-display">
                {leader.name}
              </PlayerLink>
              {leader.isArchived && <ExPlayer />}
              <p className="flex items-baseline gap-1.5 rounded-md bg-accent px-3 py-1 text-on-accent">
                {value(leader, ranking.key === 'cards' ? '' : 'type-number')}
                {UNITS[ranking.key] && <span className="type-small font-semibold">{UNITS[ranking.key]}</span>}
              </p>
            </div>
          </div>
          {shown.length > 0 && (
            <ol className="relative">
              {shown.map((p) => {
                const podium = p.rank <= 3
                return (
                  <li key={p.id} className="flex items-center gap-3 border-t border-line py-2">
                    <span
                      className={`w-5 text-center type-name ${podium ? 'text-accent-text' : 'text-[1rem] text-text-muted'}`}
                    >
                      {p.rank}
                    </span>
                    <PlayerAvatar
                      name={p.name}
                      photoUrl={p.photoUrl}
                      className={podium ? 'size-11 type-label' : 'size-9 type-label'}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      <PlayerLink id={p.id} className={podium ? 'font-bold' : ''}>
                        {p.name}
                      </PlayerLink>
                      {p.isArchived && <ExPlayer />}
                    </span>
                    {value(p, `px-2.5 tabular-nums ${podium ? 'type-name' : 'font-bold'}`)}
                  </li>
                )
              })}
            </ol>
          )}
          {!showAll && others.length > shown.length && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="min-h-11 w-full border-t border-line type-small font-semibold text-accent-text"
            >
              Ver todos ({ranked.length})
            </button>
          )}
        </>
      )}
    </section>
  )
}
