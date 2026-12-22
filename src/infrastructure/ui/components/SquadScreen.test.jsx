import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { gsap } from 'gsap'
import { Link, MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router'
import SquadScreen from './SquadScreen'
import { UseCasesContext } from '../use-cases-context'

const player = (id, name, shirtNumber, position, stats = {}) => ({
  id,
  name,
  shirtNumber,
  position,
  photoUrl: null,
  matchesPlayed: 10,
  goals: 0,
  assists: 0,
  yellowCards: 0,
  redCards: 0,
  avgRating: null,
  mvps: 0,
  goalsConceded: 0,
  ...stats,
})

const SQUAD = [
  player(1, 'Tano', 1, 'goalkeeper', { goalsConceded: 18, avgRating: 7.4 }),
  player(2, 'Rulo', 4, 'defender', { goals: 4, assists: 3, redCards: 1, yellowCards: 2, avgRating: 7.9 }),
  player(3, 'Chino', 10, 'winger', { goals: 11, assists: 4, avgRating: 8.27, mvps: 5 }),
  player(4, 'Pitu', 7, 'winger', { goals: 3, assists: 5 }),
]

const FILTERS = {
  seasons: [
    { id: 2, name: '2026/27', isCurrent: true },
    { id: 1, name: '2025/26', isCurrent: false },
  ],
  competitions: [
    { id: 1, name: 'Liga' },
    { id: 2, name: 'Copa' },
  ],
  initialSeasonId: 2,
}

// Enseña la URL a la que se ha navegado, para comprobar enlaces sin un navegador real.
function WhereAmI() {
  const { pathname, search } = useLocation()
  return <p>Estás en {pathname + search}</p>
}

function renderScreen(overrides = {}, url = '/') {
  const useCases = {
    getSquadFilters: vi.fn().mockResolvedValue(FILTERS),
    getSquadStats: vi.fn().mockResolvedValue(SQUAD),
    ...overrides,
  }
  render(
    <UseCasesContext.Provider value={useCases}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route
            path="/"
            element={
              <>
                <SquadScreen />
                <Link to="/">Plantilla (barra)</Link>
              </>
            }
          />
          <Route path="/jugador/:playerId" element={<WhereAmI />} />
        </Routes>
      </MemoryRouter>
    </UseCasesContext.Provider>,
  )
  return useCases
}

// Nombres de las filas de la lista, en el orden en que se ven.
const listedNames = () =>
  within(screen.getByRole('table'))
    .getAllByRole('rowheader')
    .map((cell) => cell.textContent)

// Las pestañas de la plantilla: «Jugadores» (la inicial), «Líderes» y «Lista».
const openTab = async (name) => userEvent.click(await screen.findByRole('button', { name }))
const loaded = () => screen.findByRole('article', { name: 'Tano' })

afterEach(() => vi.unstubAllGlobals())

// La cuenta de votos pendientes llega del marco de la app (AppShell), por el contexto de la ruta.
function renderInShell(pendingVotes, votingClosesAt = null) {
  render(
    <UseCasesContext.Provider
      value={{ getSquadFilters: vi.fn().mockResolvedValue(FILTERS), getSquadStats: vi.fn().mockResolvedValue(SQUAD) }}
    >
      <MemoryRouter>
        <Routes>
          <Route element={<Outlet context={{ pendingVotes, votingClosesAt }} />}>
            <Route index element={<SquadScreen />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </UseCasesContext.Provider>,
  )
}

describe('aviso de votación en la plantilla', () => {
  it('con votos pendientes, un aviso grande lleva a la votación', async () => {
    renderInShell(5, new Date(Date.now() + 60 * 60 * 1000))

    const link = await screen.findByRole('link', { name: /Votación abierta/ })
    expect(link).toHaveTextContent('Te faltan 5 compañeros')
    expect(link).toHaveAttribute('href', '/votar')
  })

  it('sin ninguna votación abierta, no hay aviso', async () => {
    renderInShell(0)

    await loaded()
    expect(screen.queryByText('Votación abierta')).not.toBeInTheDocument()
  })
})

describe('SquadScreen', () => {
  it('al entrar pide la temporada actual en todas las competiciones y enseña una tarjeta por jugador', async () => {
    const useCases = renderScreen()

    await loaded()
    expect(screen.getAllByRole('article')).toHaveLength(4)
    expect(screen.getByRole('button', { name: 'Jugadores' })).toHaveAttribute('aria-pressed', 'true')
    expect(useCases.getSquadStats).toHaveBeenCalledWith({ seasonId: 2, competitionId: null })
  })

  it('en «Líderes», cada tarjeta tiene sus tres mejores', async () => {
    renderScreen()
    await openTab('Líderes')

    const scorers = await screen.findByRole('region', { name: 'Goleadores' })
    expect(
      within(scorers)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Chino11', 'Rulo4', 'Pitu3'])
  })

  it('enseña las seis tarjetas, la valoración con un decimal y las tarjetas con su número', async () => {
    renderScreen()
    await openTab('Líderes')

    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual([
      'Goleadores',
      'Asistencias',
      'Goles + asistencias',
      'Valoración media',
      'MVPs',
      'Tarjetas',
    ])
    expect(within(screen.getByRole('region', { name: 'Valoración media' })).getByText('8,3')).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Tarjetas' })).getByLabelText('2 amarillas y 1 roja'),
    ).toBeInTheDocument()
  })

  it('cambia a la lista, agrupada por posición y por dorsal, y vuelve a los jugadores', async () => {
    renderScreen()
    await loaded()

    await openTab('Lista')

    expect(screen.getByRole('columnheader', { name: 'Portero' })).toBeInTheDocument()
    expect(listedNames()).toEqual(['Tano', 'Rulo', 'Pitu', 'Chino'])
    await openTab('Jugadores')
    expect(screen.getByRole('article', { name: 'Tano' })).toBeInTheDocument()
  })

  it('al ordenar por una estadística, la lista es única y de mayor a menor', async () => {
    renderScreen()
    await openTab('Lista')

    await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'Asistencias')

    expect(screen.queryByRole('columnheader', { name: 'Portero' })).not.toBeInTheDocument()
    expect(listedNames()).toEqual(['Pitu', 'Chino', 'Rulo', 'Tano'])
  })

  it('al portero le enseña los goles encajados en la columna de goles', async () => {
    renderScreen()
    await openTab('Lista')

    const tano = screen.getByRole('rowheader', { name: 'Tano' }).closest('tr')
    expect(within(tano).getByText('18')).toBeInTheDocument()
  })

  it('al cambiar de competición o de temporada, vuelve a pedir las estadísticas', async () => {
    const useCases = renderScreen()
    await loaded()

    await userEvent.click(screen.getByRole('button', { name: 'Liga' }))
    await userEvent.click(screen.getByRole('button', { name: '2025/26' }))

    expect(useCases.getSquadStats).toHaveBeenCalledWith({ seasonId: 2, competitionId: 1 })
    expect(useCases.getSquadStats).toHaveBeenLastCalledWith({ seasonId: 1, competitionId: 1 })
  })

  it('si no se puede cargar, lo dice', async () => {
    renderScreen({ getSquadStats: vi.fn().mockRejectedValue(new Error('No se pudo cargar la plantilla: x')) })

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar la plantilla. Inténtalo de nuevo.')
  })

  it('sin estadísticas todavía, lo explica en vez de enseñar tarjetas vacías', async () => {
    renderScreen({ getSquadStats: vi.fn().mockResolvedValue([]) })

    expect(await screen.findByText('Todavía no hay estadísticas en esta temporada.')).toBeInTheDocument()
  })

  it('sin temporadas creadas, lo explica', async () => {
    const useCases = renderScreen({
      getSquadFilters: vi.fn().mockResolvedValue({ ...FILTERS, seasons: [], initialSeasonId: null }),
    })

    expect(await screen.findByText('Aún no hay ninguna temporada.')).toBeInTheDocument()
    expect(useCases.getSquadStats).not.toHaveBeenCalled()
  })

  it('las cifras de las tarjetas ruedan hasta su valor', async () => {
    const motion = (reduce) =>
      vi.stubGlobal('matchMedia', (query) => ({
        matches: query.includes('no-preference') ? !reduce : reduce,
        media: query,
        addEventListener() {},
        removeEventListener() {},
      }))
    const countOf = async () => within(await screen.findByRole('region', { name: 'Goleadores' })).getByText('11')

    motion(false)
    renderScreen()
    await openTab('Líderes')
    expect(gsap.getTweensOf(await countOf())).not.toHaveLength(0)
  })

  it('con «reducir movimiento», las cifras aparecen ya con su valor', async () => {
    vi.stubGlobal('matchMedia', (query) => ({
      matches: !query.includes('no-preference'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }))
    renderScreen()
    await openTab('Líderes')

    const count = within(await screen.findByRole('region', { name: 'Goleadores' })).getByText('11')
    expect(gsap.getTweensOf(count)).toHaveLength(0)
  })

  it('al pulsar un jugador abre su ficha con la temporada y la competición elegidas', async () => {
    renderScreen()

    await userEvent.click(await screen.findByRole('button', { name: 'Copa' }))
    await openTab('Líderes')
    const scorers = await screen.findByRole('region', { name: 'Goleadores' })
    await userEvent.click(within(scorers).getByRole('link', { name: 'Chino' }))

    expect(screen.getByText('Estás en /jugador/3?temporada=2&competicion=2')).toBeInTheDocument()
  })

  it('en la lista, el apodo también lleva a la ficha', async () => {
    renderScreen()

    await openTab('Lista')
    await userEvent.click(within(screen.getByRole('table')).getByRole('link', { name: 'Rulo' }))

    expect(screen.getByText('Estás en /jugador/2?temporada=2')).toBeInTheDocument()
  })

  it('si la temporada y la competición de la URL ya no existen, abre por la inicial y con todas', async () => {
    const useCases = renderScreen({}, '/?temporada=99&competicion=99')

    await waitFor(() => expect(useCases.getSquadStats).toHaveBeenLastCalledWith({ seasonId: 2, competitionId: null }))
  })

  it('al pulsar la sección en la que ya está, conserva la temporada y no se queda cargando', async () => {
    const useCases = renderScreen({}, '/?temporada=1&competicion=2')
    await loaded()

    await userEvent.click(screen.getByRole('link', { name: 'Plantilla (barra)' }))

    await waitFor(() => expect(useCases.getSquadStats).toHaveBeenLastCalledWith({ seasonId: 1, competitionId: null }))
    expect(await loaded()).toBeInTheDocument()
  })

  it('si solo ha desaparecido la competición, conserva la temporada elegida', async () => {
    const useCases = renderScreen({}, '/?temporada=1&competicion=99')

    await waitFor(() => expect(useCases.getSquadStats).toHaveBeenLastCalledWith({ seasonId: 1, competitionId: null }))
  })

  it('lee la temporada y la competición de la URL (al volver de una ficha se mantienen)', async () => {
    const useCases = renderScreen({}, '/?temporada=1&competicion=2')

    await loaded()
    expect(useCases.getSquadStats).toHaveBeenCalledWith({ seasonId: 1, competitionId: 2 })
    expect(useCases.getSquadStats).not.toHaveBeenCalledWith({ seasonId: 2, competitionId: null })
    expect(screen.getByRole('button', { name: '2025/26' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Copa' })).toHaveAttribute('aria-pressed', 'true')
    // La plantilla siempre es de una temporada: no hay «Histórico».
    expect(screen.queryByRole('button', { name: 'Histórico' })).not.toBeInTheDocument()
  })
})
