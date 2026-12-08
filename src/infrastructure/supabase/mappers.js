// Traducen lo que devuelve Supabase (snake_case, objetos grandes) a los objetos que usa la aplicación.
import { matchLabel } from '../../domain/match'
import { playerName } from '../../domain/squad'

export function toSessionUser(session) {
  return session ? { id: session.user.id, email: session.user.email } : null
}

export function toProfile(row) {
  return row ? { id: row.id, email: row.email, fullName: row.full_name, role: row.role } : null
}

export function toSeason(row) {
  return { id: row.id, name: row.name, isCurrent: row.is_current }
}

/** Temporada con sus fechas, para el panel de admin. */
export function toAdminSeason(row) {
  return { ...toSeason(row), startDate: row.start_date, endDate: row.end_date }
}

/** Fila de `players` → AdminPlayer. El correo llega aparte (get_player_emails); `photoUrl` traduce la ruta del bucket. */
export function toAdminPlayer(row, email, photoUrl) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    nickname: row.nickname,
    email,
    position: row.position,
    status: row.status,
    photoPath: row.photo_path,
    photoUrl: row.photo_path ? photoUrl(row.photo_path) : null,
    hasAccount: row.user_id !== null,
    archived: row.archived_at !== null,
  }
}

/** Fila de `matches` → AdminMatch, con la fecha como Date y cuántos convocados tiene. */
export function toAdminMatch(row) {
  return {
    id: row.id,
    competitionId: row.competition_id,
    round: row.round,
    date: new Date(row.match_date),
    opponent: row.opponent,
    venue: row.venue,
    isHome: row.is_home,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    isFinished: row.is_finished,
    calledCount: row.match_squad?.[0]?.count ?? 0,
    mvpPlayerId: row.mvp_override_player_id,
    votingClosesAt: row.voting_closes_at ? new Date(row.voting_closes_at) : null,
  }
}

const numberOrNull =(value) => (value === null ? null : Number(value))

/** Fila de get_rankings → RankedPlayer. */
export function toRankedPlayer(row, photoUrl) {
  return {
    id: row.player_id,
    name: playerName({ nickname: row.nickname, firstName: row.first_name }),
    fullName: `${row.first_name} ${row.last_name}`,
    position: row.position,
    photoUrl: row.photo_path ? photoUrl(row.photo_path) : null,
    isArchived: row.is_archived,
    matchesPlayed: Number(row.matches_played),
    goals: Number(row.goals),
    assists: Number(row.assists),
    yellowCards: Number(row.yellow_cards),
    redCards: Number(row.red_cards),
    avgRating: numberOrNull(row.avg_rating),
    ratedMatches: Number(row.rated_matches),
    mvps: Number(row.mvps),
  }
}

/** Fila de get_squad_stats → SquadPlayer. `photoUrl` traduce la ruta del bucket a una URL pública. */
export function toSquadPlayer(row, photoUrl) {
  return {
    id: row.player_id,
    name: playerName({ nickname: row.nickname, firstName: row.first_name }),
    fullName: `${row.first_name} ${row.last_name}`,
    shirtNumber: row.shirt_number,
    position: row.position,
    status: row.status,
    photoUrl: row.photo_path ? photoUrl(row.photo_path) : null,
    matchesCalled: Number(row.matches_called),
    matchesPlayed: Number(row.matches_played),
    minutes: Number(row.minutes),
    goals: Number(row.goals),
    assists: Number(row.assists),
    penaltyGoals: Number(row.penalty_goals),
    yellowCards: Number(row.yellow_cards),
    redCards: Number(row.red_cards),
    avgRating: numberOrNull(row.avg_rating),
    ratedMatches: Number(row.rated_matches),
    mvps: Number(row.mvps),
    // La RPC solo los da para el portero (null en el resto): en la app, 0.
    goalsConceded: Number(row.goals_conceded),
    cleanSheets: Number(row.clean_sheets),
    isCaptain: row.is_captain,
  }
}

/** Fila de get_player_rating_timeline → RatingPoint. */
export function toRatingPoint(row) {
  return {
    matchId: row.match_id,
    label: row.label,
    opponent: row.opponent,
    rating: Number(row.rating),
    cumulativeAvg: Number(row.cumulative_avg),
    teamAvg: Number(row.team_avg),
  }
}

/** Fila de get_player_match_log → MatchLogEntry, con las fechas como Date. */
export function toMatchLogEntry(row) {
  return {
    matchId: row.match_id,
    date: new Date(row.match_date),
    label: row.label,
    opponent: row.opponent,
    minutes: Number(row.minutes),
    goals: Number(row.goals),
    assists: Number(row.assists),
    goalsConceded: numberOrNull(row.goals_conceded),
    rating: numberOrNull(row.rating),
    isMvp: row.is_mvp,
    votingClosesAt: new Date(row.voting_closes_at),
  }
}

/** Fila de get_my_open_votes → OpenVote. `photoUrl` traduce la ruta del bucket a una URL pública. */
export function toOpenVote(row, photoUrl) {
  return {
    matchId: row.match_id,
    matchDate: new Date(row.match_date),
    label: row.label,
    opponent: row.opponent,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    votingClosesAt: new Date(row.voting_closes_at),
    player: {
      id: row.player_id,
      name: playerName({ nickname: row.nickname, firstName: row.first_name }),
      position: row.player_position,
      photoUrl: row.photo_path ? photoUrl(row.photo_path) : null,
      shirtNumber: row.shirt_number,
    },
    minutes: Number(row.minutes),
    goals: Number(row.goals),
    assists: Number(row.assists),
    goalsConceded: numberOrNull(row.goals_conceded),
    myScore: numberOrNull(row.my_score),
  }
}

/** Fila de `matches` con su competición → Fixture del calendario. */
export function toFixture(row) {
  return {
    id: row.id,
    label: matchLabel(row.competitions.type, row.round),
    round: row.round,
    competitionName: row.competitions.name,
    date: new Date(row.match_date),
    opponent: row.opponent,
    venue: row.venue,
    isHome: row.is_home,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    isFinished: row.is_finished,
  }
}
