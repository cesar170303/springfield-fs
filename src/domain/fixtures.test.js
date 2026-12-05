import { describe, expect, it } from 'vitest'
import { matchResult, splitFixtures, teamInitials } from './fixtures'

const match = (id, day, changes = {}) => ({
  id,
  date: new Date(`2026-11-${day}T18:00:00Z`),
  isFinished: false,
  goalsFor: null,
  goalsAgainst: null,
  ...changes,
})

describe('matchResult', () => {
  it('victoria, empate o derrota de un partido terminado', () => {
    expect(matchResult({ isFinished: true, goalsFor: 3, goalsAgainst: 2 })).toBe('win')
    expect(matchResult({ isFinished: true, goalsFor: 1, goalsAgainst: 1 })).toBe('draw')
    expect(matchResult({ isFinished: true, goalsFor: 0, goalsAgainst: 4 })).toBe('loss')
  })

  it('sin terminar no hay resultado, aunque ya tenga goles apuntados', () => {
    expect(matchResult({ isFinished: false, goalsFor: 2, goalsAgainst: 0 })).toBeNull()
  })
})

describe('splitFixtures', () => {
  it('ordena por fecha y separa jugados (terminados) de próximos', () => {
    const late = match(3, 29)
    const played = match(1, 15, { isFinished: true, goalsFor: 2, goalsAgainst: 1 })
    const pending = match(2, 22) // ya pasó, pero aún sin terminar: sigue en «próximos»

    expect(splitFixtures([late, played, pending])).toEqual({
      all: [played, pending, late],
      played: [played],
      upcoming: [pending, late],
    })
  })
})

describe('teamInitials', () => {
  it.each([
    ['FS Santorcaz', 'FS'],
    ["C.D. Educa & Play 'B'", 'CE'],
    ['Inter', 'I'],
    ['  unión tres cantos ', 'UT'],
  ])('%s → %s', (name, initials) => {
    expect(teamInitials(name)).toBe(initials)
  })
})
