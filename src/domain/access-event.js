// Evento estructurado de un acceso: qué pasó, con qué motivo y cómo encontrarlo en los logs.

/** Código corto para que quien no puede entrar se lo mande al equipo: el principio de la traza. */
export const helpCode = (id) => `${id.slice(0, 4)}-${id.slice(4, 8)}`.toUpperCase()

// Puede venir de la URL, que la escribe cualquiera: solo pasa lo que tiene forma de código de Supabase.
const safeCode = (code) => (/^[a-z0-9_]{1,64}$/.test(code) ? code : 'unknown')

function levelOf(event, errorCode) {
  if (!event.endsWith('.failed')) return 'info'
  return errorCode === 'server_error' ? 'error' : 'warn'
}

/**
 * Lista cerrada de campos: lo que no está aquí (correo, contraseña, token…) no puede llegar al registro.
 * Sin petición al servidor no hay traza, y el código de ayuda sale del recorrido.
 */
export function accessEvent({ event, method, errorCode, traceId, correlationId, now = new Date() }) {
  return {
    timestamp: now.toISOString(),
    level: levelOf(event, errorCode),
    event,
    login_method: method ?? null,
    error_code: errorCode ? safeCode(errorCode) : null,
    trace_id: traceId ?? null,
    correlation_id: correlationId,
    help_code: helpCode(traceId ?? correlationId),
  }
}
