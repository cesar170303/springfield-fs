import { createClient } from '@supabase/supabase-js'
import { createTracer } from '../observability/trace'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY. Copia .env.example a .env y rellénalas.')
}

// La anon key es pública por diseño: la seguridad real la pone RLS en la base de datos.
// PKCE: el login con Google y los enlaces de correo vuelven con un código de un solo uso (?code=) que solo
// canjea este navegador, en vez de traer los tokens en la URL. https://supabase.com/docs/guides/auth/sessions/pkce-flow
// `fetch` se busca en cada llamada: Sentry lo sustituye al cargar, después de crear el cliente.
const tracer = createTracer((...args) => fetch(...args))
export const { takeAuthTraceId } = tracer
export const supabase = createClient(url, anonKey, { auth: { flowType: 'pkce' }, global: { fetch: tracer.fetch } })
