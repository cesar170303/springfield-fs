import { describe, expect, it } from 'vitest'
import { minRatedMatches, rankPlayers, RANKINGS } from './rankings'

const player = (name, stats = {}) => ({
  name,
  matchesPlayed: 0,
  goals: 0,
  assists: 0,
  yellowCards: 0,
  redCards: 0,
  avgRating: null,
  ratedMatches: 0,
  mvps: 0,
  ...stats,
})
const ranking = (key) => RANKINGS.find((r) => r.key === key)

describe('RANKINGS', () => {
  it('son las 7 clasificaciones decididas, en orden', () => {
    expect(RANKINGS.map((r) => r.label)).toEqual([
      'Goleadores',
      'Asistencias',
      'Goles + asistencias',
      'Mejor valorado',
      'MVPs',
      'Partidos jugados',
      'Tarjetas',
    ])
  })
})

describe('minRatedMatches', () => {
  it('pide un tercio de los partidos valorados del equipo, redondeando hacia arriba', () => {
    expect(minRatedMatches(9)).toBe(3)
    expect(minRatedMatches(10)).toBe(4)
  })

  it('pide al menos 1 partido', () => {
    expect(minRatedMatches(0)).toBe(1)
    expect(minRatedMatches(2)).toBe(1)
  })
})

describe('rankPlayers', () => {
  it('ordena de mayor a menor y deja fuera a quien tiene 0', () => {
    const players = [player('Ana', { goals: 2 }), player('Bea', { goals: 0 }), player('Cris', { goals: 5 })]
    expect(rankPlayers(players, ranking('goals'), 0).map((p) => [p.name, p.rank])).toEqual([
      ['Cris', 1],
      ['Ana', 2],
    ])
  })

  it('los empatados comparten puesto y el siguiente se salta los ocupados (1, 1, 3), ordenados por nombre', () => {
    const players = [player('Zoe', { mvps: 3 }), player('Ana', { mvps: 3 }), player('Bea', { mvps: 1 })]
    expect(rankPlayers(players, ranking('mvps'), 0).map((p) => [p.name, p.rank])).toEqual([
      ['Ana', 1],
      ['Zoe', 1],
      ['Bea', 3],
    ])
  })

  it('mejor valorado: sin nota no sale, y hace falta un tercio de los partidos valorados del equipo', () => {
    const players = [
      player('Ana', { avgRating: 9.5, ratedMatches: 2 }), // no llega: con 9 partidos del equipo hacen falta 3
      player('Bea', { avgRating: 7.25, ratedMatches: 3 }),
      player('Cris', { avgRating: 8, ratedMatches: 8 }),
      player('Dani', { avgRating: null, ratedMatches: 0 }),
    ]
    expect(rankPlayers(players, ranking('avgRating'), 9).map((p) => p.name)).toEqual(['Cris', 'Bea'])
  })

  it('goles + asistencias suma las dos cifras', () => {
    const players = [player('Ana', { goals: 1, assists: 3 }), player('Bea', { goals: 3 })]
    expect(rankPlayers(players, ranking('goalsPlusAssists'), 0).map((p) => [p.name, p.rank])).toEqual([
      ['Ana', 1],
      ['Bea', 2],
    ])
  })

  it('tarjetas: una roja pesa más que cualquier número de amarillas', () => {
    const players = [player('Ana', { yellowCards: 6 }), player('Bea', { redCards: 1 })]
    expect(rankPlayers(players, ranking('cards'), 0).map((p) => p.name)).toEqual(['Bea', 'Ana'])
  })
})
