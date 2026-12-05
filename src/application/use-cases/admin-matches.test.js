import { describe, expect, it, vi } from 'vitest'
import { createMatchAdminUseCases } from './admin-matches'

const COMPETITIONS = [
  { id: 1, name: 'Liga', type: 'league' },
  { id: 2, name: 'Copa local', type: 'cup' },
]
const match = (id, competitionId, round, date, extra = {}) => ({
  id,
  competitionId,
  round,
  date: new Date(date),
  opponent: `Rival ${id}`,
  goalsFor: null,
  goalsAgainst: null,
  isFinished: false,
  ...extra,
})
const DATA = {
  seasonId: 2,
  competitionId: 1,
  round: '7',
  date: new Date('2026-11-29T17:30:00Z'),
  opponent: '  CD Ejemplo ',
  venue: '  Pabellón Las Peñuelas ',
  isHome: false,
  goalsFor: '',
  goalsAgainst: '',
}

function setup() {
  const matchAdminRepository = {
    getMatches: vi
      .fn()
      .mockResolvedValue([
        match(1, 1, 5, '2026-11-08T17:30:00Z'),
        match(2, 2, 1, '2026-11-15T17:30:00Z'),
        match(3, 1, 6, '2026-11-22T17:30:00Z'),
      ]),
    createMatch: vi.fn().mockResolvedValue(9),
    updateMatch: vi.fn().mockResolvedValue(),
    deleteMatch: vi.fn().mockResolvedValue(),
    getSquad: vi.fn().mockResolvedValue([
      { playerId: 3, minutes: 30, yellow: true, red: false },
      { playerId: 4, minutes: 0, yellow: false, red: false },
    ]),
    getMatchEvents: vi.fn().mockResolvedValue({
      goals: [{ id: 1, scorerId: 3, assistId: null, type: 'regular' }],
      missedPenalties: [],
    }),
    addGoal: vi.fn().mockResolvedValue(),
    deleteGoal: vi.fn().mockResolvedValue(),
    addMissedPenalty: vi.fn().mockResolvedValue(),
    deleteMissedPenalty: vi.fn().mockResolvedValue(),
    setFinished: vi.fn().mockResolvedValue(),
    getMvpTies: vi.fn().mockResolvedValue([]),
    setMvp: vi.fn().mockResolvedValue(),
    saveSquad: vi.fn().mockResolvedValue(),
    removeFromSquad: vi.fn().mockResolvedValue(),
  }
  const seasonAdminRepository = {
    getCompetitions: vi.fn().mockResolvedValue(COMPETITIONS),
    getRoster: vi.fn().mockResolvedValue([
      { playerId: 4, shirtNumber: 9 },
      { playerId: 3, shirtNumber: 7 },
      { playerId: 5, shirtNumber: 10 },
    ]),
  }
  const playerAdminRepository = {
    getPlayers: vi.fn().mockResolvedValue([
      { id: 3, nickname: 'Checo', firstName: 'Sergio', position: 'winger', photoUrl: null },
      { id: 4, nickname: 'Navi', firstName: 'Iván', position: 'pivot', photoUrl: null },
      { id: 5, nickname: null, firstName: 'Javier', position: 'winger', photoUrl: null },
    ]),
  }
  return {
    matchAdminRepository,
    seasonAdminRepository,
    useCases: createMatchAdminUseCases({ matchAdminRepository, seasonAdminRepository, playerAdminRepository }),
  }
}

describe('casos de uso de los partidos', () => {
  it('lista los partidos de la temporada, del más reciente al más antiguo, con su etiqueta y competición', async () => {
    const { matchAdminRepository, useCases } = setup()

    const { matches, competitions } = await useCases.listMatches(2)

    expect(matchAdminRepository.getMatches).toHaveBeenCalledWith(2)
    expect(matches.map((m) => [m.id, m.label, m.competition.name])).toEqual([
      [3, 'J6', 'Liga'],
      [2, 'Copa J1', 'Copa local'],
      [1, 'J5', 'Liga'],
    ])
    expect(competitions).toEqual(COMPETITIONS)
  })

  it('crea un partido con el rival sin espacios de más y la jornada como número; sin resultado, sin goles', async () => {
    const { matchAdminRepository, useCases } = setup()

    expect(await useCases.saveMatch(DATA)).toBe(9)
    expect(matchAdminRepository.createMatch).toHaveBeenCalledWith(2, {
      competitionId: 1,
      round: 7,
      date: DATA.date,
      opponent: 'CD Ejemplo',
      venue: 'Pabellón Las Peñuelas',
      isHome: false,
      goalsFor: null,
      goalsAgainst: null,
    })
  })

  it('sin pabellón lo guarda vacío (null)', async () => {
    const { matchAdminRepository, useCases } = setup()

    await useCases.saveMatch({ ...DATA, venue: '   ' })
    expect(matchAdminRepository.createMatch).toHaveBeenCalledWith(2, expect.objectContaining({ venue: null }))
  })

  it('con id, edita el partido (también el resultado)', async () => {
    const { matchAdminRepository, useCases } = setup()

    expect(
      await useCases.saveMatch({
        ...DATA,
        id: 3,
        date: new Date('2026-11-22T17:30:00Z'),
        goalsFor: '4',
        goalsAgainst: '2',
      }),
    ).toBe(3)
    expect(matchAdminRepository.updateMatch).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ goalsFor: 4, goalsAgainst: 2 }),
    )
  })

  it.each([
    [{ opponent: ' ' }, 'Pon el nombre del rival.'],
    [{ round: '0' }, 'La jornada tiene que ser un número mayor que 0.'],
    [{ round: '2.5' }, 'La jornada tiene que ser un número mayor que 0.'],
    [{ date: new Date('') }, 'Pon la fecha y la hora del partido.'],
    [{ goalsFor: '-1', goalsAgainst: '0' }, 'Los goles tienen que ser un número, 0 o más.'],
    [{ goalsFor: '3', goalsAgainst: '' }, 'Pon los dos goles del resultado, o ninguno.'],
  ])('con %o no guarda y lo explica', async (change, phrase) => {
    const { matchAdminRepository, useCases } = setup()

    await expect(useCases.saveMatch({ ...DATA, ...change })).rejects.toThrow(phrase)
    expect(matchAdminRepository.createMatch).not.toHaveBeenCalled()
  })

  it('un partido que aún no se ha jugado no puede tener resultado, al crearlo ni al editarlo', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-26T12:00:00Z'), toFake: ['Date'] })
    const { matchAdminRepository, useCases } = setup()
    const future = { ...DATA, date: new Date('2026-11-29T17:30:00Z'), goalsFor: '2', goalsAgainst: '1' }
    const phrase = 'Un partido que aún no se ha jugado no puede tener resultado.'

    await expect(useCases.saveMatch(future)).rejects.toThrow(phrase)
    await expect(useCases.saveMatch({ ...future, id: 3 })).rejects.toThrow(phrase)
    expect(matchAdminRepository.createMatch).not.toHaveBeenCalled()
    expect(matchAdminRepository.updateMatch).not.toHaveBeenCalled()
    // Sin resultado, una fecha futura vale.
    await expect(useCases.saveMatch({ ...future, goalsFor: '', goalsAgainst: '' })).resolves.toBe(9)
    vi.useRealTimers()
  })

  it('borra un partido', async () => {
    const { matchAdminRepository, useCases } = setup()

    await useCases.deleteMatch(3)

    expect(matchAdminRepository.deleteMatch).toHaveBeenCalledWith(3)
  })
})

describe('convocatoria', () => {
  it('da la plantilla por dorsal con la convocatoria del partido, y quién no se puede quitar', async () => {
    const { matchAdminRepository, seasonAdminRepository, useCases } = setup()

    expect(await useCases.getMatchSquad({ matchId: 6, seasonId: 2 })).toEqual([
      {
        playerId: 3,
        name: 'Checo',
        shirtNumber: 7,
        called: true,
        minutes: 30,
        yellow: true,
        red: false,
        canLeave: false,
      },
      {
        playerId: 4,
        name: 'Navi',
        shirtNumber: 9,
        called: true,
        minutes: 0,
        yellow: false,
        red: false,
        canLeave: true,
      },
      {
        playerId: 5,
        name: 'Javier',
        shirtNumber: 10,
        called: false,
        minutes: 0,
        yellow: false,
        red: false,
        canLeave: true,
      },
    ])
    expect(matchAdminRepository.getSquad).toHaveBeenCalledWith(6)
    expect(matchAdminRepository.getMatchEvents).toHaveBeenCalledWith(6)
    expect(seasonAdminRepository.getRoster).toHaveBeenCalledWith(2)
  })

  const squad = [
    { playerId: 3, called: true, minutes: '35', yellow: true, red: false },
    { playerId: 4, called: false, minutes: '0', yellow: false, red: false },
    { playerId: 5, called: true, minutes: '', yellow: false, red: true },
  ]

  it('guarda primero a los convocados (minutos como número; vacío = 0) y después quita a los demás', async () => {
    const { matchAdminRepository, useCases } = setup()

    await useCases.saveMatchSquad({ matchId: 6, squad })

    expect(matchAdminRepository.saveSquad).toHaveBeenCalledWith(6, [
      { playerId: 3, minutes: 35, yellow: true, red: false },
      { playerId: 5, minutes: 0, yellow: false, red: true },
    ])
    expect(matchAdminRepository.removeFromSquad).toHaveBeenCalledWith(6, [4])
    expect(matchAdminRepository.saveSquad.mock.invocationCallOrder[0]).toBeLessThan(
      matchAdminRepository.removeFromSquad.mock.invocationCallOrder[0],
    )
  })

  it('si falla al guardar a los convocados, no quita a nadie', async () => {
    const { matchAdminRepository, useCases } = setup()
    matchAdminRepository.saveSquad.mockRejectedValue(new Error('Navi ya tiene votos en este partido.'))

    await expect(useCases.saveMatchSquad({ matchId: 6, squad })).rejects.toThrow('Navi ya tiene votos')
    expect(matchAdminRepository.removeFromSquad).not.toHaveBeenCalled()
  })

  it('sin nadie a quien quitar, no lo pide', async () => {
    const { matchAdminRepository, useCases } = setup()

    await useCases.saveMatchSquad({ matchId: 6, squad: [squad[0]] })

    expect(matchAdminRepository.removeFromSquad).not.toHaveBeenCalled()
  })

  it.each(['41', '-1', '12.5', 'diez'])('unos minutos «%s» no valen, y no se guarda nada', async (minutes) => {
    const { matchAdminRepository, useCases } = setup()

    await expect(useCases.saveMatchSquad({ matchId: 6, squad: [{ ...squad[0], minutes }] })).rejects.toThrow(
      'Los minutos van de 0 a 40 (dos partes de 20).',
    )
    expect(matchAdminRepository.saveSquad).not.toHaveBeenCalled()
  })
})

describe('goles y penaltis fallados', () => {
  it('da quién puede marcar (convocados con minutos), los goles con su detalle y los penaltis fallados', async () => {
    const { matchAdminRepository, useCases } = setup()
    matchAdminRepository.getMatchEvents.mockResolvedValue({
      goals: [
        { id: 1, scorerId: 3, assistId: null, type: 'penalty' },
        { id: 2, scorerId: 3, assistId: 4, type: 'regular' },
      ],
      missedPenalties: [{ id: 9, playerId: 3, type: 'double_penalty' }],
    })
    matchAdminRepository.getSquad.mockResolvedValue([
      { playerId: 3, minutes: 30, yellow: false, red: false },
      { playerId: 4, minutes: 10, yellow: false, red: false },
    ])

    expect(await useCases.getMatchGoals({ matchId: 6, seasonId: 2 })).toEqual({
      players: [
        { playerId: 3, name: 'Checo' },
        { playerId: 4, name: 'Navi' },
      ],
      goals: [
        { id: 1, scorerId: 3, scorer: 'Checo', detail: 'Penalti' },
        { id: 2, scorerId: 3, scorer: 'Checo', detail: 'Asistencia de Navi' },
      ],
      missedPenalties: [{ id: 9, player: 'Checo', detail: 'Doble penalti' }],
    })
  })

  it('apunta un gol con su asistente', async () => {
    const { matchAdminRepository, useCases } = setup()

    await useCases.addGoal({ matchId: 6, scorerId: 3, assistId: 4, type: 'regular' })

    expect(matchAdminRepository.addGoal).toHaveBeenCalledWith(6, { scorerId: 3, assistId: 4, type: 'regular' })
  })

  it('un penalti nunca lleva asistente, aunque llegue uno', async () => {
    const { matchAdminRepository, useCases } = setup()

    await useCases.addGoal({ matchId: 6, scorerId: 3, assistId: 4, type: 'penalty' })

    expect(matchAdminRepository.addGoal).toHaveBeenCalledWith(6, { scorerId: 3, assistId: null, type: 'penalty' })
  })

  it('sin goleador no apunta nada', async () => {
    const { matchAdminRepository, useCases } = setup()

    await expect(useCases.addGoal({ matchId: 6, scorerId: null, assistId: null, type: 'regular' })).rejects.toThrow(
      'Elige quién marcó.',
    )
    expect(matchAdminRepository.addGoal).not.toHaveBeenCalled()
  })

  it('apunta y borra penaltis fallados, y borra goles', async () => {
    const { matchAdminRepository, useCases } = setup()

    await useCases.addMissedPenalty({ matchId: 6, playerId: 3, type: 'penalty' })
    await useCases.deleteMissedPenalty(9)
    await useCases.deleteGoal(1)

    expect(matchAdminRepository.addMissedPenalty).toHaveBeenCalledWith(6, { playerId: 3, type: 'penalty' })
    expect(matchAdminRepository.deleteMissedPenalty).toHaveBeenCalledWith(9)
    expect(matchAdminRepository.deleteGoal).toHaveBeenCalledWith(1)
  })

  it('un penalti fallado necesita quién lo falló', async () => {
    const { matchAdminRepository, useCases } = setup()

    await expect(useCases.addMissedPenalty({ matchId: 6, playerId: null, type: 'penalty' })).rejects.toThrow(
      'Elige quién falló el penalti.',
    )
    expect(matchAdminRepository.addMissedPenalty).not.toHaveBeenCalled()
  })
})

describe('terminar y reabrir', () => {
  it('termina y reabre un partido', async () => {
    const { matchAdminRepository, useCases } = setup()

    await useCases.finishMatch(6)
    await useCases.reopenMatch(6)

    expect(matchAdminRepository.setFinished.mock.calls).toEqual([
      [6, true],
      [6, false],
    ])
  })
})

describe('desempate de MVP', () => {
  it('marca los partidos con un empate en cabeza que el admin aún no ha resuelto', async () => {
    const { matchAdminRepository, useCases } = setup()
    matchAdminRepository.getMatches.mockResolvedValue([
      match(1, 1, 5, '2026-11-08T17:30:00Z', { isFinished: true, mvpPlayerId: null }),
      match(2, 1, 4, '2026-11-01T17:30:00Z', { isFinished: true, mvpPlayerId: 9 }),
      match(3, 1, 3, '2026-10-25T17:30:00Z', { isFinished: true, mvpPlayerId: null }),
    ])
    matchAdminRepository.getMvpTies.mockResolvedValue([
      { matchId: 1, playerId: 3, rating: 8.3 },
      { matchId: 1, playerId: 4, rating: 8.3 },
      { matchId: 2, playerId: 9, rating: 7.5 },
      { matchId: 2, playerId: 3, rating: 7.5 },
    ])

    const { matches } = await useCases.listMatches(2)

    expect(matches.map((m) => [m.id, m.mvpTiePending])).toEqual([
      [1, true],
      [2, false], // ya elegido
      [3, false], // sin empate
    ])
    expect(matchAdminRepository.getMvpTies).toHaveBeenCalledWith(2)
  })

  it('da los empatados de un partido con su nombre y su media', async () => {
    const { matchAdminRepository, useCases } = setup()
    matchAdminRepository.getMvpTies.mockResolvedValue([
      { matchId: 1, playerId: 3, rating: 8.33 },
      { matchId: 1, playerId: 4, rating: 8.33 },
      { matchId: 2, playerId: 5, rating: 9 },
    ])

    expect(await useCases.getMvpTie({ matchId: 1, seasonId: 2 })).toEqual([
      { playerId: 3, name: 'Checo', rating: 8.33 },
      { playerId: 4, name: 'Navi', rating: 8.33 },
    ])
  })

  it('sin empate en ese partido, no hay nadie que elegir', async () => {
    const { useCases } = setup()

    expect(await useCases.getMvpTie({ matchId: 1, seasonId: 2 })).toEqual([])
  })

  it('guarda el MVP elegido; sin elegir, lo explica', async () => {
    const { matchAdminRepository, useCases } = setup()

    await useCases.saveMvp({ matchId: 1, playerId: 4 })
    await expect(useCases.saveMvp({ matchId: 1, playerId: null })).rejects.toThrow('Elige quién es el MVP.')

    expect(matchAdminRepository.setMvp).toHaveBeenCalledExactlyOnceWith(1, 4)
  })
})
