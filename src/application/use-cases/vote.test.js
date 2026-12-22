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

function setup(rows = []) {
  const voteRepository = {
    getMyOpenVotes: vi.fn().mockResolvedValue(rows),
    castVotes: vi.fn().mockResolvedValue(undefined),
  }
  return { voteRepository, useCases: createVoteUseCases({ voteRepository, random: () => 0.999 }) }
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
