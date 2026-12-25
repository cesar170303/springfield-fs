const randomHex = (bytes) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('')

/**
 * `fetch` que pone a cada petición su traza (cabecera `traceparent`, https://www.w3.org/TR/trace-context/). Supabase la
 * guarda en sus logs como `trace_id`: así se encuentra allí justo la petición que vio fallar el usuario.
 * @param {typeof fetch} send
 */
export function createTracer(send) {
  let authTraceId = null
  return {
    fetch(url, init) {
      const traceId = randomHex(16)
      if (String(url).includes('/auth/v1/')) authTraceId = traceId
      const headers = new Headers(init?.headers)
      headers.set('traceparent', `00-${traceId}-${randomHex(8)}-01`)
      return send(url, { ...init, headers })
    },
    /** Traza de la última petición a Auth. Se entrega una vez: un intento sin petición no hereda la del anterior. */
    takeAuthTraceId() {
      const traceId = authTraceId
      authTraceId = null
      return traceId
    },
  }
}
