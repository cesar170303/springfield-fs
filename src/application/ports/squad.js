// Port de la plantilla: lo que la aplicación necesita para la pantalla de estadísticas.
// Solo documentación (JSDoc): JavaScript no tiene interfaces.

/**
 * @typedef {{ id: number, name: string, isCurrent: boolean }} Season
 * @typedef {{ id: number, name: string }} Competition
 * @typedef {'goalkeeper' | 'defender' | 'winger' | 'pivot' | 'universal'} Position
 * @typedef {'available' | 'injured' | 'suspended'} PlayerStatus
 * @typedef {{
 *   id: number, name: string, fullName: string, shirtNumber: number, position: Position, status: PlayerStatus,
 *   photoUrl: string | null, matchesCalled: number, matchesPlayed: number, minutes: number,
 *   goals: number, assists: number, penaltyGoals: number, yellowCards: number, redCards: number,
 *   avgRating: number | null, ratedMatches: number, mvps: number, goalsConceded: number, cleanSheets: number,
 *   isCaptain: boolean
 * }} SquadPlayer totales de la temporada; `avgRating` es null si no hay votaciones cerradas.
 *   `goalsConceded` y `cleanSheets` solo cuentan para el portero (0 en el resto)
 *
 * @typedef {object} SquadRepository
 * @property {() => Promise<Season[]>} getSeasons de la más reciente a la más antigua
 * @property {() => Promise<Competition[]>} getCompetitions
 * @property {(filters: { seasonId: number, competitionId: number | null }) => Promise<SquadPlayer[]>} getSquadStats
 *   `competitionId` null = todas las competiciones
 * @property {(filters: { seasonId: number | null, competitionId: number | null }) => Promise<Rankings>} getRankings
 *   `seasonId` null = histórico (todas las temporadas)
 *
 * @typedef {{
 *   id: number, name: string, fullName: string, position: Position, photoUrl: string | null, isArchived: boolean,
 *   matchesPlayed: number, goals: number, assists: number, yellowCards: number, redCards: number,
 *   avgRating: number | null, ratedMatches: number, mvps: number
 * }} RankedPlayer totales del alcance elegido (sin dorsal: cambia entre temporadas)
 * @typedef {{ players: RankedPlayer[], teamRatedMatches: number }} Rankings `teamRatedMatches`: partidos con votación
 *   cerrada del equipo en ese alcance (para el mínimo de «Mejor valorado»)
 */

export {}
