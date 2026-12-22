import { describe, expect, it, vi } from 'vitest'
import { createVoteUseCases } from './vote'

const row = (over) => ({
  matchId: 1,
  label: 'J5',
  opponent: 'CD Parla',
  goalsFor: 4,
  goalsAgainst: 2,
  matchDate: new Date('2026-11-25T18:00:00Z'),
  votingClosesAt: new Date('2026-12-02T18:00:00Z'),
  player: { id: 7, name: 'Tito' },
  minutes: 34,
  goals: 0,
  assists: 0,
  goalsConceded: null,
  myScore: null,
  ...over,
})

function setup(rows = [], draft = null) {
  const voteRepository = {
    getMyOpenVotes: vi.fn().mockResolvedValue(rows),
    getNextVotingClose: vi.fn().mockResolvedValue(null),
    castVotes: vi.fn().mockResolvedValue(undefined),
  }
  // Borrador en memoria, como el del navegador.
  const voteDraftStore = {
    load: vi.fn(() => draft),
    save: vi.fn((next) => (draft = next)),
    clear: vi.fn(() => (draft = null)),
  }
  const useCases = createVoteUseCases({ voteRepository, voteDraftStore, random: () => 0.999 })
  return { voteRepository, voteDraftStore, useCases, stored: () => draft }
}

describe('casos de uso de la votación', () => {
  it('getVoteSession agrupa por partido lo que devuelve el repositorio', async () => {
    const { useCases } = setup([row(), row({ player: { id: 9, name: 'Nano' }, myScore: 7.5 })])

    const [match] = await useCases.getVoteSession()

    expect(match.label).toBe('J5')
    expect(match.pending.map((v) => v.player.name)).toEqual(['Tito'])
    expect(match.voted.map((v) => v.myScore)).toEqual([7.5])
  })

  it('getVoteSession deja fuera los partidos en los que ya no queda nadie por votar', async () => {
    const { useCases } = setup([row({ myScore: 8 })])
    expect(await useCases.getVoteSession()).toEqual([])
  })

  describe('borrador de una votación a medias', () => {
    const rows = [row(), row({ player: { id: 9, name: 'Nano' } })]
    const votes = [{ playerId: 7, score: 7.5 }]

    it('lo guardado vuelve con la votación, solo para la misma cuenta', async () => {
      const { useCases } = setup(rows)
      useCases.saveVoteDraft({ userId: 'u1', matchId: 1, votes })

      expect((await useCases.getVoteSession('u2'))[0].draft).toEqual([])
      expect((await useCases.getVoteSession('u1'))[0].draft).toEqual(votes)
    })

    it('guardar un partido conserva el borrador de los demás, pero nunca el de otra cuenta', () => {
      const { useCases, stored } = setup()
      useCases.saveVoteDraft({ userId: 'u1', matchId: 1, votes })
      useCases.saveVoteDraft({ userId: 'u1', matchId: 2, votes })
      expect(stored()).toEqual({ userId: 'u1', matches: { 1: votes, 2: votes } })

      useCases.saveVoteDraft({ userId: 'u2', matchId: 3, votes })
      expect(stored()).toEqual({ userId: 'u2', matches: { 3: votes } })
    })

    it('al cargar olvida los partidos que ya no están abiertos', async () => {
      const { useCases, stored } = setup(rows, { userId: 'u1', matches: { 1: votes, 5: votes } })
      await useCases.getVoteSession('u1')
      expect(stored()).toEqual({ userId: 'u1', matches: { 1: votes } })
    })

    it('se borra al enviarse la votación, pero no si el envío falla', async () => {
      const { useCases, voteRepository, stored } = setup(rows, { userId: 'u1', matches: { 1: votes, 2: votes } })
      voteRepository.castVotes.mockRejectedValueOnce(new Error('sin red'))

      await expect(useCases.castVotes({ matchId: 1, votes })).rejects.toThrow('sin red')
      expect(stored().matches).toHaveProperty('1')

      await useCases.castVotes({ matchId: 1, votes })
      expect(stored().matches).toEqual({ 2: votes })
    })

    it('clearVoteDraft lo borra entero (al cerrar sesión)', () => {
      const { useCases, stored } = setup([], { userId: 'u1', matches: { 1: votes } })
      useCases.clearVoteDraft()
      expect(stored()).toBeNull()
    })
  })

  it('getNextVotingClose da el próximo cierre de votación del equipo', async () => {
    const { useCases, voteRepository } = setup()
    const closesAt = new Date('2026-12-02T18:00:00Z')
    voteRepository.getNextVotingClose.mockResolvedValue(closesAt)
    expect(await useCases.getNextVotingClose()).toBe(closesAt)
  })

  it('castVotes envía todas las notas del partido en una sola llamada', async () => {
    const { useCases, voteRepository } = setup()
    const ballot = {
      matchId: 1,
      votes: [
        { playerId: 7, score: 7.5 },
        { playerId: 9, score: 6 },
      ],
    }
    await useCases.castVotes(ballot)
    expect(voteRepository.castVotes).toHaveBeenCalledTimes(1)
    expect(voteRepository.castVotes).toHaveBeenCalledWith(ballot)
  })

  it('castVotes no envía nada si alguna nota falta o está fuera de la escala', async () => {
    const { useCases, voteRepository } = setup()
    for (const score of [null, 7.3]) {
      const votes = [
        { playerId: 9, score: 6 },
        { playerId: 7, score },
      ]
      await expect(useCases.castVotes({ matchId: 1, votes })).rejects.toThrow('Elige una nota')
    }
    expect(voteRepository.castVotes).not.toHaveBeenCalled()
  })
})
