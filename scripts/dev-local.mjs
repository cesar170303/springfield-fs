// Arranca Vite contra el Supabase LOCAL (antes: npm run db:start y, para tener datos, npm run db:reset).
// La URL y la clave anónima se leen de `supabase status`: así no se guarda ninguna clave en el repo.
// Las variables del proceso mandan sobre las de .env (regla de Vite), así que este servidor nunca toca la nube.
// Con --pwa hace el build y lo sirve con `vite preview`: el service worker (y con él los avisos push) solo existe en el
// build. La clave pública VAPID sale de VITE_VAPID_PUBLIC_KEY o, si no, de VAPID_PUBLIC_KEY en supabase/functions/.env
// (el archivo que la Edge Function usa en local; no se sube a git).
import { execSync, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const functionsEnv = 'supabase/functions/.env'
const vapidFromFile = existsSync(functionsEnv)
  ? readFileSync(functionsEnv, 'utf8').match(/^VAPID_PUBLIC_KEY=(.+)$/m)?.[1].trim()
  : undefined

const status = JSON.parse(execSync('npx supabase status -o json', { encoding: 'utf8' }))
const env = {
  // Sin clave, nada: un valor `undefined` llegaría a Vite como el texto "undefined".
  ...(vapidFromFile && { VITE_VAPID_PUBLIC_KEY: vapidFromFile }),
  ...process.env,
  VITE_SUPABASE_URL: status.API_URL,
  VITE_SUPABASE_ANON_KEY: status.ANON_KEY,
}

const pwa = process.argv.includes('--pwa')
// PORT: el que asigna la vista previa si el puerto está ocupado.
const port = Number(process.env.PORT) || (pwa ? 5176 : 5175)
if (pwa) execSync('npx vite build', { stdio: 'inherit', env })
spawn(`npx vite ${pwa ? 'preview' : ''} --port ${port} --strictPort`, { stdio: 'inherit', env, shell: true })
