import { z } from 'zod'
import { TEXT_LIMITS as MAX } from './text-limits'

// Esquemas de los formularios del panel (zod 4, https://zod.dev). Los límites son los de la base de datos: el formulario
// avisa antes de enviar y la base de datos sigue siendo la barrera (CHECK). Solo los importa el panel (chunk diferido).
// trim: un texto solo de espacios cuenta como vacío, igual que el btrim de los CHECK.

// Sin esto, zod prueba si puede usar eval: la CSP (vercel.json) lo bloquea y deja un aviso en cada visita al panel.
z.config({ jitless: true })

const between = (what, max) => `${what} entre 1 y ${max} caracteres.`
const required = (max, error) => z.string().trim().min(1, { error }).max(max, { error })
const optional = (max, error) => z.string().trim().max(max, { error })

export const playerForm = z.object({
  nickname: optional(MAX.nickname, between('El apodo tiene que tener', MAX.nickname)),
  firstName: required(MAX.firstName, between('El nombre tiene que tener', MAX.firstName)),
  lastName: required(MAX.lastName, between('Los apellidos tienen que tener', MAX.lastName)),
  email: z
    .string()
    .trim()
    .max(MAX.email, { error: `El correo no puede pasar de ${MAX.email} caracteres.` })
    .pipe(z.union([z.literal(''), z.email({ error: 'El correo no es válido.' })])),
})

export const matchForm = z.object({
  opponent: required(MAX.opponent, between('El rival tiene que tener', MAX.opponent)),
  venue: optional(MAX.venue, between('El pabellón tiene que tener', MAX.venue)),
})

export const competitionForm = z.object({
  name: required(MAX.competitionName, between('El nombre de la competición tiene que tener', MAX.competitionName)),
})

export const seasonForm = z.object({
  name: required(MAX.seasonName, between('El nombre de la temporada tiene que tener', MAX.seasonName)),
})

/** Lanza un Error con la primera frase si `values` no cumple `schema` (los campos que no están en él no cuentan). */
export function checkForm(schema, values) {
  const result = schema.safeParse(values)
  if (!result.success) throw new Error(result.error.issues[0].message)
}
