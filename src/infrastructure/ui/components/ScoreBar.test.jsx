import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { gsap } from 'gsap'
import ScoreBar from './ScoreBar'

// jsdom no mide: el carril ocupa de x=100 a x=280, así que cada punto son 20 px (el 1 en 100, el 10 en 280).
const xOf = (score) => 100 + (score - 1) * 20

function Bar({ onChange }) {
  const [score, setScore] = useState(null)
  return (
    <ScoreBar
      score={score}
      onChange={(value) => {
        onChange(value)
        setScore(value)
      }}
    />
  )
}

function setup() {
  const onChange = vi.fn()
  const view = render(<Bar onChange={onChange} />)
  const input = screen.getByLabelText('Tu nota')
  // «Tu nota» es lo más alto de la zona, lejos de la barra: los toques empiezan ahí a propósito.
  return { ...view, onChange, input, edge: screen.getByText('Tu nota') }
}

function drag(el, from, to) {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: xOf(from) })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: xOf(to) })
  fireEvent.pointerUp(el, { pointerId: 1, clientX: xOf(to) })
}

function allowMotion() {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: query.includes('no-preference'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 100, width: 180 })
  Element.prototype.setPointerCapture = vi.fn() // jsdom no lo trae
})
afterEach(() => {
  delete Element.prototype.setPointerCapture
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ScoreBar', () => {
  it('empieza sin nota y al tocar cualquier punto de la zona pone la de ese sitio', () => {
    const { input, edge } = setup()
    expect(input).toHaveAttribute('aria-valuetext', 'sin nota')

    drag(edge, 3, 3)

    expect(input).toHaveAttribute('aria-valuetext', '3')
  })

  it('arrastrar de 3 a 4 cambia la nota, aunque el dedo empiece fuera de la barra', () => {
    const { input, edge } = setup()
    drag(edge, 3, 3)
    drag(edge, 3, 4)

    expect(input).toHaveAttribute('aria-valuetext', '4')
  })

  it('Draggable no arrastra la tarjeta desde ningún punto de la zona', () => {
    const { edge } = setup()
    // Con dragClickables: false, Draggable ignora lo que está dentro de data-clickable="true".
    expect(edge.closest('[data-clickable="true"]')).toContainElement(
      screen.getByText('10', { selector: '.type-small *' }),
    )
  })

  it('va de medio en medio punto y no se sale de 1 a 10', () => {
    const { onChange, edge } = setup()
    for (const to of [7.4, -5, 30]) drag(edge, 5, to)

    expect(onChange.mock.calls.flat()).toEqual([7.5, 1, 10])
  })

  it('si el gesto acaba siendo un scroll de la página, la nota no cambia', () => {
    const { onChange, edge } = setup()
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: xOf(3) })
    fireEvent.pointerCancel(edge, { pointerId: 1 })
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: xOf(8) })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('un scroll algo inclinado tampoco la cambia', () => {
    const { onChange, edge } = setup()
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: xOf(3), clientY: 300 })
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: xOf(4), clientY: 260 })
    fireEvent.pointerCancel(edge, { pointerId: 1 })

    expect(onChange).not.toHaveBeenCalled()
  })

  // Si el navegador toma el arrastre por un scroll con inercia, Chrome ignora el toque siguiente en «Aceptar».
  it('mientras se arrastra la nota, el navegador no hace scroll; con el dedo en vertical, sí', () => {
    const { edge } = setup()
    const scrolls = () => fireEvent.touchMove(edge) // false si se ha llamado a preventDefault
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: xOf(3), clientY: 300 })
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: xOf(3), clientY: 280 })
    expect(scrolls()).toBe(true)

    fireEvent.pointerMove(edge, { pointerId: 1, clientX: xOf(6), clientY: 280 })
    expect(scrolls()).toBe(false)
    fireEvent.pointerMove(edge, { pointerId: 1, clientX: xOf(3), clientY: 260 })
    expect(scrolls()).toBe(false) // ya se estaba arrastrando: sigue siendo de la barra

    fireEvent.pointerUp(edge, { pointerId: 1, clientX: xOf(3), clientY: 260 })
    expect(scrolls()).toBe(true)
  })

  it('un segundo dedo no mueve la nota', () => {
    const { onChange, edge } = setup()
    fireEvent.pointerDown(edge, { pointerId: 1, clientX: xOf(3) })
    fireEvent.pointerDown(edge, { pointerId: 2, clientX: xOf(9) })
    fireEvent.pointerMove(edge, { pointerId: 2, clientX: xOf(8) })
    fireEvent.pointerUp(edge, { pointerId: 2, clientX: xOf(8) })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('con «reducir movimiento» no anima nada, ni al llegar al 10', () => {
    const add = vi.spyOn(gsap.ticker, 'add')
    const fromTo = vi.spyOn(gsap, 'fromTo')
    const { edge } = setup()
    drag(edge, 9, 10)

    expect(add).not.toHaveBeenCalled()
    expect(fromTo).not.toHaveBeenCalled()
  })

  it('al llegar al 10 salta el efecto, y se para solo antes de 5 s (WCAG 2.2.2)', () => {
    allowMotion()
    const now = vi.spyOn(performance, 'now').mockReturnValue(0)
    const add = vi.spyOn(gsap.ticker, 'add')
    const remove = vi.spyOn(gsap.ticker, 'remove')
    const fromTo = vi.spyOn(gsap, 'fromTo')
    const { edge } = setup()
    const tick = add.mock.calls[0][0]
    now.mockReturnValue(4900)
    tick(4.9, 16)
    expect(remove).toHaveBeenCalledWith(tick)
    remove.mockClear()

    drag(edge, 5, 9.5)
    expect(fromTo).not.toHaveBeenCalled()
    drag(edge, 9.5, 10)
    expect(fromTo).toHaveBeenCalled() // las ondas del tirador
    remove.mockClear() // ticker.add llama por dentro a remove

    now.mockReturnValue(5000)
    tick(5, 16)
    expect(remove).not.toHaveBeenCalled()
    now.mockReturnValue(9800)
    tick(9.8, 16)
    expect(remove).toHaveBeenCalledWith(tick)
  })

  it('al desmontar deja de dibujar', () => {
    allowMotion()
    const add = vi.spyOn(gsap.ticker, 'add')
    const remove = vi.spyOn(gsap.ticker, 'remove')
    const { unmount } = setup()
    unmount()

    expect(remove).toHaveBeenCalledWith(add.mock.calls[0][0])
  })
})
