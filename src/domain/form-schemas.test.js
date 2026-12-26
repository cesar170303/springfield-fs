import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { checkForm, competitionForm, matchForm, playerForm, seasonForm } from './form-schemas'

const player = { nickname: 'Chino', firstName: 'Luis', lastName: 'Pérez', email: 'luis@example.com' }
const long = (n) => 'a'.repeat(n)
// checkForm lanza un Error con la primera frase; sin problemas, no lanza.
const problem = (schema, values) => {
  try {
    checkForm(schema, values)
    return null
  } catch (e) {
    return e.message
  }
}

describe('esquemas de los formularios del panel', () => {
  it('una ficha correcta pasa, también sin apodo ni correo', () => {
    expect(problem(playerForm, player)).toBeNull()
    expect(problem(playerForm, { ...player, nickname: '', email: '' })).toBeNull()
  })

  it.each([
    [{ firstName: '   ' }, 'El nombre tiene que tener entre 1 y 60 caracteres.'],
    [{ firstName: long(61) }, 'El nombre tiene que tener entre 1 y 60 caracteres.'],
    [{ lastName: '' }, 'Los apellidos tienen que tener entre 1 y 60 caracteres.'],
    [{ nickname: long(31) }, 'El apodo tiene que tener entre 1 y 30 caracteres.'],
    [{ email: 'no-es-un-correo' }, 'El correo no es válido.'],
    [{ email: `${long(250)}@x.es` }, 'El correo no puede pasar de 254 caracteres.'],
  ])('una ficha con %o se rechaza con su frase', (change, text) => {
    expect(problem(playerForm, { ...player, ...change })).toBe(text)
  })

  it('el partido: rival obligatorio y pabellón opcional, con sus límites', () => {
    expect(problem(matchForm, { opponent: 'CD Ejemplo', venue: '' })).toBeNull()
    expect(problem(matchForm, { opponent: ' ', venue: '' })).toBe('El rival tiene que tener entre 1 y 80 caracteres.')
    expect(problem(matchForm, { opponent: 'CD Ejemplo', venue: long(121) })).toBe(
      'El pabellón tiene que tener entre 1 y 120 caracteres.',
    )
  })

  it('competición y temporada: nombre obligatorio y con su límite', () => {
    expect(problem(competitionForm, { name: 'Liga' })).toBeNull()
    expect(problem(competitionForm, { name: long(61) })).toBe(
      'El nombre de la competición tiene que tener entre 1 y 60 caracteres.',
    )
    expect(problem(seasonForm, { name: '2026/27' })).toBeNull()
    expect(problem(seasonForm, { name: '' })).toBe('El nombre de la temporada tiene que tener entre 1 y 20 caracteres.')
  })

  it('los demás campos del formulario no molestan', () => {
    expect(problem(seasonForm, { name: '2026/27', startDate: '2026-09-01' })).toBeNull()
  })

  it('valida sin eval, que la CSP bloquea', () => {
    expect(z.config().jitless).toBe(true)
  })
})
