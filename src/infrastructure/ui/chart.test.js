import { describe, expect, it } from 'vitest'
import { ratingChart } from './chart'

const point = (rating, cumulativeAvg = rating) => ({
  matchId: rating,
  label: 'J1',
  opponent: 'Rival',
  rating,
  cumulativeAvg,
  teamAvg: rating,
})
const many = (n) => Array.from({ length: n }, () => point(7))
// Quedan 304 px de ancho para las barras (a la derecha va la escala) y 162 px de alto, de 38 a 200, para 10 puntos.
const size = { width: 328, height: 226 }

describe('ratingChart', () => {
  it('reparte las barras a lo ancho y da a cada una la altura de su nota, con la escala entera de 0 a 10', () => {
    const { bars } = ratingChart([point(10), point(5)], size)

    expect(bars.map((b) => b.x)).toEqual([76, 228])
    expect(bars[0].path).toContain(',38 ') // el 10 llega arriba del todo
    expect(bars[1].path).toContain(',119 ') // el 5, a la mitad
  })

  it('cada barra sube desde la base, con las esquinas redondeadas solo arriba', () => {
    const [bar] = ratingChart([point(5)], size).bars

    // 48 px de ancho como mucho, centrada en 152: de 128 a 176.
    expect(bar.path).toBe('M128,200V123Q128,119 132,119H172Q176,119 176,123V200Z')
  })

  it('con muchos partidos, las barras se estrechan para caber sin tocarse', () => {
    const edges = ratingChart(many(40), size).bars.map((b) => [
      Number(b.path.match(/^M([\d.]+)/)[1]),
      Number(b.path.match(/ ([\d.]+),[\d.]+V[\d.]+Z$/)[1]),
    ])

    expect(edges[0][0]).toBeGreaterThanOrEqual(0)
    expect(edges.at(-1)[1]).toBeLessThanOrEqual(304)
    for (let i = 1; i < edges.length; i++) expect(edges[i][0] - edges[i - 1][1]).toBeGreaterThan(2)
  })

  it('pone etiqueta a todas las barras si caben; si no, solo a algunas, y siempre a la última', () => {
    expect(ratingChart(many(12), size).bars.every((b) => b.showLabel)).toBe(true)

    const { bars } = ratingChart(many(20), size)
    const labelled = bars.filter((b) => b.showLabel)
    expect(labelled).toHaveLength(10)
    expect(labelled[1].x - labelled[0].x).toBeGreaterThanOrEqual(24)
    expect(bars.at(-1).showLabel).toBe(true)
  })

  it('la media del jugador va a la altura de la última media acumulada', () => {
    expect(ratingChart([point(8, 8), point(2, 7)], size).average).toBe(86.6)
  })

  it('la escala de colores va de 10 a 0, con un tramo detrás de otro', () => {
    const { scale } = ratingChart([point(7)], size)

    expect(scale.map((s) => s.band)).toEqual(['excellent', 'good', 'fair', 'poor', 'bad'])
    expect(scale.map((s) => s.top)).toEqual([38, 70.4, 102.8, 119, 135.2])
    expect(scale.map((s) => s.bottom)).toEqual([70.4, 102.8, 119, 135.2, 200])
  })

  it('dice qué partido hay en una posición horizontal, también fuera de los bordes', () => {
    const { nearest } = ratingChart(many(3), size)

    expect([-5, 0, 100].map((x) => nearest(x))).toEqual([0, 0, 0])
    expect([102, 200].map((x) => nearest(x))).toEqual([1, 1])
    expect([203, 328, 9999].map((x) => nearest(x))).toEqual([2, 2, 2])
  })
})
