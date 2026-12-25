import { describe, expect, it } from 'vitest'
import { dailyDigest, findAbuse, parseThresholds, type Bucket } from './rules.ts'

// Valores inventados para el test: los de verdad van en un secret, porque el repositorio es público.
const limits = {
  failedPerIp: 4,
  failedTotal: 9,
  failedBeforeSuccess: 6,
  signupsPerHour: 3,
  deniedPerIp: 5,
  requestsPerMinute: 50,
}
const T0 = Date.parse('2026-12-25T10:00:00Z') / 1000
const bucket = (minute: number, ip: string, counts: Partial<Bucket> = {}): Bucket => ({
  minute: T0 + minute * 60,
  ip,
  failed: 0,
  signed_in: 0,
  signups: 0,
  denied: 0,
  auth_errors: 0,
  requests: 0,
  ...counts,
})
const rules = (buckets: Bucket[]) => findAbuse(buckets, limits).map((e) => `${e.priority} ${e.rule}`)

describe('findAbuse', () => {
  it('un día normal no avisa', () => {
    expect(findAbuse([bucket(0, 'a', { failed: 1, signed_in: 1, requests: 30 })], limits)).toEqual([])
  })

  it.each([
    ['fallos desde una IP', 'failed', 4, 'P2 failed_logins_ip'],
    ['401 y 403 desde una IP', 'denied', 5, 'P2 denied_ip'],
    ['peticiones por minuto', 'requests', 50, 'P2 request_flood_ip'],
    ['registros en una hora', 'signups', 3, 'P2 signup_burst'],
  ])('%s: avisa al llegar al límite, no antes', (_name, field, limit, expected) => {
    expect(rules([bucket(0, 'a', { [field]: limit - 1 })])).toEqual([])
    expect(rules([bucket(0, 'a', { [field]: limit })])).toEqual([expected])
  })

  it('suma los fallos de 5 minutos seguidos, no los de más lejos', () => {
    expect(rules([bucket(0, 'a', { failed: 2 }), bucket(4, 'a', { failed: 2 })])).toEqual(['P2 failed_logins_ip'])
    expect(rules([bucket(0, 'a', { failed: 2 }), bucket(5, 'a', { failed: 2 })])).toEqual([])
  })

  it('un ataque repartido entre muchas IP es P1 aunque ninguna llegue a su límite', () => {
    const spread = ['a', 'b', 'c'].map((ip) => bucket(0, ip, { failed: 3 }))
    expect(rules(spread)).toEqual(['P1 failed_logins_total'])
    expect(rules(spread.slice(1))).toEqual([])
  })

  it('entrar tras muchos fallos es P1: puede haber acertado la contraseña', () => {
    const attack = [bucket(0, 'a', { failed: 3 }), bucket(6, 'a', { failed: 3 }), bucket(7, 'a', { signed_in: 1 })]
    expect(rules(attack)).toEqual(['P1 success_after_failures'])
  })

  it('entrar antes de los fallos, desde otra IP o pasados 15 minutos no lo es', () => {
    const failures = [bucket(10, 'a', { failed: 3 }), bucket(16, 'a', { failed: 3 })]
    expect(rules([...failures, bucket(9, 'a', { signed_in: 1 })])).toEqual([])
    expect(rules([...failures, bucket(17, 'b', { signed_in: 1 })])).toEqual([])
    expect(rules([...failures, bucket(30, 'a', { signed_in: 1 })])).toEqual([])
  })

  it('un aviso por IP y hora, con el máximo visto; pasadas distintas dan la misma clave', () => {
    const long = [bucket(0, 'a', { failed: 4 }), bucket(20, 'a', { failed: 7 })]
    const events = findAbuse(long, { ...limits, failedTotal: 99 })

    expect(events).toHaveLength(1)
    expect(events[0].details).toMatchObject({ ip: 'a', count: 7 })
    expect(findAbuse(long.slice(0, 1), limits)[0].dedupe_key).toBe(events[0].dedupe_key)
    expect(findAbuse([bucket(60, 'a', { failed: 4 })], limits)[0].dedupe_key).not.toBe(events[0].dedupe_key)
  })
})

describe('dailyDigest', () => {
  const now = new Date('2026-12-25T18:05:00Z')

  it('cuenta desde cuántas IP se falló varias veces sin llegar a entrar y los errores de Auth', () => {
    const day = [
      bucket(0, 'a', { failed: 2 }),
      bucket(90, 'a', { failed: 1 }),
      bucket(0, 'b', { failed: 5, signed_in: 1 }),
      bucket(0, 'c', { failed: 2, auth_errors: 2 }),
    ]
    expect(dailyDigest(day, now)).toEqual([
      {
        priority: 'P3',
        rule: 'daily_digest',
        dedupe_key: 'daily_digest:2026-12-25',
        details: { stuck_ips: 1, server_errors: 2 },
      },
    ])
  })

  it('si no hay nada que contar, no avisa', () => {
    expect(dailyDigest([bucket(0, 'a', { failed: 1 })], now)).toEqual([])
  })
})

describe('parseThresholds', () => {
  it('lee los límites del secret', () => {
    expect(parseThresholds(JSON.stringify(limits))).toEqual(limits)
  })

  it.each([undefined, '{}', 'no es json', JSON.stringify({ ...limits, failedPerIp: 0 })])(
    'sin límites válidos falla: un vigilante sin reglas diría que todo va bien (%s)',
    (raw) => {
      expect(() => parseThresholds(raw)).toThrow('WATCH_THRESHOLDS')
    },
  )
})
