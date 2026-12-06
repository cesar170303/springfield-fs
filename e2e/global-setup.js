// Prepara las cuentas del recorrido en el Supabase LOCAL con la clave de servicio de `supabase status` (solo existe en
// el Docker local; no se guarda en el repo).
import { execSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { ADMIN, PLAYER } from './accounts.js'

export default async function globalSetup() {
  const status = JSON.parse(execSync('npx supabase status -o json', { encoding: 'utf8' }))
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(status.API_URL)) {
    throw new Error(`El E2E solo corre contra el Supabase local, no contra ${status.API_URL}`)
  }
  const db = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })

  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 })
  if (error) throw error
  const find = (email) => data.users.find((u) => u.email === email)

  // Staff: se crea (o se reutiliza en otra pasada) y se hace superadmin.
  let admin = find(ADMIN.email)
  if (!admin) {
    const created = await db.auth.admin.createUser({ ...ADMIN, email_confirm: true })
    if (created.error) throw created.error
    admin = created.data.user
  }
  const role = await db.from('profiles').update({ role: 'superadmin' }).eq('id', admin.id).select('id').single()
  if (role.error) throw role.error

  // Votante: la cuenta del seed de Navi (sin contraseña) recibe una.
  const player = find(PLAYER.email)
  if (!player) throw new Error(`Falta ${PLAYER.email}: ejecuta npm run db:reset`)
  const updated = await db.auth.admin.updateUserById(player.id, { password: PLAYER.password })
  if (updated.error) throw updated.error
}
