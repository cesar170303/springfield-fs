import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import RankingsScreen from './RankingsScreen'
import { UseCasesContext } from '../use-cases-context'

const player = (id, name, stats = {}) => ({
  id,
  name,
  fullName: `${name} Test`,
  position: 'winger',
  photoUrl: null,
  isArchived: false,
  matchesPlayed: 10,
  goals: 0,
  assists: 0,
  yellowCards: 0,
  redCards: 0,
  avgRating: null,
  ratedMatches: 0,
  mvps: 0,
  ...stats,
})

// Siete goleadores: 5 a la vista y 2 tras «Ver todos». Pacheco ya no está en el equipo.
const PLAYERS = [
  player(1, 'Chino', { goals: 87, avgRating: 7.9, ratedMatches: 20 }),
  player(2, 'Rubio', { goals: 61, avgRating: 8.1, ratedMatches: 18 }),
  player(3, 'Pacheco', { goals: 44, isArchived: true, avgRating: 9.5, ratedMatches: 4 }),
  player(4, 'Dani', { goals: 30 }),
  player(5, 'Lolo', { goals: 30 }),
  player(6, 'Nacho', { goals: 12 }),
  player(7, 'Gato', { goals: 2 }),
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

function WhereAmI() {
  const { pathname, search } = useLocation()
  return <p>Estás en {pathname + search}</p>
}

function renderScreen(overrides = {}, url = '/rankings') {
  const useCases = {
    getSquadFilters: vi.fn().mockResolvedValue(FILTERS),
    getRankings: vi.fn().mockResolvedValue({ players: PLAYERS, teamRatedMatches: 45 }),
    ...overrides,
  }
  render(
    <UseCasesContext.Provider value={useCases}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/rankings" element={<RankingsScreen />} />
          <Route path="/jugador/:playerId" element={<WhereAmI />} />
        </Routes>
      </MemoryRouter>
    </UseCasesContext.Provider>,
  )
  return useCases
}

// Filas de la lista de un ranking (sin el líder), con su puesto y nombre.
const rows = (region) =>
  within(region)
    .getAllByRole('listitem')
    .map((li) => li.textContent)

describe('RankingsScreen', () => {
  it('al entrar enseña el histórico de todas las competiciones, con las 7 clasificaciones en orden', async () => {
    const useCases = renderScreen()

    await screen.findByRole('region', { name: 'Goleadores' })
    expect(useCases.getRankings).toHaveBeenCalledWith({ seasonId: null, competitionId: null })
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual([
      'Goleadores',
      'Asistencias',
      'Goles + asistencias',
      'Mejor valorado',
      'MVPs',
      'Partidos jugados',
      'Tarjetas',
    ])
    expect(screen.getByRole('button', { name: 'Histórico' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('el líder va destacado con su cifra, y debajo hasta el 5.º; los empatados comparten puesto', async () => {
    renderScreen()

    const scorers = await screen.findByRole('region', { name: 'Goleadores' })
    const leader = within(scorers).getByRole('link', { name: 'Chino' }).closest('[data-leader]')
    expect(leader).toHaveTextContent('87')
    expect(rows(scorers)).toEqual(['2Rubio61', '3PachecoExjugador44', '4Dani30', '4Lolo30'])
  })

  it('«Ver todos» enseña el resto del ranking', async () => {
    const user = userEvent.setup()
    renderScreen()

    const scorers = await screen.findByRole('region', { name: 'Goleadores' })
    await user.click(within(scorers).getByRole('button', { name: 'Ver todos (7)' }))

    expect(rows(scorers)).toEqual(['2Rubio61', '3PachecoExjugador44', '4Dani30', '4Lolo30', '6Nacho12', '7Gato2'])
    expect(within(scorers).queryByRole('button', { name: /Ver todos/ })).not.toBeInTheDocument()
  })

  it('con 5 o menos no hay «Ver todos»', async () => {
    renderScreen()

    const mvps = await screen.findByRole('region', { name: 'Asistencias' })
    expect(within(mvps).queryByRole('button', { name: /Ver todos/ })).not.toBeInTheDocument()
  })

  it('mejor valorado: dice el mínimo y deja fuera a quien no llega', async () => {
    renderScreen()

    const rated = await screen.findByRole('region', { name: 'Mejor valorado' })
    expect(rated).toHaveTextContent('Mínimo 15 partidos con nota')
    expect(within(rated).getByRole('link', { name: 'Rubio' }).closest('[data-leader]')).toHaveTextContent('8,1')
    expect(rows(rated)).toEqual(['2Chino7,9']) // Pacheco tiene 9,5 pero solo 4 partidos con nota
  })

  it('un ranking sin nadie lo dice', async () => {
    renderScreen()

    const cards = await screen.findByRole('region', { name: 'Tarjetas' })
    expect(cards).toHaveTextContent('Nadie todavía.')
  })

  it('con un toque se elige temporada y competición, y quedan en la URL', async () => {
    const user = userEvent.setup()
    const useCases = renderScreen()

    await user.click(await screen.findByRole('button', { name: '2025/26' }))
    await user.click(screen.getByRole('button', { name: 'Copa' }))

    await waitFor(() => expect(useCases.getRankings).toHaveBeenLastCalledWith({ seasonId: 1, competitionId: 2 }))
    expect(screen.getByRole('button', { name: '2025/26' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Histórico' }))
    await waitFor(() => expect(useCases.getRankings).toHaveBeenLastCalledWith({ seasonId: null, competitionId: 2 }))
  })

  it('una temporada que ya no existe vuelve al histórico', async () => {
    const useCases = renderScreen({}, '/rankings?temporada=99')

    await screen.findByRole('region', { name: 'Goleadores' })
    expect(useCases.getRankings).toHaveBeenLastCalledWith({ seasonId: null, competitionId: null })
  })

  it('al pulsar un jugador se abre su ficha', async () => {
    const user = userEvent.setup()
    renderScreen({}, '/rankings?competicion=1')

    const scorers = await screen.findByRole('region', { name: 'Goleadores' })
    await user.click(within(scorers).getByRole('link', { name: 'Rubio' }))

    expect(screen.getByText('Estás en /jugador/2?competicion=1')).toBeInTheDocument()
  })

  it('sin datos todavía, lo dice', async () => {
    renderScreen({ getRankings: vi.fn().mockResolvedValue({ players: [], teamRatedMatches: 0 }) })

    expect(await screen.findByText('Todavía no hay estadísticas.')).toBeInTheDocument()
  })

  it('si falla, lo dice y deja reintentar', async () => {
    const user = userEvent.setup()
    const getRankings = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue({ players: PLAYERS, teamRatedMatches: 45 })
    renderScreen({ getRankings })

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los rankings.')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByRole('region', { name: 'Goleadores' })).toBeInTheDocument()
  })
})
