import { describe, expect, it, vi } from 'vitest'
import { createFixturesUseCases } from './fixtures'

describe('casos de uso del calendario', () => {
  it('pide los partidos con los filtros y los da separados en todos, jugados y próximos', async () => {
    const played = { id: 1, date: new Date('2026-11-15T18:00:00Z'), isFinished: true }
    const next = { id: 2, date: new Date('2026-11-29T18:00:00Z'), isFinished: false }
    const fixturesRepository = { getFixtures: vi.fn().mockResolvedValue([next, played]) }
    const { getFixtures } = createFixturesUseCases({ fixturesRepository })

    expect(await getFixtures({ seasonId: 2, competitionId: null })).toEqual({
      all: [played, next],
      played: [played],
      upcoming: [next],
    })
    expect(fixturesRepository.getFixtures).toHaveBeenCalledWith({ seasonId: 2, competitionId: null })
  })
})
