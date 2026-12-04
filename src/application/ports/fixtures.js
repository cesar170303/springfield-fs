// Port del calendario: los partidos de una temporada para la pantalla «Partidos».
// Solo documentación (JSDoc): JavaScript no tiene interfaces.

/**
 * @typedef {{
 *   id: number, label: string, round: number, competitionName: string, date: Date, opponent: string,
 *   venue: string | null, isHome: boolean, goalsFor: number | null, goalsAgainst: number | null, isFinished: boolean
 * }} Fixture `label`: J5, Copa J2, Amistoso J1
 *
 * @typedef {object} FixturesRepository
 * @property {(filters: { seasonId: number, competitionId: number | null }) => Promise<Fixture[]>} getFixtures
 *   `competitionId` null = todas las competiciones
 */

export {}
