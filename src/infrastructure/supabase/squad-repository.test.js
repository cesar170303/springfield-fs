import { describe, expect, it, vi } from 'vitest'
import { createSupabaseSquadRepository } from './squad-repository'

// Fila tal como la devuelve get_squad_stats (solo las columnas que usa la app y alguna de más).
const row = {
  player_id: 7,
  first_name: 'Luis',
  last_name: 'Pérez',
  nickname: 'Chino',
  shirt_number: 10,
  position: 'winger',
  status: 'available',
  photo_path: 'players/7.webp',
  matches_called: 13,
  matches_played: 12,
  minutes: 480,
  goals: 11,
  assists: 4,
  penalty_goals: 3,
  yellow_cards: 1,
  red_cards: 0,
  avg_rating: 8.27,
  rated_matches: 9,
  mvps: 5,
  goals_conceded: null,
  clean_sheets: null,
  is_captain: true,
}

// Cliente falso: rpc, from().select().order() y storage.from().getPublicUrl(), con espías para ver qué se pide.
function setup({ rpcResult = { data: [row], error: null }, tableRows = [] } = {}) {
  const rpc = vi.fn().mockResolvedValue(rpcResult)
  const order = vi.fn().mockResolvedValue({ data: tableRows, error: null })
  const select = vi.fn().mockReturnValue({ order })
  const from = vi.fn().mockReturnValue({ select })
  const storage = { from: () => ({ getPublicUrl: (path) => ({ data: { publicUrl: `https://cdn.test/${path}` } }) }) }
  return { rpc, from, select, order, repository: createSupabaseSquadRepository({ rpc, from, storage }) }
}

describe('repositorio de la plantilla de Supabase', () => {
  it('pide get_squad_stats con la temporada y la competición y traduce cada fila', async () => {
    const { repository, rpc } = setup()

    expect(await repository.getSquadStats({ seasonId: 2, competitionId: null })).toEqual([
      {
        id: 7,
        name: 'Chino',
        fullName: 'Luis Pérez',
        shirtNumber: 10,
        position: 'winger',
        status: 'available',
        photoUrl: 'https://cdn.test/players/7.webp',
        matchesCalled: 13,
        matchesPlayed: 12,
        minutes: 480,
        goals: 11,
        assists: 4,
        penaltyGoals: 3,
        yellowCards: 1,
        redCards: 0,
        avgRating: 8.27,
        ratedMatches: 9,
        mvps: 5,
        goalsConceded: 0,
        cleanSheets: 0,
        isCaptain: true,
      },
    ])
    expect(rpc).toHaveBeenCalledWith('get_squad_stats', { p_season_id: 2, p_competition_id: null })
  })

  it('sin foto, sin apodo o sin nota, lo deja claro', async () => {
    const { repository } = setup({
      rpcResult: { data: [{ ...row, photo_path: null, nickname: null, avg_rating: null }], error: null },
    })

    const [player] = await repository.getSquadStats({ seasonId: 2, competitionId: 1 })

    expect(player).toMatchObject({ name: 'Luis', photoUrl: null, avgRating: null })
  })

  it('si Supabase falla, lanza un error con un mensaje legible', async () => {
    const { repository } = setup({ rpcResult: { data: null, error: { message: 'permission denied' } } })

    await expect(repository.getSquadStats({ seasonId: 2, competitionId: null })).rejects.toThrow(
      'No se pudo cargar la plantilla',
    )
  })

  it('da las temporadas de la más reciente a la más antigua', async () => {
    const { repository, from, select, order } = setup({
      tableRows: [{ id: 2, name: '2026/27', is_current: true }],
    })

    expect(await repository.getSeasons()).toEqual([{ id: 2, name: '2026/27', isCurrent: true }])
    expect(from).toHaveBeenCalledWith('seasons')
    expect(select).toHaveBeenCalledWith('id, name, is_current')
    expect(order).toHaveBeenCalledWith('start_date', { ascending: false })
  })

  it('da las competiciones', async () => {
    const { repository, from, select } = setup({ tableRows: [{ id: 1, name: 'Liga' }] })

    expect(await repository.getCompetitions()).toEqual([{ id: 1, name: 'Liga' }])
    expect(from).toHaveBeenCalledWith('competitions')
    expect(select).toHaveBeenCalledWith('id, name')
  })
})

describe('getRankings', () => {
  const rankedRow = {
    player_id: 7,
    first_name: 'Luis',
    last_name: 'Pérez',
    nickname: null,
    position: 'winger',
    photo_path: null,
    is_archived: true,
    matches_played: 40,
    goals: 31,
    assists: 12,
    yellow_cards: 3,
    red_cards: 1,
    avg_rating: '7.85',
    rated_matches: 30,
    mvps: 8,
    team_rated_matches: 45,
  }

  it('pide get_rankings con el alcance y devuelve los jugadores traducidos y los partidos valorados del equipo', async () => {
    const { repository, rpc } = setup({ rpcResult: { data: [rankedRow], error: null } })

    expect(await repository.getRankings({ seasonId: null, competitionId: 2 })).toEqual({
      players: [
        {
          id: 7,
          name: 'Luis',
          fullName: 'Luis Pérez',
          position: 'winger',
          photoUrl: null,
          isArchived: true,
          matchesPlayed: 40,
          goals: 31,
          assists: 12,
          yellowCards: 3,
          redCards: 1,
          avgRating: 7.85,
          ratedMatches: 30,
          mvps: 8,
        },
      ],
      teamRatedMatches: 45,
    })
    expect(rpc).toHaveBeenCalledWith('get_rankings', { p_season_id: null, p_competition_id: 2 })
  })

  it('sin jugadores, 0 partidos valorados', async () => {
    const { repository } = setup({ rpcResult: { data: [], error: null } })

    expect(await repository.getRankings({ seasonId: 1, competitionId: null })).toEqual({
      players: [],
      teamRatedMatches: 0,
    })
  })

  it('si Supabase falla, lanza un error legible', async () => {
    const { repository } = setup({ rpcResult: { data: null, error: { message: 'boom' } } })

    await expect(repository.getRankings({ seasonId: null, competitionId: null })).rejects.toThrow(
      'No se pudieron cargar los rankings: boom',
    )
  })
})
