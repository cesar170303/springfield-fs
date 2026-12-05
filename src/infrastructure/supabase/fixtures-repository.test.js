import { describe, expect, it } from 'vitest'
import { createSupabaseFixturesRepository } from './fixtures-repository'

// Cliente falso: apunta los pasos de la consulta ([['from', 'matches'], ['select', …], …]) y responde `result`.
function setup(result) {
  const steps = []
  const query = new Proxy(
    {},
    {
      get(_, step) {
        if (step === 'then') return (resolve) => resolve(result)
        return (...args) => {
          steps.push([step, ...args])
          return query
        }
      },
    },
  )
  const from = (table) => {
    steps.push(['from', table])
    return query
  }
  return { steps, repository: createSupabaseFixturesRepository({ from }) }
}

const COLUMNS =
  'id, round, match_date, opponent, venue, is_home, goals_for, goals_against, is_finished, competitions(name, type)'
const ROW = {
  id: 4,
  round: 5,
  match_date: '2026-11-22T17:30:00+00:00',
  opponent: 'CD Ejemplo',
  venue: 'P.M. La Maso',
  is_home: false,
  goals_for: 3,
  goals_against: 2,
  is_finished: true,
  competitions: { name: 'Primera División Liga Local', type: 'league' },
}

describe('repositorio del calendario', () => {
  it('da los partidos de la temporada ya traducidos (el orden lo pone el dominio)', async () => {
    const { steps, repository } = setup({ data: [ROW], error: null })

    expect(await repository.getFixtures({ seasonId: 2, competitionId: null })).toEqual([
      {
        id: 4,
        label: 'J5',
        round: 5,
        competitionName: 'Primera División Liga Local',
        date: new Date('2026-11-22T17:30:00Z'),
        opponent: 'CD Ejemplo',
        venue: 'P.M. La Maso',
        isHome: false,
        goalsFor: 3,
        goalsAgainst: 2,
        isFinished: true,
      },
    ])
    expect(steps).toEqual([
      ['from', 'matches'],
      ['select', COLUMNS],
      ['eq', 'season_id', 2],
    ])
  })

  it('con competición, filtra también por ella', async () => {
    const { steps, repository } = setup({ data: [], error: null })

    await repository.getFixtures({ seasonId: 2, competitionId: 7 })
    expect(steps).toContainEqual(['eq', 'competition_id', 7])
  })

  it('si Supabase falla, lanza una frase legible', async () => {
    const { repository } = setup({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } })

    await expect(repository.getFixtures({ seasonId: 2, competitionId: null })).rejects.toThrow(
      'No se pudieron cargar los partidos. Inténtalo de nuevo.',
    )
  })
})
