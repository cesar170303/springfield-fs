// Edge Function watch-abuse: la llama la tarea programada `watch-abuse` (pg_cron) cada 5 minutos.
// Busca accesos anómalos en los logs de Supabase y avisa por Sentry (docs/security/vigilante.md).
//
// Secrets necesarios (se configuran en Supabase, nunca en el repo):
//   WATCH_LOGS_TOKEN   token de acceso con un solo permiso: «Logs: Read only» de este proyecto
//   WATCH_THRESHOLDS   JSON con los límites de cada regla (rules.ts); no se publican
//   WATCH_SENTRY_DSN   el mismo DSN que VITE_SENTRY_DSN
// SUPABASE_URL y la clave secreta los inyecta Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { isAuthorized, secretKey } from '../send-push/deliver.ts'
import { parseThresholds } from './rules.ts'
import { createLogReader, createSentry, runWatch } from './watch.ts'

const env = (name: string) => Deno.env.get(name) ?? ''
const projectUrl = env('SUPABASE_URL')
const serviceKey = secretKey((name) => Deno.env.get(name))
const supabase = createClient(projectUrl, serviceKey)

Deno.serve(async (req) => {
  if (!isAuthorized(req, serviceKey)) return new Response('Unauthorized', { status: 401 })

  try {
    const now = new Date()
    const result = await runWatch({
      readLogs: createLogReader({ projectUrl, token: env('WATCH_LOGS_TOKEN'), now }),
      record: async (events) => {
        const { data } = await supabase.rpc('record_security_events', { p_events: events }).throwOnError()
        return data ?? []
      },
      markNotified: async (ids) => {
        await supabase.rpc('mark_security_events_notified', { p_ids: ids }).throwOnError()
      },
      sentry: createSentry({ dsn: env('WATCH_SENTRY_DSN') }),
      thresholds: parseThresholds(env('WATCH_THRESHOLDS')),
      now,
    })
    return Response.json(result)
  } catch (error) {
    console.error(error)
    return Response.json({ error: 'La pasada ha fallado: mira los logs de la función' }, { status: 500 })
  }
})
