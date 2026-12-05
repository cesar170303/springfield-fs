import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import MatchEditor from './MatchEditor'
import { UseCasesContext } from '../../use-cases-context'

const FILTERS = { seasons: [{ id: 2, name: '2026/27', isCurrent: true }], competitions: [], initialSeasonId: 2 }
const COMPETITIONS = [
  { id: 1, name: 'Liga', type: 'league' },
  { id: 2, name: 'Copa local', type: 'cup' },
]
const J6 = {
  id: 6,
  competitionId: 1,
  competition: COMPETITIONS[0],
  label: 'J6',
  round: 6,
  date: new Date(2026, 10, 22, 18, 30),
  opponent: 'CD Mejorada',
  goalsFor: 4,
  goalsAgainst: 2,
  isFinished: false,
}
const J5 = { ...J6, id: 5, label: 'J5', round: 5, opponent: 'Inter Arganda', isFinished: true }

// «Ahora» es el 26 nov a mediodía (hora local).
beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 10, 26, 12, 0), toFake: ['Date'] }))
afterEach(() => vi.useRealTimers())

function List() {
  const { pathname, state } = useLocation()
  return (
    <p>
      Lista en {pathname}: {state?.ok}
    </p>
  )
}

function renderEditor(entry = '/admin/partidos/6?temporada=2', overrides = {}) {
  const useCases = {
    getSquadFilters: vi.fn().mockResolvedValue(FILTERS),
    listMatches: vi.fn().mockResolvedValue({ competitions: COMPETITIONS, matches: [J6, J5] }),
    saveMatch: vi.fn().mockResolvedValue(6),
    deleteMatch: vi.fn().mockResolvedValue(),
    getMatchSquad: vi.fn().mockResolvedValue([]),
    getMatchGoals: vi.fn().mockResolvedValue({ players: [], goals: [], missedPenalties: [] }),
    finishMatch: vi.fn().mockResolvedValue(),
    reopenMatch: vi.fn().mockResolvedValue(),
    getMvpTie: vi.fn().mockResolvedValue([]),
    ...overrides,
  }
  render(
    <UseCasesContext.Provider value={useCases}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/admin/partidos/:matchId" element={<MatchEditor />} />
          <Route path="/admin/partidos" element={<List />} />
        </Routes>
      </MemoryRouter>
    </UseCasesContext.Provider>,
  )
  return useCases
}

describe('MatchEditor', () => {
  it('enseña el partido: etiqueta, fecha, estado, rival y resultado', async () => {
    renderEditor()

    expect(await screen.findByRole('heading', { name: 'CD Mejorada' })).toBeInTheDocument()
    expect(screen.getByText('J6, 22 nov 18:30 · Por terminar')).toBeInTheDocument()
    expect(screen.getByText('4–2')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a partidos' })).toHaveAttribute(
      'href',
      '/admin/partidos?temporada=2',
    )
  })

  it('sin resultado, no enseña marcador (una raya junto al rival parecería parte del nombre)', async () => {
    renderEditor(undefined, {
      listMatches: vi.fn().mockResolvedValue({
        competitions: COMPETITIONS,
        matches: [{ ...J6, goalsFor: null, goalsAgainst: null }],
      }),
    })

    expect(await screen.findByRole('heading', { name: 'CD Mejorada' })).toBeInTheDocument()
    expect(screen.queryByText('–')).not.toBeInTheDocument()
  })

  it('«Datos del partido» trae sus valores y, al guardar, vuelve a la lista, que lo anuncia', async () => {
    const useCases = renderEditor()

    expect(await screen.findByLabelText('Fecha')).toHaveValue('2026-11-22')
    expect(screen.getByLabelText('Hora')).toHaveValue('18:30')
    expect(screen.getByLabelText('Goles a favor')).toHaveValue(4)
    await userEvent.clear(screen.getByLabelText('Goles en contra'))
    await userEvent.type(screen.getByLabelText('Goles en contra'), '3')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(useCases.saveMatch).toHaveBeenCalledWith(
      expect.objectContaining({ id: 6, seasonId: 2, goalsFor: '4', goalsAgainst: '3', round: '6' }),
    )
    expect(await screen.findByText('Lista en /admin/partidos: Datos guardados.')).toBeInTheDocument()
  })

  it('un partido fuera de casa conserva «Visitante» y su pabellón al editarlo', async () => {
    const away = { ...J6, isHome: false, venue: 'P.M. La Maso' }
    const useCases = renderEditor(undefined, {
      listMatches: vi.fn().mockResolvedValue({ competitions: COMPETITIONS, matches: [away, J5] }),
    })

    expect(await screen.findByLabelText('Local o visitante')).toHaveValue('away')
    expect(screen.getByLabelText('Pabellón (opcional)')).toHaveValue('P.M. La Maso')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(useCases.saveMatch).toHaveBeenCalledWith(expect.objectContaining({ isHome: false, venue: 'P.M. La Maso' }))
  })

  it('debajo de los datos, la convocatoria del partido', async () => {
    const useCases = renderEditor()

    expect(await screen.findByRole('region', { name: 'Convocatoria' })).toBeInTheDocument()
    // La sección se pinta antes de pedir sus datos (la petición sale de un efecto): hay que esperar a la llamada.
    await vi.waitFor(() => expect(useCases.getMatchSquad).toHaveBeenCalledWith({ matchId: 6, seasonId: 2 }))
  })

  it('después, los goles del partido, con su resultado para contar los que faltan', async () => {
    const useCases = renderEditor()

    expect(await screen.findByRole('region', { name: 'Goles' })).toBeInTheDocument()
    // «0 de 4» solo sale con los goles ya cargados; antes, la llamada podría no haberse hecho aún.
    expect(await screen.findByText('0 de 4 con goleador')).toBeInTheDocument()
    expect(useCases.getMatchGoals).toHaveBeenCalledWith({ matchId: 6, seasonId: 2 })
  })

  it('al guardar la convocatoria, vuelve a la lista, que lo anuncia', async () => {
    renderEditor(undefined, {
      getMatchSquad: vi.fn().mockResolvedValue([
        {
          playerId: 3,
          name: 'Checo',
          shirtNumber: 7,
          called: true,
          minutes: 30,
          yellow: false,
          red: false,
          canLeave: true,
        },
      ]),
      saveMatchSquad: vi.fn().mockResolvedValue(),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Guardar convocatoria' }))

    expect(await screen.findByText('Lista en /admin/partidos: Convocatoria guardada.')).toBeInTheDocument()
  })

  it('al final, «Terminar partido»; al terminarlo, vuelve a la lista, que lo anuncia', async () => {
    const useCases = renderEditor(undefined, {
      getMatchGoals: vi.fn().mockResolvedValue({
        players: [{ playerId: 3, name: 'Checo' }],
        goals: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
        missedPenalties: [],
      }),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Terminar y abrir la votación' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, terminar' }))

    expect(useCases.finishMatch).toHaveBeenCalledWith(6)
    expect(
      await screen.findByText(
        'Lista en /admin/partidos: Partido terminado. La votación está abierta hasta el 29 nov 18:30.',
      ),
    ).toBeInTheDocument()
  })

  it('al apuntar el último gol, «Terminar partido» deja de avisar de goles por asignar', async () => {
    const players = [
      { playerId: 3, name: 'Checo' },
      { playerId: 4, name: 'Navi' },
    ]
    const goal = (id) => ({ id, scorerId: 3, scorer: 'Checo', detail: 'Sin asistencia' })
    renderEditor(undefined, {
      getMatchGoals: vi
        .fn()
        .mockResolvedValueOnce({ players, goals: [goal(1), goal(2), goal(3)], missedPenalties: [] })
        .mockResolvedValueOnce({ players, goals: [goal(1), goal(2), goal(3)], missedPenalties: [] })
        .mockResolvedValue({ players, goals: [goal(1), goal(2), goal(3), goal(4)], missedPenalties: [] }),
      addGoal: vi.fn().mockResolvedValue(),
    })
    const finish = await screen.findByRole('region', { name: 'Terminar partido' })
    expect(await within(finish).findByText(/Falta 1 gol por asignar/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '+ Gol' }))
    await userEvent.click(
      within(screen.getByRole('group', { name: '¿Quién marcó?' })).getByRole('button', { name: 'Navi' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Sin asistencia' }))

    await vi.waitFor(() => expect(within(finish).queryByText(/Falta 1 gol por asignar/)).not.toBeInTheDocument())
  })

  it('con un empate de MVP, arriba, elegir al MVP; al guardarlo, vuelve a la lista', async () => {
    const useCases = renderEditor('/admin/partidos/5?temporada=2', {
      getMvpTie: vi.fn().mockResolvedValue([
        { playerId: 3, name: 'Checo', rating: 8.33 },
        { playerId: 4, name: 'Navi', rating: 8.33 },
      ]),
      saveMvp: vi.fn().mockResolvedValue(),
    })

    const tie = await screen.findByRole('region', { name: 'Empate de MVP' })
    await userEvent.click(within(tie).getByRole('radio', { name: /Navi/ }))
    await userEvent.click(within(tie).getByRole('button', { name: 'Guardar MVP' }))

    expect(useCases.getMvpTie).toHaveBeenCalledWith({ matchId: 5, seasonId: 2 })
    expect(useCases.saveMvp).toHaveBeenCalledWith({ matchId: 5, playerId: 4 })
    expect(await screen.findByText('Lista en /admin/partidos: MVP guardado: Navi.')).toBeInTheDocument()
  })

  it('un partido terminado se puede reabrir', async () => {
    renderEditor('/admin/partidos/5?temporada=2')

    expect(await screen.findByRole('button', { name: 'Reabrir partido' })).toBeInTheDocument()
  })

  it('lo que rechace la base de datos se explica con su frase, y se queda en el partido', async () => {
    renderEditor(undefined, {
      saveMatch: vi
        .fn()
        .mockRejectedValue(new Error('La votación de este partido ya se cerró: esa fecha la volvería a abrir.')),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('esa fecha la volvería a abrir')
  })

  it('un partido sin terminar se borra con confirmación y vuelve a la lista', async () => {
    const useCases = renderEditor()

    await userEvent.click(await screen.findByRole('button', { name: 'Borrar partido' }))
    expect(
      screen.getByText('¿Borrar el partido J6 contra CD Mejorada? Se borran también su convocatoria y sus goles.'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }))

    expect(useCases.deleteMatch).toHaveBeenCalledWith(6)
    expect(await screen.findByText('Lista en /admin/partidos: Partido borrado.')).toBeInTheDocument()
  })

  it('un partido terminado no tiene «Borrar partido»', async () => {
    renderEditor('/admin/partidos/5?temporada=2')

    expect(await screen.findByRole('heading', { name: 'Inter Arganda' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Borrar partido' })).not.toBeInTheDocument()
  })

  it('anuncia lo que llega de la pantalla anterior (partido recién creado)', async () => {
    renderEditor({ pathname: '/admin/partidos/6', search: '?temporada=2', state: { ok: 'Partido creado.' } })

    expect(await screen.findByText('Partido creado.')).toHaveAttribute('role', 'status')
  })

  it('un partido que no está en la temporada lo dice', async () => {
    renderEditor('/admin/partidos/99?temporada=2')

    expect(await screen.findByText('Este partido no existe en esta temporada.')).toBeInTheDocument()
  })

  it('si no se puede cargar, lo dice y deja reintentar', async () => {
    renderEditor(undefined, {
      listMatches: vi
        .fn()
        .mockRejectedValueOnce(new Error('No se pudieron cargar los partidos.'))
        .mockResolvedValue({ competitions: COMPETITIONS, matches: [J6] }),
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los partidos.')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByRole('heading', { name: 'CD Mejorada' })).toBeInTheDocument()
  })
})
