// Una pasada del vigilante y sus dos servicios (logs de Supabase y Sentry), sin dependencias de Deno (watch.test.ts).
import { dailyDigest, findAbuse, type Bucket, type SecurityEvent, type Thresholds } from './rules.ts'

/** Un evento guardado del que falta avisar (public.record_security_events). */
export type StoredEvent = Pick<SecurityEvent, 'priority' | 'rule' | 'details'> & { id: number }
type Send = (url: string | URL, init?: RequestInit) => Promise<Response>

const DAY = 24 * 60
const DIGEST_HOUR = 18 // UTC: por la tarde en España

type Watch = {
  readLogs: (minutes: number) => Promise<Bucket[]>
  record: (events: SecurityEvent[]) => Promise<StoredEvent[]>
  markNotified: (ids: number[]) => Promise<unknown>
  sentry: { alert: (event: StoredEvent) => Promise<unknown>; checkIn: (status: 'ok' | 'error') => Promise<unknown> }
  thresholds: Thresholds
  now: Date
}

export async function runWatch({ readLogs, record, markNotified, sentry, thresholds, now }: Watch) {
  try {
    let found: SecurityEvent[] = []
    let unread: unknown = null
    try {
      found = findAbuse(await readLogs(60), thresholds)
      // Durante esa hora se repite en cada pasada; la clave del día hace que salga una vez.
      if (now.getUTCHours() === DIGEST_HOUR) found.push(...dailyDigest(await readLogs(DAY), now))
    } catch (error) {
      unread = error // los cambios de rol no dependen de los logs: se avisan igual
    }

    const pending = await record(found)
    const notified: number[] = []
    for (const event of pending) {
      try {
        await sentry.alert(event)
        notified.push(event.id)
      } catch (error) {
        console.error(`Aviso ${event.id} sin enviar`, error)
      }
    }
    if (notified.length) await markNotified(notified)
    if (unread) throw unread

    const failed = pending.length - notified.length
    await sentry.checkIn(failed ? 'error' : 'ok')
    return { notified: notified.length, failed }
  } catch (error) {
    // Sin este aviso, un token caducado parecería un día tranquilo.
    await sentry.checkIn('error').catch(() => {})
    throw error
  }
}

// Una fila por IP y tramo, primero las que más fallan: si un ataque llena el límite, se ve lo peor.
const query = (seconds: number) => `
select toUnixTimestamp(toStartOfInterval(timestamp, interval ${seconds} second)) as minute,
  log_attributes['request.headers.cf_connecting_ip'] as ip,
  countIf(log_attributes['request.method'] = 'POST' and log_attributes['request.path'] = '/auth/v1/token'
    and position(log_attributes['request.search'], 'grant_type=password') > 0
    and toInt32OrZero(log_attributes['response.status_code']) between 400 and 499) as failed,
  countIf(log_attributes['request.method'] = 'POST' and log_attributes['request.path'] = '/auth/v1/token'
    and position(log_attributes['request.search'], 'grant_type=password') > 0
    and log_attributes['response.status_code'] = '200') as signed_in,
  countIf(log_attributes['request.method'] = 'POST' and log_attributes['request.path'] = '/auth/v1/signup' and log_attributes['response.status_code'] = '200') as signups,
  countIf(log_attributes['response.status_code'] in ('401', '403')) as denied,
  countIf(startsWith(log_attributes['request.path'], '/auth/v1/')
    and toInt32OrZero(log_attributes['response.status_code']) >= 500) as auth_errors,
  count() as requests
from logs
where source = 'edge_logs'
group by minute, ip
order by failed desc, requests desc
limit 1000`

/** Lee los logs con la Management API (https://supabase.com/docs/reference/api/v1-get-project-logs). */
export function createLogReader({ projectUrl, token, now, send = fetch }: LogReader) {
  const ref = new URL(projectUrl).hostname.split('.')[0]
  return async (minutes: number): Promise<Bucket[]> => {
    const url = new URL(`https://api.supabase.com/v1/projects/${ref}/analytics/endpoints/logs`)
    url.searchParams.set('sql', query(minutes === DAY ? DAY * 60 : 60))
    url.searchParams.set('iso_timestamp_start', new Date(now.getTime() - minutes * 60_000).toISOString())
    url.searchParams.set('iso_timestamp_end', now.toISOString())
    const response = await send(url, { headers: { Authorization: `Bearer ${token}` } })
    if (!response.ok) throw new Error(`No se pueden leer los logs: HTTP ${response.status}`)
    const { result, error } = await response.json()
    if (error || !Array.isArray(result)) throw new Error(`No se pueden leer los logs: ${JSON.stringify(error)}`)
    // Los contadores pueden llegar como texto.
    return result.map(({ ip, ...counts }) => ({
      ...(Object.fromEntries(Object.entries(counts).map(([name, value]) => [name, Number(value)])) as Bucket),
      ip,
    }))
  }
}
type LogReader = { projectUrl: string; token: string; now: Date; send?: Send }

const LEVELS = { P1: 'fatal', P2: 'error', P3: 'warning' }
const TITLES: Record<string, string> = {
  success_after_failures: 'Alguien ha entrado tras muchos fallos',
  failed_logins_total: 'Oleada de accesos fallidos',
  staff_role_granted: 'Una cuenta tiene permisos de admin nuevos',
  failed_logins_ip: 'Muchos accesos fallidos desde una IP',
  denied_ip: 'Muchas peticiones sin permiso desde una IP',
  request_flood_ip: 'Demasiadas peticiones desde una IP',
  signup_burst: 'Muchas cuentas nuevas en una hora',
  daily_digest: 'Resumen del día',
}

/** Cliente mínimo de Sentry (https://develop.sentry.dev/sdk/data-model/envelopes/): dos mensajes no piden el SDK. */
export function createSentry({ dsn, send = fetch }: { dsn: string; send?: Send }) {
  const { origin, pathname } = new URL(dsn)
  const url = `${origin}/api${pathname}/envelope/`
  const post = async (type: 'event' | 'check_in', payload: Record<string, unknown>) => {
    const body = [{ dsn, sent_at: new Date().toISOString() }, { type }, payload].map((part) => JSON.stringify(part))
    const response = await send(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-sentry-envelope' },
      body: body.join('\n'),
    })
    if (!response.ok) throw new Error(`Sentry: HTTP ${response.status}`)
  }
  const newId = () => crypto.randomUUID().replaceAll('-', '')

  return {
    // La IP se queda en la base de datos: a Sentry solo va el número del evento.
    alert({ id, priority, rule, details: { ip: _ip, ...details } }: StoredEvent) {
      return post('event', {
        event_id: newId(),
        timestamp: Date.now() / 1000,
        platform: 'other',
        environment: 'production',
        logger: 'watch-abuse',
        level: LEVELS[priority],
        message: `${priority} · ${TITLES[rule] ?? rule}`,
        fingerprint: ['watch-abuse', String(id)], // cada evento, una incidencia nueva: si no, solo avisaría la primera
        tags: { priority, rule },
        extra: { security_event_id: id, ...details },
      })
    },
    checkIn: (status: 'ok' | 'error') =>
      post('check_in', {
        check_in_id: newId(),
        monitor_slug: 'watch-abuse',
        status,
        environment: 'production',
        monitor_config: {
          schedule: { type: 'crontab', value: '*/5 * * * *' },
          checkin_margin: 5,
          failure_issue_threshold: 2, // un fallo suelto se arregla solo en la pasada siguiente
          timezone: 'UTC',
        },
      }),
  }
}
