import { useEffect, useLayoutEffect, useRef } from 'react'
import { formatScore } from '../../../domain/vote'
import { gsap } from '../motion'
import { createScorePixels } from '../score-pixels'

const SCORES = Array.from({ length: 19 }, (_, i) => 1 + i / 2)
const WHOLE = SCORES.filter(Number.isInteger)
const left = (score) => `${((score - 1) / 9) * 100}%`
const TAP = 4 // px que hay que mover el dedo para que cuente como arrastrar

/**
 * Barra de la nota (docs/SPEC.md §6), de 1 a 10 en medios puntos. Toda la zona, desde «Tu nota» hasta los números,
 * mueve la nota: se toca o se arrastra desde cualquier punto y la tarjeta no se mueve (`data-clickable` se lo dice a
 * Draggable). Debajo hay un control nativo, para el teclado y el lector de pantalla.
 * La nota no cambia hasta que el dedo se mueve en horizontal o se levanta: así un scroll no pone nota.
 */
export default function ScoreBar({ score, onChange }) {
  const zone = useRef(null)
  const rail = useRef(null)
  const track = useRef(null)
  const overlay = useRef(null)
  const grip = useRef(null)
  const pixels = useRef(null)
  const press = useRef(null) // dedo que manda: { id, x, y, dragging }

  useEffect(() => {
    const el = grip.current
    pixels.current = createScorePixels(track.current, overlay.current)
    return () => {
      pixels.current.destroy()
      gsap.killTweensOf([el, ...el.children])
    }
  }, [])

  // Arrastrar la nota no es un scroll: si no, Chrome le da inercia y se come el toque siguiente en «Aceptar».
  // Va aparte porque React registra touchmove como pasivo, y así no se puede cancelar.
  useEffect(() => {
    const el = zone.current
    const keepTouch = (e) => press.current?.dragging && e.cancelable && e.preventDefault()
    el.addEventListener('touchmove', keepTouch, { passive: false })
    return () => el.removeEventListener('touchmove', keepTouch)
  }, [])

  useLayoutEffect(() => {
    if (score === null || !pixels.current?.setScore(score)) return
    // El 10: tres ondas y un bote del tirador.
    const [knob, ...rings] = grip.current.children
    gsap.fromTo(
      rings,
      { opacity: 1, scaleX: 1, scaleY: 1 },
      { opacity: 0, scaleX: 3.4, scaleY: 1.9, duration: 0.9, stagger: 0.09, ease: 'power3.out', overwrite: true },
    )
    gsap.fromTo(knob, { scale: 0.82 }, { scale: 1, duration: 0.55, ease: 'back.out(4)', overwrite: true })
  }, [score])

  function moveTo(clientX) {
    const box = rail.current.getBoundingClientRect()
    const raw = 1 + ((clientX - box.left) / box.width) * 9
    const next = gsap.utils.clamp(1, 10, Math.round(raw * 2) / 2)
    if (next !== score) onChange(next)
  }

  function down(e) {
    if (e.button > 0 || press.current) return
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false }
    e.currentTarget.setPointerCapture(e.pointerId)
    pixels.current.setHeld(true)
  }

  function move(e) {
    const p = press.current
    if (p?.id !== e.pointerId) return
    const dx = Math.abs(e.clientX - p.x)
    p.dragging ||= dx >= TAP && dx > Math.abs(e.clientY - p.y)
    if (!p.dragging) return
    moveTo(e.clientX)
  }

  function release(e) {
    if (press.current?.id !== e.pointerId) return
    if (e.type === 'pointerup') moveTo(e.clientX)
    press.current = null
    pixels.current.setHeld(false)
  }

  const empty = score === null
  return (
    <div
      ref={zone}
      data-clickable="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      className="group relative cursor-grab touch-pan-y rounded-lg px-4 pt-3 pb-2 outline-focus select-none active:cursor-grabbing has-focus-visible:outline-2 has-focus-visible:-outline-offset-2"
    >
      <label htmlFor="vote-score" className="type-small font-semibold text-text-muted">
        Tu nota
      </label>
      <input
        id="vote-score"
        type="range"
        min="1"
        max="10"
        step="0.5"
        value={score ?? 5.5}
        aria-valuetext={empty ? 'sin nota' : formatScore(score)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="pointer-events-none absolute inset-0 size-full opacity-0"
      />

      {/* La cifra rueda: una columna con todas las notas que sube o baja. Lo que se lee es aria-valuetext. */}
      <div aria-hidden="true" className="-mt-2 mb-2 h-16 overflow-hidden text-center">
        <div
          className="duration-300 ease-out motion-safe:transition-transform"
          style={{ transform: `translateY(${empty ? 0 : -(SCORES.indexOf(score) + 1) * 4.75}rem)` }}
        >
          {[null, ...SCORES].map((value) => (
            <span
              key={value}
              className={`block h-19 type-display text-[4rem] leading-16 tabular-nums ${value === 10 ? 'text-accent-text' : value === null ? 'text-text-muted' : ''}`}
            >
              {formatScore(value)}
            </span>
          ))}
        </div>
      </div>

      <div aria-hidden="true" className="relative h-13">
        <canvas ref={track} className="absolute inset-0 size-full rounded-lg bg-line stroke-text text-accent-text" />
        <div className="absolute inset-0 mx-4">
          {SCORES.map((value) => (
            <span
              key={value}
              style={{ left: left(value) }}
              className={`absolute top-1/2 -translate-1/2 rounded-full bg-text ${Number.isInteger(value) ? 'size-1.5' : 'size-1'} ${!empty && value <= score ? '' : 'opacity-30'}`}
            />
          ))}
        </div>
        <canvas
          ref={overlay}
          className="pointer-events-none absolute -inset-x-4 -inset-y-15 h-[calc(100%+7.5rem)] w-[calc(100%+2rem)]"
        />
        <div ref={rail} className="absolute inset-0 mx-4">
          <div ref={grip} style={{ left: left(score ?? 5.5) }} className="absolute -inset-y-1 -ml-4 w-8">
            <span
              className={`absolute inset-0 rounded-lg ${empty ? 'bg-border' : 'bg-text'} ${score === 10 ? 'shadow-[0_0_18px_4px_var(--color-accent)]' : ''}`}
            />
            {[1, 2, 3].map((ring) => (
              <span key={ring} className="absolute inset-0 rounded-lg border-2 border-accent-text opacity-0" />
            ))}
          </div>
        </div>
      </div>

      <div aria-hidden="true" className="relative mx-4 mt-2 h-5 type-small font-semibold">
        {WHOLE.map((value) => (
          <span
            key={value}
            style={{ left: left(value) }}
            className={`absolute -translate-x-1/2 ${value === score ? '' : 'text-text-muted'}`}
          >
            {value}
          </span>
        ))}
      </div>
    </div>
  )
}
