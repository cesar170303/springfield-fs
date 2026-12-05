import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import FixturesScreen from './FixturesScreen'
import { UseCasesContext } from '../use-cases-context'

const FILTERS = {
  seasons: [{ id: 2, name: '2026/27', isCurrent: true }],
  competitions: [{ id: 1, name: 'Liga' }],
  initialSeasonId: 2,
}
const fixture = (id, changes) => ({
  id,
  label: `J${id}`,
  round: id,
  competitionName: 'Liga',
  date: new Date(2026, 10, id, 18, 30),
  opponent: `Rival ${id}`,
  venue: null,
  isHome: true,
  goalsFor: null,
  goalsAgainst: null,
  isFinished: false,
  ...changes,
})
// J1 ganado en casa, J2 perdido fuera (3-1 para ellos), J3 por jugar.
const WIN = fixture(1, { isFinished: true, goalsFor: 4, goalsAgainst: 2, venue: 'Pabellón Las Peñuelas' })
const LOSS = fixture(2, { isFinished: true, goalsFor: 1, goalsAgainst: 3, isHome: false })
const NEXT = fixture(3, { venue: 'P.M. La Maso' })
const FIXTURES = { all: [WIN, LOSS, NEXT], played: [WIN, LOSS], upcoming: [NEXT] }

// «Ahora» es el 2 de noviembre: J1 ya se jugó y J3 está por llegar.
beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 10, 2, 12, 0), toFake: ['Date'] }))
afterEach(() => vi.useRealTimers())

function WhereAmI() {
  const { search } = useLocation()
  return <p>Filtros: {search}</p>
}

function renderScreen(overrides = {}, url = '/partidos') {
  const useCases = {
    getSquadFilters: vi.fn().mockResolvedValue(FILTERS),
    getFixtures: vi.fn().mockResolvedValue(FIXTURES),
    ...overrides,
  }
  render(
    <UseCasesContext.Provider value={useCases}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route
            path="/partidos"
            element={
              <>
                <FixturesScreen />
                <WhereAmI />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </UseCasesContext.Provider>,
  )
  return useCases
}

const cards = async () => screen.findAllByRole('article')

describe('FixturesScreen', () => {
  it('enseña todos los partidos de la temporada, con jornada, estado, fecha, hora y pabellón', async () => {
    const useCases = renderScreen()

    expect(screen.getByRole('heading', { level: 1, name: 'Calendario y resultados' })).toBeInTheDocument()
    const [win, , next] = await cards()
    expect(useCases.getFixtures).toHaveBeenCalledWith({ seasonId: 2, competitionId: null })
    expect(within(win).getByText('Jornada 1')).toBeInTheDocument()
    expect(within(win).getByText('Finalizado')).toBeInTheDocument()
    expect(within(win).getByText('dom, 1 nov')).toBeInTheDocument()
    expect(within(win).getByText('18:30')).toBeInTheDocument()
    expect(within(win).getByText('Pabellón Las Peñuelas')).toBeInTheDocument()
    expect(within(next).getByText('Próximo')).toBeInTheDocument()
    expect(within(next).getByText('VS')).toBeInTheDocument()
    expect(next).toHaveAccessibleName('Jornada 3: próximo, Springfield FS contra Rival 3')
  })

  it('un partido ya pasado que aún no se ha cerrado sale como pendiente de resultado', async () => {
    renderScreen({ getFixtures: vi.fn().mockResolvedValue({ all: [fixture(1, {})], played: [], upcoming: [fixture(1, {})] }) })

    const [pending] = await cards()
    expect(within(pending).getByText('Pendiente')).toBeInTheDocument()
  })

  it('el resultado no depende solo del color: se dice victoria o derrota', async () => {
    renderScreen()

    const [win, loss] = await cards()
    expect(win).toHaveAccessibleName('Jornada 1: victoria, Springfield FS 4, Rival 1 2')
    // Fuera de casa el rival va primero, como en el marcador oficial.
    expect(loss).toHaveAccessibleName('Jornada 2: derrota, Rival 2 3, Springfield FS 1')
  })

  it('un empate se pinta sin avisos de React (cada lado del marcador tiene su propia key)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const draw = fixture(1, { isFinished: true, goalsFor: 3, goalsAgainst: 3 })
    renderScreen({ getFixtures: vi.fn().mockResolvedValue({ all: [draw], played: [draw], upcoming: [] }) })

    const [card] = await cards()
    expect(card).toHaveAccessibleName('Jornada 1: empate, Springfield FS 3, Rival 1 3')
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it('las pestañas filtran jugados y próximos, con su recuento, y lo guardan en la URL', async () => {
    renderScreen()
    await cards()

    expect(screen.getByRole('button', { name: 'Todos 3' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Jugados 2' }))
    expect(await cards()).toHaveLength(2)
    expect(screen.getByText(/ver=jugados/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Próximos 1' }))
    expect(await cards()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Próximos 1' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('abre en la pestaña de la URL', async () => {
    renderScreen({}, '/partidos?ver=proximos')

    expect(await cards()).toHaveLength(1)
  })

  it('las pestañas están desde el principio, sin recuento mientras cargan (el titular no salta)', async () => {
    renderScreen({ getFixtures: vi.fn(() => new Promise(() => {})) })

    expect(await screen.findByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Jugados' })).toBeInTheDocument()
  })

  it('una pestaña vacía lo dice', async () => {
    renderScreen({ getFixtures: vi.fn().mockResolvedValue({ all: [NEXT], played: [], upcoming: [NEXT] }) })
    await cards()

    await userEvent.click(screen.getByRole('button', { name: 'Jugados 0' }))
    expect(screen.getByText('Todavía no hay partidos aquí.')).toBeInTheDocument()
  })

  it('si falla, lo dice y deja reintentar', async () => {
    const getFixtures = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(FIXTURES)
    renderScreen({ getFixtures })

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los partidos.')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await cards()).toHaveLength(3)
  })
})
