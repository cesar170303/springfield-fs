// Reglas del vigilante, sin dependencias para poder probarlas con Vitest (rules.test.ts).

/** Lo que hizo una IP en un minuto, contado por la consulta de watch.ts. */
export type Bucket = {
  minute: number // segundos desde 1970
  ip: string
  failed: number // accesos con contraseña rechazados
  signed_in: number // accesos con contraseña correctos
  signups: number
  denied: number // 401 y 403 en cualquier servicio
  auth_errors: number // 5xx de Auth
  requests: number
}
export type Priority = 'P1' | 'P2' | 'P3'
export type SecurityEvent = {
  priority: Priority
  rule: string
  dedupe_key: string
  details: Record<string, string | number>
}

const THRESHOLDS = [
  'failedPerIp',
  'failedTotal',
  'failedBeforeSuccess',
  'signupsPerHour',
  'deniedPerIp',
  'requestsPerMinute',
] as const
export type Thresholds = Record<(typeof THRESHOLDS)[number], number>

/** Los límites van en un secret: en el código, que es público, dirían cómo quedarse por debajo. */
export function parseThresholds(raw: string | undefined): Thresholds {
  let values: Record<string, unknown> = {}
  try {
    values = JSON.parse(raw ?? '')
  } catch {
    // cae en el error de abajo
  }
  const missing = THRESHOLDS.filter((name) => !(Number(values[name]) > 0))
  if (missing.length) throw new Error(`WATCH_THRESHOLDS: falta un número en ${missing.join(', ')}`)
  return Object.fromEntries(THRESHOLDS.map((name) => [name, Number(values[name])])) as Thresholds
}

type Count = 'failed' | 'signups' | 'denied' | 'requests'
const HOUR = 3600
const STUCK_AFTER = 3 // fallos sin llegar a entrar para contar a alguien en el resumen

const sum = (buckets: Bucket[], count: Count) => buckets.reduce((total, b) => total + b[count], 0)
// Los `minutes` minutos que acaban en `end`, incluido.
const during = (buckets: Bucket[], end: number, minutes: number) =>
  buckets.filter((b) => b.minute <= end && b.minute > end - minutes * 60)

export function findAbuse(buckets: Bucket[], limits: Thresholds): SecurityEvent[] {
  const events = new Map<string, SecurityEvent>()
  // Un aviso por regla, IP y hora: las ventanas se solapan y cada pasada vuelve a ver lo mismo.
  const add = (priority: Priority, rule: string, minute: number, count: number, details: SecurityEvent['details']) => {
    const key = [rule, details.ip, Math.floor(minute / HOUR)].filter((part) => part !== undefined).join(':')
    if (count > Number(events.get(key)?.details.count ?? 0)) {
      events.set(key, { priority, rule, dedupe_key: key, details: { ...details, count } })
    }
  }

  for (const b of buckets) {
    const { ip, minute } = b
    const own = buckets.filter((other) => other.ip === ip)

    const tried = sum(during(own, minute, 15), 'failed')
    if (b.signed_in > 0 && tried >= limits.failedBeforeSuccess) {
      add('P1', 'success_after_failures', minute, tried, { ip })
    }
    const recent = during(buckets, minute, 5)
    const total = sum(recent, 'failed')
    if (total >= limits.failedTotal) {
      const ips = new Set(recent.filter((r) => r.failed > 0).map((r) => r.ip)).size
      add('P1', 'failed_logins_total', minute, total, { ips })
    }

    const failed = sum(during(own, minute, 5), 'failed')
    if (failed >= limits.failedPerIp) add('P2', 'failed_logins_ip', minute, failed, { ip })
    const denied = sum(during(own, minute, 5), 'denied')
    if (denied >= limits.deniedPerIp) add('P2', 'denied_ip', minute, denied, { ip })
    if (b.requests >= limits.requestsPerMinute) add('P2', 'request_flood_ip', minute, b.requests, { ip })
    const signups = sum(during(buckets, minute, 60), 'signups')
    if (signups >= limits.signupsPerHour) add('P2', 'signup_burst', minute, signups, {})
  }
  return [...events.values()]
}

/** Resumen del día: gente que quizá necesita ayuda para entrar y fallos de Auth. */
export function dailyDigest(buckets: Bucket[], now: Date): SecurityEvent[] {
  const byIp = new Map<string, { failed: number; signed_in: number }>()
  for (const b of buckets) {
    const seen = byIp.get(b.ip) ?? { failed: 0, signed_in: 0 }
    byIp.set(b.ip, { failed: seen.failed + b.failed, signed_in: seen.signed_in + b.signed_in })
  }
  const stuck = [...byIp.values()].filter((ip) => ip.failed >= STUCK_AFTER && ip.signed_in === 0).length
  const authErrors = buckets.reduce((total, b) => total + b.auth_errors, 0)
  if (!stuck && !authErrors) return []
  return [
    {
      priority: 'P3',
      rule: 'daily_digest',
      dedupe_key: `daily_digest:${now.toISOString().slice(0, 10)}`,
      details: { stuck_ips: stuck, server_errors: authErrors }, // Sentry borra los campos con «auth»
    },
  ]
}
