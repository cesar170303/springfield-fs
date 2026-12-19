import { useEffect, useId, useRef, useState } from 'react'
import { ratingBand } from '../../../domain/player'
import { ratingChart } from '../chart'
import { formatStat } from '../format'
import { useWidth } from '../use-width'

const HEIGHT = 226
const NAME = 'Gráfica de la valoración: la nota de cada partido y la media del jugador'

// Color de cada tramo de la nota. En los números, el azul claro: el texto azul pequeño va siempre en `accent-text`.
const COLORS = {
  excellent: { bar: 'fill-accent', text: 'fill-accent-text' },
  good: { bar: 'fill-win', text: 'fill-win' },
  fair: { bar: 'fill-card-yellow', text: 'fill-card-yellow' },
  poor: { bar: 'fill-orange', text: 'fill-orange' },
  bad: { bar: 'fill-danger', text: 'fill-danger' },
}

/**
 * Gráfica de la ficha (docs/SPEC.md §7): una barra por partido, del color de su nota. Al pasar el ratón o al tocar, los
 * datos del partido; para quien no pueda verla, la misma información en una tabla.
 * @param {{ timeline: import('../../../application/ports/player').RatingPoint[], competitionFiltered?: boolean }} props
 */
export default function RatingChart({ timeline, competitionFiltered = false }) {
  const id = useId()
  const [measure, width] = useWidth(328)
  const [asTable, setAsTable] = useState(false)

  return (
    <section data-reveal aria-labelledby={id}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="type-display text-[2rem] leading-none md:text-[2.5rem]">
          Partido a partido
        </h2>
        {timeline.length > 0 && (
          <button type="button" onClick={() => setAsTable(!asTable)} className="min-h-11 type-small text-accent-text">
            {asTable ? 'Ver como gráfica' : 'Ver como tabla'}
          </button>
        )}
      </div>

      {timeline.length === 0 ? (
        <p className="mt-2 type-small text-text-muted">Todavía no hay partidos con la votación cerrada.</p>
      ) : (
        <>
          <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 type-label text-text-muted">
            <span className="flex items-center gap-1.5">
              {!asTable && (
                <svg aria-hidden="true" width="20" height="8">
                  <AverageLine width="20" y="4" />
                </svg>
              )}
              Su media: {formatStat(timeline.at(-1).cumulativeAvg, 1)}
            </span>
            {competitionFiltered && <span>Incluye todas las competiciones.</span>}
          </p>
          <div ref={measure}>
            {asTable ? <RatingTable timeline={timeline} /> : <BarChart timeline={timeline} width={width} />}
          </div>
        </>
      )}
    </section>
  )
}

function BarChart({ timeline, width }) {
  const chart = ratingChart(timeline, { width, height: HEIGHT })
  const [active, setActive] = useState(null) // partido con los datos a la vista
  const area = useRef(null)
  const touch = useRef(null) // último gesto, si es de un dedo: la barra que tocó y el partido que estaba a la vista

  const barAt = (event) => chart.nearest(event.clientX - area.current.getBoundingClientRect().left)

  function press(event) {
    touch.current = event.pointerType === 'touch' ? { bar: barAt(event), shown: active } : null
  }

  function move(event) {
    const i = barAt(event)
    if (event.pointerType === 'touch' && touch.current) {
      if (i === touch.current.bar) return // aún no se sabe si es un toque o si está desplazando la página
      touch.current.bar = null // arrastra por la gráfica
    }
    setActive(i)
  }

  // Un toque deja los datos a la vista y otro en la misma barra los quita. Se mira en `click` porque el navegador no lo
  // lanza si el dedo solo desplazaba o frenaba la página. Con ratón o lápiz ya se ven al pasar.
  function tap(event) {
    if (!touch.current) return
    const i = barAt(event)
    setActive(i === touch.current.shown ? null : i)
  }

  // Tocar fuera de la gráfica también los quita.
  useEffect(() => {
    if (active === null) return
    const close = (event) => area.current.contains(event.target) || setActive(null)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [active])

  return (
    <div
      ref={area}
      data-testid="chart-area"
      className="relative touch-pan-y select-none"
      onPointerDown={press}
      onPointerMove={move}
      onClick={tap}
      onPointerLeave={(event) => event.pointerType !== 'touch' && setActive(null)}
      onPointerCancel={() => setActive(null)}
    >
      <svg width={width} height={HEIGHT} role="img" aria-label={NAME} className="block overflow-visible">
        <g data-fade>
          <AverageLine width={chart.right} y={chart.average} />
        </g>
        {chart.bars.map((bar, i) => (
          <Bar key={bar.matchId} bar={bar} dimmed={active !== null && active !== i} />
        ))}
        <g data-fade textAnchor="end">
          {chart.scale.map(({ band, from, top, bottom }) => (
            <g key={band}>
              <rect x={chart.right + 4} y={top} width="5" height={bottom - top} className={COLORS[band].bar} />
              {from > 0 && (
                <text
                  x={width}
                  y={bottom}
                  dy="0.35em"
                  className={`type-label text-[12px] font-bold font-stretch-condensed ${COLORS[band].text}`}
                >
                  {from}
                </text>
              )}
            </g>
          ))}
        </g>
      </svg>
      {active !== null && <Tooltip bar={chart.bars[active]} barWidth={chart.barWidth} width={width} />}
    </div>
  )
}

const AverageLine = ({ width, y }) => (
  <line x2={width} y1={y} y2={y} className="stroke-text" strokeWidth="1.5" strokeDasharray="4 3" />
)

/** Una barra con su jornada arriba («Copa» sobre «J2») y su nota debajo, si caben. */
function Bar({ bar, dimmed }) {
  const color = COLORS[ratingBand(bar.rating)]
  const [round, competition] = bar.label.split(' ').reverse()
  // En píxeles, como las posiciones: si creciera solo la letra, los textos se pisarían.
  const small = 'type-label text-[11px] font-stretch-condensed tracking-normal fill-text-muted'
  return (
    <g textAnchor="middle">
      <path data-bar d={bar.path} className={`${color.bar} ${dimmed ? 'opacity-40' : ''}`} />
      {/* El grupo está siempre: la animación lo busca antes de saber el ancho real y qué textos caben. */}
      <g data-fade>
        {bar.showLabel && (
          <>
            {/* Cuatro letras de la competición («Copa», «Amis»): así caben dos seguidas. */}
            {competition && (
              <text x={bar.x} y="12" className={small}>
                {competition.slice(0, 4)}
              </text>
            )}
            <text x={bar.x} y="26" className={small}>
              {round}
            </text>
            <text x={bar.x} y={HEIGHT - 6} className={`type-name text-[16px] ${color.text}`}>
              {formatStat(bar.rating, 1)}
            </text>
          </>
        )}
      </g>
    </g>
  )
}

/** Datos del partido señalado, al lado de su barra: hacia donde hay más sitio, así nunca se sale de la gráfica. */
function Tooltip({ bar, barWidth, width }) {
  const gap = barWidth / 2 + 8
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute top-10 z-10 rounded-xl border border-line bg-surface/95 px-2.5 py-2 type-label shadow-lg backdrop-blur-md"
      style={bar.x < width / 2 ? { left: bar.x + gap } : { right: width - bar.x + gap }}
    >
      <p className="mb-1 line-clamp-2 text-text-muted">
        {bar.label} · vs. {bar.opponent}
      </p>
      <TipRow label="Nota" value={bar.rating} />
      <TipRow label="Media acumulada" value={bar.cumulativeAvg} />
      <TipRow label="Equipo" value={bar.teamAvg} />
    </div>
  )
}

function TipRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-text-muted">{label}</span>
      <b className="type-name text-base">{formatStat(value, 1)}</b>
    </div>
  )
}

function RatingTable({ timeline }) {
  const num = 'px-1 text-right tabular-nums'
  return (
    <table className="w-full type-small">
      <caption className="sr-only">Valoración partido a partido</caption>
      <thead className="type-label text-text-muted">
        <tr>
          <th className="py-2 text-left font-medium">Partido</th>
          <th className="text-left font-medium">Rival</th>
          <th className={`${num} font-medium`}>Nota</th>
          <th className={`${num} font-medium`}>Media acum.</th>
          <th className={`${num} font-medium`}>Equipo</th>
        </tr>
      </thead>
      <tbody>
        {timeline.map((p) => (
          <tr key={p.matchId} className="border-t border-line">
            <th scope="row" className="py-2 pr-2 text-left font-normal">
              {p.label}
            </th>
            <td>{p.opponent}</td>
            <td className={num}>{formatStat(p.rating, 1)}</td>
            <td className={num}>{formatStat(p.cumulativeAvg, 1)}</td>
            <td className={num}>{formatStat(p.teamAvg, 1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
