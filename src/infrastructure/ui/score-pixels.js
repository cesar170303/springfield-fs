import { gsap, motionAllowed } from './motion'

// Dibujo de la barra de la nota (docs/SPEC.md §11): una cola de cuadraditos detrás del tirador y, en el 10, una estela
// que llena la barra y chispas. Inspirado en Amount Slider (@serafimcloud) y Effort Slider (@lumesec), de 21st.dev.
const CELL = 6 // px de cada celda, con 1 px de hueco
const GRIP = 32 // ancho del tirador: su centro va de GRIP/2 a ancho − GRIP/2
const OVERFLOW = { x: 16, y: 60 } // lo que el lienzo de las chispas sobresale de la barra
const SPARKS = 90
const LIVE_MS = 1500 // lo que sigue vivo el dibujo tras soltar
const LONG_MS = 4000 // al aparecer y en el 10; por debajo de 5 s no hace falta botón de pausa (WCAG 2.2.2)

/** Azar fijo de cada celda, entre 0 y 1. */
function noise(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}

function clear(canvas) {
  const ctx = canvas.getContext('2d')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, w, h)
  return { ctx, w, h }
}

function createSpark(i, x, y) {
  const back = i < SPARKS * 0.7 // la mayoría salen hacia atrás, por la barra
  const angle = back ? Math.PI + (Math.random() - 0.5) * 1.3 : Math.random() * Math.PI * 2
  const speed = back ? 160 + Math.random() * 520 : 80 + Math.random() * 240
  return {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed * 0.8,
    age: 0,
    life: 0.5 + Math.random() * 0.8,
    white: Math.random() < 0.35,
  }
}

/**
 * Se mueve solo mientras se usa y un momento después; con «reducir movimiento», pinta un único fotograma quieto.
 * Los colores salen de las clases del lienzo de la barra: `color` (cuadraditos) y `stroke` (brillos).
 * @param {HTMLCanvasElement} track lienzo de la barra
 * @param {HTMLCanvasElement} overlay lienzo de las chispas, que sobresale de la barra
 */
export function createScorePixels(track, overlay) {
  const { color, stroke } = getComputedStyle(track)
  let score = null
  let held = false
  let playing = false
  let until = 0
  let burstAt = -Infinity
  let shimmer = 0
  let drift = 0
  let sparks = []

  function drawTrack(animated) {
    const { ctx, w, h } = clear(track)
    const fill = score === null ? 0 : (score - 1) / 9
    const end = score === null ? 0 : GRIP / 2 + fill * (w - GRIP)
    const tail = Math.max(end * 0.9, 1)
    const top = score === 10
    const since = performance.now() - burstAt
    const reach = animated ? 1 - (1 - Math.min(1, since / 600)) ** 3 : 1
    const glow = top && animated ? Math.exp(-since / 280) : 0
    // Los brillos que recorren la estela se apagan antes de parar: así no se queda ninguno a medias.
    const fade = top && animated ? gsap.utils.clamp(0, 1, (until - performance.now()) / 600) : 0

    for (let col = 0; col * CELL < w; col++) {
      const x = col * CELL + CELL / 2
      const behind = x <= end
      const base = behind
        ? Math.max(0, 1 - (end - x) / tail) ** 1.4
        : 0.3 * Math.sin(((x - end) / (w - end)) * Math.PI) * (0.5 + 0.5 * Math.sin((x / w) * 5 - drift * 4.5))
      for (let row = 0; row * CELL < h; row++) {
        const seed = noise(col, row)
        const grain = 0.6 + 0.4 * seed
        let twinkle = behind ? 1 : 0.8
        if (behind && animated) {
          twinkle = 0.675 + 0.325 * Math.sin(shimmer * 2.4 + col * 0.9 + row * 0.4 + seed * Math.PI * 2)
        }
        let alpha = base * grain * twinkle
        let bright = false
        const n = (end - x) / end // 0 en el tirador, 1 al principio de la barra
        if (top && behind && n * 0.82 + seed * 0.18 <= reach) {
          const wave = fade * Math.exp(-((n - (((since / 1000) * 0.6) % 1.3)) ** 2) / 0.005)
          alpha = Math.max(alpha, (1 - 0.6 * n) * grain * twinkle) + wave * 0.6 + glow
          bright = (wave + glow) * (0.5 + seed) > 0.6
        }
        ctx.globalAlpha = gsap.utils.clamp(0, 1, alpha)
        ctx.fillStyle = bright ? stroke : color
        ctx.fillRect(col * CELL, row * CELL, CELL - 1, CELL - 1)
      }
    }
  }

  function drawSparks(dt) {
    const { ctx } = clear(overlay)
    const drag = Math.exp(-dt * 3.4)
    for (const spark of sparks) {
      spark.age += dt
      spark.vx *= drag
      spark.vy *= drag
      spark.x += spark.vx * dt
      spark.y += spark.vy * dt
      ctx.globalAlpha = Math.max(0, 1 - spark.age / spark.life) ** 1.3
      ctx.fillStyle = spark.white ? stroke : color
      ctx.fillRect(spark.x, spark.y, CELL - 1, CELL - 1)
    }
    sparks = sparks.filter((spark) => spark.age < spark.life)
  }

  function tick(_time, deltaTime) {
    const dt = Math.min(deltaTime / 1000, 0.05) // tras volver de otra pestaña, sin saltos
    shimmer += dt * (0.3 + (score === null ? 0 : (score - 1) / 9) * 3.2)
    drift += dt
    drawTrack(true)
    drawSparks(dt)
    if (!held && performance.now() >= until) stop()
  }

  function stop() {
    playing = false
    gsap.ticker.remove(tick)
  }

  function play(ms) {
    if (!motionAllowed()) return drawTrack(false)
    until = Math.max(until, performance.now() + ms)
    if (playing) return
    playing = true
    gsap.ticker.add(tick)
  }

  const onResize = () => play(0)
  window.addEventListener('resize', onResize)
  play(LONG_MS)

  return {
    /** Nota nueva. Devuelve true si acaba de saltar el efecto del 10. */
    setScore(next) {
      const burst = next === 10 && score !== 10 && motionAllowed()
      score = next
      if (burst) {
        burstAt = performance.now()
        const x = track.clientWidth - GRIP / 2 + OVERFLOW.x
        const y = track.clientHeight / 2 + OVERFLOW.y
        sparks = Array.from({ length: SPARKS }, (_, i) => createSpark(i, x, y))
      }
      play(burst ? LONG_MS : LIVE_MS)
      return burst
    },
    /** Con el dedo puesto, el dibujo no se para. */
    setHeld(next) {
      held = next
      play(LIVE_MS)
    },
    destroy() {
      window.removeEventListener('resize', onResize)
      stop()
    },
  }
}
