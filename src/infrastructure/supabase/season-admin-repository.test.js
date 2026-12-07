import { describe, expect, it, vi } from 'vitest'
import { createSupabaseSeasonAdminRepository } from './season-admin-repository'

// Cliente falso: apunta los pasos de cada petición ([['from', 'seasons'], ['select', …], …]) y responde por orden.
function setup(...results) {
  const calls = []
  function from(table) {
    const steps = [['from', table]]
    const result = results[calls.length] ?? { data: null, error: null }
    calls.push(steps)
    const query = new Proxy(
      {},
      {
        get(_, step) {
          if (step === 'then') return (resolve) => resolve(result)
          return (...args) => {
            steps.push([step, ...args])
            return query
          }
        },
      },
    )
    return query
  }
  const rpc = vi.fn().mockResolvedValue(results[0] ?? { data: null, error: null })
  return { calls, rpc, repository: createSupabaseSeasonAdminRepository({ from, rpc }) }
}

const DATA = { name: '2027/28', startDate: '2027-09-01', endDate: '2028-06-30' }
const ROW = { name: '2027/28', start_date: '2027-09-01', end_date: '2028-06-30' }
const FAILED = { data: null, error: { code: '', message: 'TypeError: Failed to fetch' } }

describe('repositorio de temporadas del panel', () => {
  it('da las temporadas de la más reciente a la más antigua, con sus fechas', async () => {
    const { calls, repository } = setup({ data: [{ id: 2, ...ROW, is_current: true }], error: null })

    expect(await repository.getSeasons()).toEqual([{ id: 2, ...DATA, isCurrent: true }])
    expect(calls).toEqual([
      [
        ['from', 'seasons'],
        ['select', 'id, name, start_date, end_date, is_current'],
        ['order', 'start_date', { ascending: false }],
      ],
    ])
  })

  it('si no se pueden leer, lanza un error', async () => {
    await expect(setup(FAILED).repository.getSeasons()).rejects.toThrow(
      'No se pudieron cargar las temporadas. Inténtalo de nuevo.',
    )
  })

  it('crea una temporada', async () => {
    const { calls, repository } = setup()

    await repository.createSeason(DATA)

    expect(calls).toEqual([
      [
        ['from', 'seasons'],
        ['insert', ROW],
      ],
    ])
  })

  it('edita una temporada y pide la fila de vuelta, para no dar por guardado lo que RLS ha ignorado', async () => {
    const { calls, repository } = setup()

    await repository.updateSeason(2, DATA)

    expect(calls).toEqual([[['from', 'seasons'], ['update', ROW], ['eq', 'id', 2], ['select', 'id'], ['single']]])
  })

  it('marca la actual con una sola petición: si falla, la que lo era lo sigue siendo', async () => {
    const { rpc, repository } = setup()

    await repository.setCurrentSeason(2)

    expect(rpc).toHaveBeenCalledExactlyOnceWith('set_current_season', { p_season_id: 2 })
  })

  it('si no puede marcarla, lo dice (o dice por qué)', async () => {
    const gone = { data: null, error: { code: 'P0001', message: 'Esa temporada ya no existe' } }

    await expect(setup(FAILED).repository.setCurrentSeason(2)).rejects.toThrow('No se pudo cambiar la temporada actual.')
    await expect(setup(gone).repository.setCurrentSeason(2)).rejects.toThrow('Esa temporada ya no existe.')
  })

  it('da las competiciones con su tipo', async () => {
    const { calls, repository } = setup({ data: [{ id: 1, name: 'Liga', type: 'league' }], error: null })

    expect(await repository.getCompetitions()).toEqual([{ id: 1, name: 'Liga', type: 'league' }])
    expect(calls).toEqual([
      [
        ['from', 'competitions'],
        ['select', 'id, name, type'],
        ['order', 'id'],
      ],
    ])
  })

  it('crea y edita competiciones, mandando solo nombre y tipo', async () => {
    const { calls, repository } = setup()
    const data = { name: 'Amistosos', type: 'friendly' }
    // Un campo de más (p. ej. el id del formulario) no llega a la base de datos.
    const form = { ...data, id: 99 }

    await repository.createCompetition(form)
    await repository.updateCompetition(3, form)

    expect(calls).toEqual([
      [
        ['from', 'competitions'],
        ['insert', data],
      ],
      [['from', 'competitions'], ['update', data], ['eq', 'id', 3], ['select', 'id'], ['single']],
    ])
  })

  it('si fallan las competiciones, lo dice', async () => {
    const { repository } = setup(FAILED, FAILED, FAILED)

    await expect(repository.getCompetitions()).rejects.toThrow('No se pudieron cargar las competiciones.')
    await expect(repository.createCompetition({})).rejects.toThrow('No se pudo guardar la competición.')
    await expect(repository.updateCompetition(3, {})).rejects.toThrow('No se pudo guardar la competición.')
  })

  it('borra temporadas y competiciones, y pide la fila de vuelta', async () => {
    const { calls, repository } = setup()

    await repository.deleteSeason(2)
    await repository.deleteCompetition(3)

    expect(calls).toEqual([
      [['from', 'seasons'], ['delete'], ['eq', 'id', 2], ['select', 'id'], ['single']],
      [['from', 'competitions'], ['delete'], ['eq', 'id', 3], ['select', 'id'], ['single']],
    ])
  })

  it('con partidos, explica que no se puede borrar', async () => {
    const used = (key) => ({ data: null, error: { code: '23503', message: `violates foreign key constraint "${key}"` } })
    // Con convocatorias, el trigger de la plantilla salta antes que la clave foránea: es el mismo motivo.
    const called = { data: null, error: { code: 'P0001', message: 'Dani ya fue convocado esta temporada: no se puede…' } }
    const phrase = 'No se puede borrar: ya tiene partidos.'

    await expect(setup(used('matches_season_id_fkey')).repository.deleteSeason(2)).rejects.toThrow(phrase)
    await expect(setup(called).repository.deleteSeason(2)).rejects.toThrow(phrase)
    await expect(setup(used('matches_competition_id_fkey')).repository.deleteCompetition(3)).rejects.toThrow(phrase)
  })

  it('si falla el borrado por otra cosa, lo dice', async () => {
    const { repository } = setup(FAILED, FAILED)

    await expect(repository.deleteSeason(2)).rejects.toThrow('No se pudo borrar la temporada.')
    await expect(repository.deleteCompetition(3)).rejects.toThrow('No se pudo borrar la competición.')
  })

  it('un nombre repetido se explica, al crear y al editar', async () => {
    const repeated = { data: null, error: { code: '23505', message: 'unique constraint "seasons_name_key"' } }

    await expect(setup(repeated).repository.createSeason(DATA)).rejects.toThrow('Ya hay una temporada con ese nombre.')
    await expect(setup(repeated).repository.updateSeason(2, DATA)).rejects.toThrow(
      'Ya hay una temporada con ese nombre.',
    )
  })
})

describe('plantilla de la temporada', () => {
  it('da la plantilla de una temporada (jugador, dorsal y capitán)', async () => {
    const { calls, repository } = setup({ data: [{ player_id: 3, shirt_number: 7, is_captain: true }], error: null })

    expect(await repository.getRoster(2)).toEqual([{ playerId: 3, shirtNumber: 7, isCaptain: true }])
    expect(calls).toEqual([
      [
        ['from', 'player_seasons'],
        ['select', 'player_id, shirt_number, is_captain'],
        ['eq', 'season_id', 2],
      ],
    ])
  })

  it('añade uno o varios jugadores en una sola petición', async () => {
    const { calls, repository } = setup()

    await repository.addToRoster(2, [
      { playerId: 3, shirtNumber: 7 },
      { playerId: 4, shirtNumber: 9 },
    ])

    expect(calls).toEqual([
      [
        ['from', 'player_seasons'],
        [
          'insert',
          [
            { season_id: 2, player_id: 3, shirt_number: 7 },
            { season_id: 2, player_id: 4, shirt_number: 9 },
          ],
        ],
      ],
    ])
  })

  it('cambia el dorsal y el capitán y quita de la plantilla, pidiendo la fila de vuelta', async () => {
    const { calls, repository } = setup()

    await repository.updateRosterEntry(2, 3, { shirtNumber: 10, isCaptain: true })
    await repository.removeFromRoster(2, 3)

    expect(calls).toEqual([
      [
        ['from', 'player_seasons'],
        ['update', { shirt_number: 10, is_captain: true }],
        ['eq', 'season_id', 2],
        ['eq', 'player_id', 3],
        ['select', 'player_id'],
        ['single'],
      ],
      [['from', 'player_seasons'], ['delete'], ['eq', 'season_id', 2], ['eq', 'player_id', 3], ['select', 'player_id'], ['single']],
    ])
  })

  it('un dorsal repetido se explica, al añadir y al cambiarlo', async () => {
    const repeated = {
      data: null,
      error: { code: '23505', message: 'unique constraint "player_seasons_season_id_shirt_number_key"' },
    }
    const phrase = 'Ese dorsal ya lo lleva otro jugador esta temporada.'

    await expect(setup(repeated).repository.addToRoster(2, [{ playerId: 3, shirtNumber: 7 }])).rejects.toThrow(phrase)
    await expect(setup(repeated).repository.updateRosterEntry(2, 3, { shirtNumber: 7, isCaptain: false })).rejects.toThrow(phrase)
  })

  it('un jugador que ya está en la plantilla se explica', async () => {
    const twice = { data: null, error: { code: '23505', message: 'unique constraint "player_seasons_pkey"' } }

    await expect(setup(twice).repository.addToRoster(2, [{ playerId: 3, shirtNumber: 7 }])).rejects.toThrow(
      'Ese jugador ya está en la plantilla.',
    )
  })

  it('quitar a un convocado lo impide la base de datos, con su frase', async () => {
    const called = {
      data: null,
      error: { code: 'P0001', message: 'Checo ya fue convocado esta temporada: no se puede quitar de la plantilla' },
    }

    await expect(setup(called).repository.removeFromRoster(2, 3)).rejects.toThrow(
      'Checo ya fue convocado esta temporada: no se puede quitar de la plantilla.',
    )
  })

  it('si falla otra cosa, lo dice', async () => {
    const { repository } = setup(FAILED, FAILED, FAILED, FAILED)

    await expect(repository.getRoster(2)).rejects.toThrow('No se pudo cargar la plantilla.')
    await expect(repository.addToRoster(2, [])).rejects.toThrow('No se pudo guardar la plantilla.')
    await expect(repository.updateRosterEntry(2, 3, { shirtNumber: 7, isCaptain: false })).rejects.toThrow(
      'No se pudo guardar el cambio.',
    )
    await expect(repository.removeFromRoster(2, 3)).rejects.toThrow('No se pudo quitar de la plantilla.')
  })
})
