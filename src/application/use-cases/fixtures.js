import { splitFixtures } from '../../domain/fixtures'

/**
 * Casos de uso del calendario y resultados.
 * @param {{ fixturesRepository: import('../ports/fixtures').FixturesRepository }} deps
 */
export function createFixturesUseCases({ fixturesRepository }) {
  return {
    /** Partidos de la temporada por fecha: todos, jugados y próximos. */
    getFixtures: async (filters) => splitFixtures(await fixturesRepository.getFixtures(filters)),
  }
}
