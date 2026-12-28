import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router'
import VoteScreen from './VoteScreen'
import { AuthContext } from '../auth/auth-context'
import { UseCasesContext } from '../use-cases-context'

const vote = (matchId, id, name, over = {}) => ({
  matchId,
  player: { id, name, position: 'winger', photoUrl: null, shirtNumber: id },
  minutes: 30,
  goals: 0,
  assists: 0,
  goalsConceded: null,
  myScore: null,
  ...over,
})
const match = (matchId, label, pending, voted = []) => ({
  matchId,
  label,
  opponent: `Rival ${label}`,
  goalsFor: 4,
  goalsAgainst: 2,
  matchDate: new Date('2026-11-25T18:00:00Z'),
  votingClosesAt: new Date('2026-12-02T18:00:00Z'),
  pending,
  voted,
  draft: [],
})

const J5 = match(
  1,
  'J5',
  [vote(1, 7, 'Tito', { goals: 2, assists: 1 }), vote(1, 9, 'Nano')],
  [vote(1, 4, 'Chema', { myScore: 6.5 })],
)
const COPA = match(2, 'Copa J2', [vote(2, 9, 'Nano')])

function setup(session = [J5], castVotes = vi.fn().mockResolvedValue(undefined)) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const useCases = { getVoteSession: vi.fn().mockResolvedValue(session), castVotes, saveVoteDraft: vi.fn() }
  const view = render(
    <UseCasesContext.Provider value={useCases}>
      <AuthContext.Provider value={{ user: { id: 'u1' } }}>
        <MemoryRouter>
          <VoteScreen />
        </MemoryRouter>
      </AuthContext.Provider>
    </UseCasesContext.Provider>,
  )
  return { user, ...useCases, ...view }
}

const setScore = (value) => fireEvent.change(screen.getByLabelText('Tu nota'), { target: { value: String(value) } })

// El botón dice la nota que se va a votar: «Aceptar un 7,5».
const acceptButton = () => screen.getByRole('button', { name: /^Aceptar un / })

/** Vota a los dos de J5: Tito, 7; Nano, 8,5. */
async function voteAll(user) {
  for (const score of [7, 8.5]) {
    setScore(score)
    await user.click(acceptButton())
  }
}
const J5_BALLOT = {
  matchId: 1,
  votes: [
    { playerId: 7, score: 7 },
    { playerId: 9, score: 8.5 },
  ],
}

async function start(user) {
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
}

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => vi.useRealTimers())

describe('VoteScreen', () => {
  it('sin nada pendiente, lo dice', async () => {
    setup([])
    expect(await screen.findByText('No tienes votaciones pendientes.')).toBeInTheDocument()
  })

  it('la portada dice qué partido es y a cuántos te faltan; «Empezar» enseña la primera tarjeta', async () => {
    const { user } = setup([J5, COPA])

    expect(await screen.findByRole('heading', { name: 'Vota a tus compañeros' })).toBeInTheDocument()
    expect(screen.getByText(/J5 · Springfield 4–2 Rival J5/)).toBeInTheDocument()
    expect(screen.getByText(/2 compañeros/)).toBeInTheDocument()
    expect(screen.getByText(/Se envía cuando votas a todos/)).toBeInTheDocument()
    expect(screen.getByText(/Después, Copa J2/)).toBeInTheDocument()

    await start(user)

    expect(screen.getByRole('heading', { name: 'Tito' })).toBeInTheDocument()
    expect(screen.getByText('1 de 2')).toBeInTheDocument()
    expect(screen.getByText('goles').previousSibling).toHaveTextContent('2')
  })

  it('empieza sin nota y sin nota no se vota', async () => {
    const { user, castVotes } = setup()
    await start(user)

    expect(screen.getByLabelText('Tu nota')).toHaveAttribute('aria-valuetext', 'sin nota')
    await user.click(screen.getByRole('button', { name: 'Elige una nota' }))

    expect(screen.getByRole('status')).toHaveTextContent('Elige una nota con la barra antes de votar.')
    expect(screen.getByRole('heading', { name: 'Tito' })).toBeInTheDocument()
    expect(castVotes).not.toHaveBeenCalled()
  })

  it('el aviso se va solo a los 2 s', async () => {
    const { user } = setup()
    await start(user)
    await user.click(screen.getByRole('button', { name: 'Elige una nota' }))

    await act(() => vi.advanceTimersByTime(1500))
    expect(screen.getByRole('status')).toHaveTextContent('Elige una nota con la barra antes de votar.')
    await act(() => vi.advanceTimersByTime(500))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('al votar pasa a la siguiente, y sin votar a todos no se envía nada', async () => {
    const { user, castVotes } = setup()
    await start(user)

    setScore(7.5)
    expect(screen.getByLabelText('Tu nota')).toHaveAttribute('aria-valuetext', '7,5')
    await user.click(acceptButton())

    expect(screen.getByRole('heading', { name: 'Nano' })).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.textContent === 'Votado 7,5 a Tito')).toBeInTheDocument()
    expect(screen.getByText('2 de 2')).toBeInTheDocument()

    await act(() => vi.advanceTimersByTime(60000))
    expect(castVotes).not.toHaveBeenCalled()
  })

  it('al votar al último, las notas de todos se envían juntas a los 5 s, no antes', async () => {
    const { user, castVotes } = setup()
    await start(user)
    await voteAll(user)

    await act(() => vi.advanceTimersByTime(4000))
    expect(castVotes).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTime(1000))
    expect(castVotes).toHaveBeenCalledTimes(1)
    expect(castVotes).toHaveBeenCalledWith(J5_BALLOT)
  })

  it('deshacer la última nota para el envío hasta que se vuelve a votar', async () => {
    const { user, castVotes } = setup()
    await start(user)
    await voteAll(user)
    await user.click(screen.getByRole('button', { name: /Deshacer/ }))

    expect(screen.getByRole('heading', { name: 'Nano' })).toBeInTheDocument()
    await act(() => vi.advanceTimersByTime(6000))
    expect(castVotes).not.toHaveBeenCalled()

    setScore(5)
    await user.click(acceptButton())
    await act(() => vi.advanceTimersByTime(5000))
    expect(castVotes).toHaveBeenCalledWith({ matchId: 1, votes: [J5_BALLOT.votes[0], { playerId: 9, score: 5 }] })
  })

  it('la cuenta atrás empieza en 5 aunque lleves rato en la pantalla', async () => {
    const { user } = setup()
    await start(user)
    await act(() => vi.advanceTimersByTime(20000))

    setScore(8)
    await user.click(acceptButton())

    expect(screen.getByRole('button', { name: 'Deshacer (5)' })).toBeInTheDocument()
    await act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByRole('button', { name: 'Deshacer (4)' })).toBeInTheDocument()
  })

  it('«Deshacer» dentro de los 5 s devuelve la tarjeta y no envía nada', async () => {
    const { user, castVotes } = setup()
    await start(user)

    setScore(8)
    await user.click(acceptButton())
    await user.click(screen.getByRole('button', { name: /Deshacer/ }))

    expect(screen.getByRole('heading', { name: 'Tito' })).toBeInTheDocument()
    await act(() => vi.advanceTimersByTime(6000))
    expect(castVotes).not.toHaveBeenCalled()
  })

  it('si falla el envío por la red, lo avisa, conserva las notas y deja reintentar', async () => {
    const castVotes = vi
      .fn()
      .mockRejectedValueOnce(new Error('No se pudieron guardar tus notas. Vuelve a intentarlo.'))
      .mockResolvedValue(undefined)
    const { user } = setup([J5], castVotes)
    await start(user)
    await voteAll(user)
    await act(() => vi.advanceTimersByTime(5000))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron guardar tus notas.')
    expect(screen.queryByRole('heading', { name: 'Has votado a todos' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(castVotes).toHaveBeenCalledTimes(2)
    expect(castVotes).toHaveBeenLastCalledWith(J5_BALLOT)
    expect(await screen.findByRole('heading', { name: 'Has votado a todos' })).toBeInTheDocument()
  })

  it('si la votación cerró o ya habías votado, lo avisa y vuelve a cargarla en vez de reintentar', async () => {
    const closed = Object.assign(new Error('La votación de este partido ya está cerrada.'), { final: true })
    const { user, castVotes, getVoteSession } = setup([J5], vi.fn().mockRejectedValue(closed))
    await start(user)
    await voteAll(user)
    await act(() => vi.advanceTimersByTime(5000))

    expect(await screen.findByRole('alert')).toHaveTextContent('La votación de este partido ya está cerrada.')
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
    getVoteSession.mockResolvedValue([])
    await user.click(screen.getByRole('button', { name: 'Volver a cargar' }))

    expect(await screen.findByText('No tienes votaciones pendientes.')).toBeInTheDocument()
    expect(castVotes).toHaveBeenCalledTimes(1)
  })

  it('«Saltar por ahora» lo pasa al final; al último no se le puede saltar', async () => {
    const { user } = setup()
    await start(user)

    await user.click(screen.getByRole('button', { name: 'Saltar por ahora' }))
    expect(screen.getByRole('heading', { name: 'Nano' })).toBeInTheDocument()
    expect(screen.getByText('1 de 2')).toBeInTheDocument()

    setScore(6)
    await user.click(acceptButton())
    await user.click(screen.getByRole('button', { name: 'Saltar por ahora' }))

    expect(screen.getByRole('status')).toHaveTextContent('Es el último que te falta: no se puede saltar.')
    expect(screen.getByRole('heading', { name: 'Tito' })).toBeInTheDocument()
  })

  it('al acabar un partido pasa al siguiente, y al acabar todos enseña tus notas', async () => {
    const { user } = setup([J5, COPA])
    await start(user)

    for (const score of [7, 8.5]) {
      setScore(score)
      await user.click(acceptButton())
    }
    expect(screen.getByText(/Enviando tus notas/)).toBeInTheDocument()
    await act(() => vi.advanceTimersByTime(5000))

    expect(await screen.findByRole('heading', { name: 'Siguiente partido' })).toBeInTheDocument()
    expect(screen.getByText(/Copa J2 · Springfield 4–2 Rival Copa J2/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Seguir votando' }))

    setScore(9)
    await user.click(acceptButton())
    await act(() => vi.advanceTimersByTime(5000))

    expect(await screen.findByRole('heading', { name: 'Has votado a todos' })).toBeInTheDocument()
    expect(screen.getByText(/J5 · Rival J5 · medias el 2 dic/)).toBeInTheDocument()
    // Las de hoy y la que ya tenías de otro día (Chema, 6,5); solo las ves tú.
    for (const [name, score] of [
      ['Tito', '7'],
      ['Nano', '8,5'],
      ['Chema', '6,5'],
    ]) {
      expect(screen.getAllByText(name)[0].nextSibling).toHaveTextContent(score)
    }
    expect(screen.getByRole('link', { name: 'Volver a la plantilla' })).toHaveAttribute('href', '/')
  })

  it('cuando la base de datos confirma la votación, pide al marco que vuelva a contar los pendientes', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const refreshPendingVotes = vi.fn()
    const useCases = {
      getVoteSession: vi.fn().mockResolvedValue([J5]),
      castVotes: vi.fn().mockResolvedValue(undefined),
      saveVoteDraft: vi.fn(),
    }
    render(
      <UseCasesContext.Provider value={useCases}>
        <AuthContext.Provider value={{ user: { id: 'u1' } }}>
          <MemoryRouter>
            <Routes>
              <Route element={<Outlet context={{ pendingVotes: 2, refreshPendingVotes }} />}>
                <Route index element={<VoteScreen />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </UseCasesContext.Provider>,
    )
    await start(user)

    await voteAll(user)
    expect(refreshPendingVotes).not.toHaveBeenCalled() // aún se puede deshacer
    await act(() => vi.advanceTimersByTime(5000))

    expect(refreshPendingVotes).toHaveBeenCalledTimes(1)
  })

  it('si sales sin votar a todos, no se envía nada', async () => {
    const { user, castVotes, unmount } = setup()
    await start(user)
    setScore(7)
    await user.click(acceptButton())
    unmount()
    await act(() => vi.advanceTimersByTime(6000))

    expect(castVotes).not.toHaveBeenCalled()
  })

  it('cada nota aceptada o deshecha actualiza el borrador de tu cuenta', async () => {
    const { user, saveVoteDraft } = setup()
    await start(user)
    setScore(7)
    await user.click(acceptButton())
    expect(saveVoteDraft).toHaveBeenLastCalledWith({ userId: 'u1', matchId: 1, votes: [{ playerId: 7, score: 7 }] })

    await user.click(screen.getByRole('button', { name: /Deshacer/ }))
    expect(saveVoteDraft).toHaveBeenLastCalledWith({ userId: 'u1', matchId: 1, votes: [] })
  })

  it('con un borrador, sigue por quien falta y al final envía las notas de todos', async () => {
    const { user, castVotes, getVoteSession } = setup([{ ...J5, draft: [{ playerId: 7, score: 7 }] }])

    expect(await screen.findByText(/Ya llevas 1 de 2/)).toBeInTheDocument()
    expect(getVoteSession).toHaveBeenCalledWith('u1')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(screen.getByRole('heading', { name: 'Nano' })).toBeInTheDocument()
    expect(screen.getByText('2 de 2')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Deshacer/ })).not.toBeInTheDocument()

    setScore(8.5)
    await user.click(acceptButton())
    await act(() => vi.advanceTimersByTime(5000))
    expect(castVotes).toHaveBeenCalledWith(J5_BALLOT)
  })

  it('si sales durante la última cuenta atrás, las notas se envían en ese momento, una sola vez', async () => {
    const { user, castVotes, unmount } = setup()
    await start(user)
    await voteAll(user)
    unmount()
    await act(() => vi.advanceTimersByTime(6000))

    expect(castVotes).toHaveBeenCalledTimes(1)
    expect(castVotes).toHaveBeenCalledWith(J5_BALLOT)
  })
})
