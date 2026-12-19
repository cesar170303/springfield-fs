// Geometría de la gráfica de la ficha (docs/SPEC.md §7): dónde va cada barra, la media y la escala, en píxeles.
// Sin librería de gráficas (decidido el 2026-11-22): SVG a mano.
import { RATING_BANDS } from '../../domain/player'

const PAD = { top: 38, right: 24, bottom: 26 } // arriba, la jornada; a la derecha, la escala; abajo, la nota
const MAX_BAR = 48
const RADIUS = 4
const MIN_LABEL_GAP = 24 // px entre etiquetas: «Copa» y «10,0» caben

const round = (v) => Math.round(v * 100) / 100

/** Contorno de una barra: base recta y esquinas redondeadas solo arriba. */
function column(left, top, width, bottom) {
  const r = Math.min(RADIUS, width / 2)
  const [x0, x1, x2, x3] = [left, left + r, left + width - r, left + width].map(round)
  const y = round(top + r)
  return `M${x0},${bottom}V${y}Q${x0},${top} ${x1},${top}H${x2}Q${x3},${top} ${x3},${y}V${bottom}Z`
}

/**
 * Todo lo que dibuja la gráfica para un ancho y un alto, con la escala entera de 0 a 10: una barra por partido (con su
 * etiqueta, si cabe), la altura de la media del jugador, los tramos de la escala de colores y `nearest(x)`, el partido
 * que hay en una posición horizontal.
 * @param {import('../../application/ports/player').RatingPoint[]} timeline al menos un partido
 */
export function ratingChart(timeline, { width, height }) {
  const [right, bottom] = [width - PAD.right, height - PAD.bottom]
  const n = timeline.length
  const slot = right / n
  const barWidth = Math.min(MAX_BAR, slot * 0.66)
  const y = (v) => round(bottom - (v / 10) * (bottom - PAD.top))
  // Con muchos partidos, una etiqueta cada `every`, contando desde el último (el más reciente siempre la lleva).
  const every = Math.ceil(MIN_LABEL_GAP / slot)

  return {
    right,
    bars: timeline.map((p, i) => {
      const x = slot * (i + 0.5)
      return {
        ...p,
        x: round(x),
        path: column(x - barWidth / 2, y(p.rating), barWidth, bottom),
        showLabel: (n - 1 - i) % every === 0,
      }
    }),
    barWidth,
    average: y(timeline.at(-1).cumulativeAvg),
    scale: RATING_BANDS.map(({ band, from }, i) => ({
      band,
      from,
      top: y(RATING_BANDS[i - 1]?.from ?? 10),
      bottom: y(from),
    })),
    nearest: (px) => Math.max(0, Math.min(n - 1, Math.floor(px / slot))),
  }
}
