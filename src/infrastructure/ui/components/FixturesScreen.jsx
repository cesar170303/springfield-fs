import { useRef } from 'react'
import { useSearchParams } from 'react-router'
import { countUp, useMotion } from '../motion'
import { useAsync } from '../use-async'
import { useUseCases } from '../use-cases-context'
import { useSeasonFilters } from '../use-season-filters'
import FixtureCard from './FixtureCard'
import PageTitle from './PageTitle'
import SeasonChips from './SeasonChips'

// Pestañas: lo que va en ?ver= (sin nada, todos) y la lista que enseñan.
const TABS = [
  { param: null, list: 'all', label: 'Todos' },
  { param: 'jugados', list: 'played', label: 'Jugados' },
  { param: 'proximos', list: 'upcoming', label: 'Próximos' },
]

/** Calendario y resultados (docs/SPEC.md): los partidos de la temporada, jugados con su marcador y próximos con «VS». */
export default function FixturesScreen() {
  const { getFixtures } = useUseCases()
  const season = useSeasonFilters()
  const { filters, seasonId, competitionId } = season
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.param === params.get('ver')) ?? TABS[0]
  const key = `${seasonId}-${competitionId}`
  const ready = filters && filters.seasons.some((s) => s.id === seasonId)
  const { data, error, reload } = useAsync(
    () => (ready ? getFixtures({ seasonId, competitionId }) : new Promise(() => {})),
    ready ? key : null,
  )

  // replace: cambiar de pestaña no añade un paso más al botón «atrás», igual que los filtros.
  function chooseTab(param) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (param) next.set('ver', param)
        else next.delete('ver')
        return next
      },
      { replace: true },
    )
  }

  function content() {
    if (error || season.failed) {
      return (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="type-small text-danger">
            No se pudieron cargar los partidos.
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
    if (filters?.initialSeasonId === null) return <p className="text-text-muted">Aún no hay ninguna temporada.</p>
    if (!data) return <p className="text-text-muted">Cargando…</p>
    const shown = data[tab.list]
    if (shown.length === 0) return <p className="text-text-muted">Todavía no hay partidos aquí.</p>
    return <FixtureGrid key={`${key}-${tab.list}`} fixtures={shown} />
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <SeasonChips {...season} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageTitle>Calendario y resultados</PageTitle>
        {/* Siempre a la vista, para que el titular no salte al cambiar de temporada; el recuento, cuando llega. */}
        <div role="group" aria-label="Ver" className="flex gap-1 rounded-full border border-line p-1">
          {TABS.map((t) => (
            <button
              key={t.list}
              type="button"
              aria-pressed={t === tab}
              onClick={() => chooseTab(t.param)}
              className={`min-h-11 rounded-full px-4 type-small font-semibold ${t === tab ? 'bg-text text-bg' : 'text-text-muted hover:text-text'}`}
            >
              {t.label}
              {/* El espacio, fuera del span: el nombre accesible recorta el de dentro («Todos3»). */}
              {data && ' '}
              {data && <span className="tabular-nums">{data[t.list].length}</span>}
            </button>
          ))}
        </div>
      </div>
      {content()}
    </main>
  )
}

function FixtureGrid({ fixtures }) {
  const root = useRef(null)
  // Los marcadores ruedan hasta su valor, como el resto de cifras de la app (docs/SPEC.md §11).
  useMotion(() => countUp(root.current.querySelectorAll('[data-count]')), root)
  return (
    <div ref={root} className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {fixtures.map((f) => (
        <FixtureCard key={f.id} fixture={f} />
      ))}
    </div>
  )
}
