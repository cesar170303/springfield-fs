import { describe, expect, it, vi } from 'vitest'
import { createLogReader, createSentry, runWatch, type StoredEvent } from './watch.ts'

const thresholds = {
  failedPerIp: 4,
  failedTotal: 99,
  failedBeforeSuccess: 99,
  signupsPerHour: 99,
  deniedPerIp: 99,
  requestsPerMinute: 999,
}
const now = new Date('2026-12-25T10:07:30Z')
const row = {
  minute: 1798192800,
  ip: '203.0.113.7',
  failed: 4,
  signed_in: 0,
  signups: 0,
  denied: 0,
  auth_errors: 0,
  requests: 4,
}
const stored: StoredEvent = {
  id: 7,
  priority: 'P2',
  rule: 'failed_logins_ip',
  details: { ip: '203.0.113.7', count: 4 },
}

function setup(overrides = {}) {
  return {
    readLogs: vi.fn().mockResolvedValue([row]),
    record: vi.fn().mockResolvedValue([stored]),
    markNotified: vi.fn().mockResolvedValue(undefined),
    sentry: { alert: vi.fn().mockResolvedValue(undefined), checkIn: vi.fn().mockResolvedValue(undefined) },
    thresholds,
    now,
    ...overrides,
  }
}

describe('runWatch', () => {
  it('registra lo que encuentra, avisa y lo marca como avisado', async () => {
    const deps = setup()

    expect(await runWatch(deps)).toEqual({ notified: 1, failed: 0 })
    expect(deps.record).toHaveBeenCalledWith([expect.objectContaining({ rule: 'failed_logins_ip' })])
    expect(deps.sentry.alert).toHaveBeenCalledWith(stored)
    expect(deps.markNotified).toHaveBeenCalledWith([7])
    expect(deps.sentry.checkIn).toHaveBeenCalledWith('ok')
  })

  it('si un aviso no sale, no lo marca: se reintenta en la siguiente pasada', async () => {
    const alert = vi.fn().mockRejectedValueOnce(new Error('Sentry 500')).mockResolvedValueOnce(undefined)
    const deps = setup({
      record: vi.fn().mockResolvedValue([stored, { ...stored, id: 8 }]),
      sentry: { alert, checkIn: vi.fn().mockResolvedValue(undefined) },
    })

    expect(await runWatch(deps)).toEqual({ notified: 1, failed: 1 })
    expect(deps.markNotified).toHaveBeenCalledWith([8])
    expect(deps.sentry.checkIn).toHaveBeenCalledWith('error')
  })

  it('si no puede leer los logs, avisa de los cambios de rol pendientes y falla a la vista', async () => {
    const deps = setup({ readLogs: vi.fn().mockRejectedValue(new Error('logs 401')) })

    await expect(runWatch(deps)).rejects.toThrow('logs 401')
    expect(deps.record).toHaveBeenCalledWith([])
    expect(deps.sentry.alert).toHaveBeenCalledWith(stored)
    expect(deps.sentry.checkIn).toHaveBeenCalledWith('error')
  })

  it('a las 18 UTC mira además las últimas 24 horas para el resumen', async () => {
    const evening = setup({ now: new Date('2026-12-25T18:02:00Z') })
    await runWatch(evening)
    expect(evening.readLogs.mock.calls.map(([minutes]) => minutes)).toEqual([60, 1440])

    const morning = setup()
    await runWatch(morning)
    expect(morning.readLogs.mock.calls.map(([minutes]) => minutes)).toEqual([60])
  })
})

describe('createLogReader', () => {
  const options = { projectUrl: 'https://abc.supabase.co', token: 'token-logs', now }

  it('pide los logs del proyecto con el token y su ventana, y devuelve números', async () => {
    const send = vi.fn().mockResolvedValue(Response.json({ result: [{ ...row, minute: '1798192800', failed: '4' }] }))

    expect(await createLogReader({ ...options, send })(60)).toEqual([row])
    const [url, init] = send.mock.calls[0]
    expect(url.origin + url.pathname).toBe('https://api.supabase.com/v1/projects/abc/analytics/endpoints/logs')
    expect(url.searchParams.get('iso_timestamp_start')).toBe('2026-12-25T09:07:30.000Z')
    expect(url.searchParams.get('iso_timestamp_end')).toBe('2026-12-25T10:07:30.000Z')
    expect(init.headers).toEqual({ Authorization: 'Bearer token-logs' })
  })

  // El navegador manda antes un OPTIONS que responde 200: contado como acceso, daba una P1 falsa.
  it.each(['failed', 'signed_in', 'signups'])('%s cuenta solo peticiones POST', async (column) => {
    const send = vi.fn().mockResolvedValue(Response.json({ result: [] }))
    await createLogReader({ ...options, send })(60)

    const sql: string = send.mock.calls[0][0].searchParams.get('sql')
    const count = sql.slice(0, sql.indexOf(` as ${column},`)).split('countIf(').at(-1)
    expect(count).toContain("log_attributes['request.method'] = 'POST'")
  })

  it.each([
    ['HTTP 401 (token caducado)', () => new Response('no', { status: 401 })],
    ['200 con error dentro', () => Response.json({ error: { message: 'sql' } })],
    ['200 sin resultado', () => Response.json({})],
  ])('%s es un error, nunca «sin ataques»', async (_name, response) => {
    const send = vi.fn().mockResolvedValue(response())
    await expect(createLogReader({ ...options, send })(60)).rejects.toThrow('logs')
  })
})

describe('createSentry', () => {
  const dsn = 'https://public@o1.ingest.de.sentry.io/42'
  const lines = (send: ReturnType<typeof vi.fn>) =>
    send.mock.calls[0][1].body.split('\n').map((line: string) => JSON.parse(line))

  it('manda la alerta con su nivel y el número del evento, sin la IP', async () => {
    const send = vi.fn().mockResolvedValue(new Response())
    await createSentry({ dsn, send }).alert(stored)

    expect(send.mock.calls[0][0]).toBe('https://o1.ingest.de.sentry.io/api/42/envelope/')
    const [header, item, event] = lines(send)
    expect(header.dsn).toBe(dsn)
    expect(item).toEqual({ type: 'event' })
    expect(event).toMatchObject({
      level: 'error',
      logger: 'watch-abuse',
      fingerprint: ['watch-abuse', '7'],
      tags: { priority: 'P2', rule: 'failed_logins_ip' },
      extra: { security_event_id: 7, count: 4 },
    })
    expect(event.message).toMatch(/^P2 · /)
    expect(send.mock.calls[0][1].body).not.toContain('203.0.113.7')
  })

  it.each([
    ['P1', 'fatal'],
    ['P3', 'warning'],
  ])('%s sale con nivel %s', async (priority, level) => {
    const send = vi.fn().mockResolvedValue(new Response())
    await createSentry({ dsn, send }).alert({ ...stored, priority: priority as 'P1' })
    expect(lines(send)[2].level).toBe(level)
  })

  it('si Sentry la rechaza, falla', async () => {
    const send = vi.fn().mockResolvedValue(new Response('', { status: 429 }))
    await expect(createSentry({ dsn, send }).alert(stored)).rejects.toThrow('429')
  })

  it('en cada pasada da señal de vida, con el horario esperado', async () => {
    const send = vi.fn().mockResolvedValue(new Response())
    await createSentry({ dsn, send }).checkIn('ok')

    const [, item, checkIn] = lines(send)
    expect(item).toEqual({ type: 'check_in' })
    expect(checkIn).toMatchObject({
      monitor_slug: 'watch-abuse',
      status: 'ok',
      monitor_config: { schedule: { type: 'crontab', value: '*/5 * * * *' } },
    })
  })
})
