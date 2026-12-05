import { readableError } from './errors'
import { toFixture } from './mappers'

const COLUMNS =
  'id, round, match_date, opponent, venue, is_home, goals_for, goals_against, is_finished, competitions(name, type)'

/** @returns {import('../../application/ports/fixtures').FixturesRepository} */
export function createSupabaseFixturesRepository(client) {
  return {
    async getFixtures({ seasonId, competitionId }) {
      let query = client.from('matches').select(COLUMNS).eq('season_id', seasonId)
      if (competitionId !== null) query = query.eq('competition_id', competitionId)
      const { data, error } = await query
      if (error) throw readableError(error, 'No se pudieron cargar los partidos. Inténtalo de nuevo.')
      return data.map(toFixture)
    },
  }
}
