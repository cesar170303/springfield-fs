// Reglas de los rankings (docs/SPEC.md §8). Los totales vienen de `get_rankings`: aquí solo se filtran y ordenan.
import { VALUE } from './squad'

/** Clasificaciones, en el orden decidido por el propietario. */
export const RANKINGS = [
  { key: 'goals', label: 'Goleadores' },
  { key: 'assists', label: 'Asistencias' },
  { key: 'goalsPlusAssists', label: 'Goles + asistencias' },
  { key: 'avgRating', label: 'Mejor valorado' },
  { key: 'mvps', label: 'MVPs' },
  { key: 'matchesPlayed', label: 'Partidos jugados' },
  { key: 'cards', label: 'Tarjetas' },
].map((r) => ({ ...r, value: VALUE[r.key] }))

/** Partidos con nota que hacen falta para «Mejor valorado»: un tercio de los del equipo, y al menos 1. */
export const minRatedMatches = (teamRatedMatches) => Math.max(1, Math.ceil(teamRatedMatches / 3))

/**
 * Jugadores de un ranking, de mayor a menor, con su puesto (`rank`). Quien tiene 0 no sale; en «Mejor valorado»,
 * tampoco quien no tiene nota o no llega al mínimo. Los empatados comparten puesto (1, 1, 3) y se ordenan por nombre.
 */
export function rankPlayers(players, ranking, teamRatedMatches) {
  const min = minRatedMatches(teamRatedMatches)
  const sorted = players
    .filter((p) => ranking.value(p) > 0 && (ranking.key !== 'avgRating' || p.ratedMatches >= min))
    .sort((a, b) => ranking.value(b) - ranking.value(a) || a.name.localeCompare(b.name, 'es'))
  return sorted.map((p) => ({
    ...p,
    rank: sorted.findIndex((q) => ranking.value(q) === ranking.value(p)) + 1,
  }))
}
