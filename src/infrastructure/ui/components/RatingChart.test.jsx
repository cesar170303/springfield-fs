import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RatingChart from './RatingChart'

const timeline = [
  { matchId: 1, label: 'J1', opponent: 'C.D. Mirador', rating: 8.2, cumulativeAvg: 8.2, teamAvg: 6.8 },
  { matchId: 2, label: 'Copa J1', opponent: 'Racing Soto', rating: 5.5, cumulativeAvg: 6.85, teamAvg: 7.2 },
  { matchId: 3, label: 'Amistoso J1', opponent: 'Los Rayos', rating: 3.5, cumulativeAvg: 6.1, teamAvg: 5 },
]

// En jsdom la gráfica mide 328 px: a cada uno de los tres partidos le tocan unos 101.
const over = (i, pointerType) => ({ pointerType, clientX: i * 101 + 50 })
const area = () => screen.getByTestId('chart-area')
const tooltip = () => screen.queryByRole('tooltip')
const tap = (i) => {
  fireEvent.pointerDown(area(), over(i, 'touch'))
  fireEvent.pointerMove(area(), over(i, 'touch')) // el dedo nunca está quieto del todo
  fireEvent.pointerLeave(area(), { pointerType: 'touch' }) // al levantarlo
  fireEvent.click(area(), over(i, 'touch'))
}

describe('RatingChart', () => {
  it('una barra por partido, del color de su nota, con la jornada arriba y la nota debajo', () => {
    const { container } = render(<RatingChart timeline={timeline} />)

    const bars = container.querySelectorAll('[data-bar]')
    expect(bars).toHaveLength(3)
    expect(bars[0]).toHaveClass('fill-accent')
    expect(bars[1]).toHaveClass('fill-card-yellow')
    expect(bars[2]).toHaveClass('fill-danger')
    expect(screen.getAllByText('J1')).toHaveLength(3)
    expect(screen.getByText('Copa')).toBeInTheDocument()
    for (const rating of ['8,2', '5,5', '3,5']) expect(screen.getByText(rating)).toBeInTheDocument()
  })

  it('dice la media del jugador, la que marca la línea discontinua', () => {
    render(<RatingChart timeline={timeline} />)

    // 6,1 no es la media de las tres notas: se pinta la que da la RPC, sin recalcularla.
    expect(screen.getByText('Su media: 6,1')).toBeInTheDocument()
    expect(area().querySelector('line')).toHaveAttribute('y1', '101.18')
  })

  it('con el ratón, los datos del partido salen al pasar por su barra y se van al salir', () => {
    render(<RatingChart timeline={timeline} />)

    fireEvent.pointerMove(area(), over(1, 'mouse'))
    expect(tooltip()).toHaveTextContent('Copa J1 · vs. Racing Soto')
    expect(tooltip()).toHaveTextContent(/Nota\s*5,5/)
    expect(tooltip()).toHaveTextContent(/Media acumulada\s*6,9/)
    expect(tooltip()).toHaveTextContent(/Equipo\s*7,2/)

    fireEvent.pointerLeave(area(), { pointerType: 'mouse' })
    expect(tooltip()).not.toBeInTheDocument()

    fireEvent.pointerMove(area(), over(1, 'mouse')) // volver a la misma barra los enseña otra vez
    expect(tooltip()).toBeInTheDocument()
  })

  it('un toque deja a la vista los datos del partido, y otro en la misma barra los quita', () => {
    render(<RatingChart timeline={timeline} />)

    tap(0)
    expect(tooltip()).toHaveTextContent('J1 · vs. C.D. Mirador')
    tap(1)
    expect(tooltip()).toHaveTextContent('Copa J1 · vs. Racing Soto')
    tap(1)
    expect(tooltip()).not.toBeInTheDocument()
  })

  it('al arrastrar el dedo, los datos son los del partido que va tocando', () => {
    render(<RatingChart timeline={timeline} />)

    fireEvent.pointerDown(area(), over(0, 'touch'))
    fireEvent.pointerMove(area(), over(2, 'touch'))

    expect(tooltip()).toHaveTextContent('Amistoso J1 · vs. Los Rayos')
    fireEvent.click(area(), over(2, 'touch')) // un toque que resbala de barra también los deja
    expect(tooltip()).toBeInTheDocument()
  })

  it('apoyar el dedo para frenar el desplazamiento (sin click) no enseña nada', () => {
    render(<RatingChart timeline={timeline} />)

    fireEvent.pointerDown(area(), over(0, 'touch'))
    fireEvent.pointerLeave(area(), { pointerType: 'touch' })

    expect(tooltip()).not.toBeInTheDocument()
  })

  it('tocar fuera de la gráfica quita los datos', () => {
    render(<RatingChart timeline={timeline} />)
    tap(0)

    fireEvent.pointerDown(document.body, { pointerType: 'touch' })

    expect(tooltip()).not.toBeInTheDocument()
  })

  it('tras poner y quitar los datos con el dedo, el ratón los enseña; el clic y el lápiz no los quitan', () => {
    render(<RatingChart timeline={timeline} />)
    tap(0)
    tap(0)

    for (const type of ['mouse', 'pen']) {
      fireEvent.pointerMove(area(), over(0, type))
      fireEvent.pointerDown(area(), over(0, type))
      fireEvent.click(area(), over(0, type))
      expect(tooltip()).toBeInTheDocument()
      fireEvent.pointerLeave(area(), { pointerType: type })
      expect(tooltip()).not.toBeInTheDocument()
    }
  })

  it('al señalar un partido se atenúan las demás barras, pero no sus textos', () => {
    const { container } = render(<RatingChart timeline={timeline} />)
    fireEvent.pointerMove(area(), over(0, 'mouse'))

    expect(container.querySelectorAll('[data-bar]')[1]).toHaveClass('opacity-40')
    expect(screen.getByText('3,5').closest('.opacity-40')).toBeNull()
  })

  it('cada tramo de nota tiene su color, y la jornada va por encima de la nota', () => {
    const ratings = [8.2, 6.5, 5.5, 4.5, 3.5]
    const { container } = render(
      <RatingChart
        timeline={ratings.map((rating, i) => ({ ...timeline[0], matchId: i, label: `J${i + 1}`, rating }))}
      />,
    )

    const classes = ['fill-accent', 'fill-win', 'fill-card-yellow', 'fill-orange', 'fill-danger']
    container.querySelectorAll('[data-bar]').forEach((bar, i) => expect(bar).toHaveClass(classes[i]))
    const y = (text) => Number(screen.getByText(text).getAttribute('y'))
    expect(y('J1')).toBeLessThan(y('8,2'))
  })

  it('con muchos partidos, solo llevan texto las barras en las que cabe', () => {
    render(<RatingChart timeline={Array.from({ length: 25 }, (_, i) => ({ ...timeline[0], matchId: i }))} />)

    expect(screen.getAllByText('8,2')).toHaveLength(13)
  })

  it('si el dedo estaba desplazando la página, no deja datos a la vista', () => {
    render(<RatingChart timeline={timeline} />)

    fireEvent.pointerDown(area(), over(0, 'touch'))
    fireEvent.pointerCancel(area(), { pointerType: 'touch' }) // el navegador se queda con el gesto

    expect(tooltip()).not.toBeInTheDocument()
  })

  it('al volver de la tabla, la gráfica sale sin ningún partido señalado', async () => {
    render(<RatingChart timeline={timeline} />)
    tap(0)

    await userEvent.click(screen.getByRole('button', { name: 'Ver como tabla' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ver como gráfica' }))

    expect(area()).toBeInTheDocument()
    expect(tooltip()).not.toBeInTheDocument()
  })

  it('con un filtro de competición, avisa de que las cuenta todas, también en la tabla', async () => {
    render(<RatingChart timeline={timeline} competitionFiltered />)
    expect(screen.getByText('Incluye todas las competiciones.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Ver como tabla' }))

    expect(screen.getByText('Incluye todas las competiciones.')).toBeInTheDocument()
  })
})
