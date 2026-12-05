// Calendario y resultados del equipo (pantalla «Partidos», docs/SPEC.md).

/** 'win', 'draw' o 'loss' de un partido terminado; null si aún no lo está. */
export function matchResult({ isFinished, goalsFor, goalsAgainst }) {
  if (!isFinished) return null
  if (goalsFor === goalsAgainst) return 'draw'
  return goalsFor > goalsAgainst ? 'win' : 'loss'
}

/** Todos los partidos por fecha, y separados: jugados (terminados) y próximos (el resto, aunque la fecha ya pasara). */
export function splitFixtures(matches) {
  const all = [...matches].sort((a, b) => a.date - b.date)
  return { all, played: all.filter((m) => m.isFinished), upcoming: all.filter((m) => !m.isFinished) }
}

/** Hasta dos iniciales de un equipo, para su círculo cuando no hay escudo: «C.D. Educa & Play» → «CE». */
export const teamInitials = (name) =>
  name
    .split(/\s+/)
    .map((word) => word.match(/\p{L}/u)?.[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
