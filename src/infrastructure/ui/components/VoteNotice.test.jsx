import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import VoteNotice from './VoteNotice'

const NOW = new Date('2026-12-22T12:00:00Z')
const inMinutes = (n) => new Date(NOW.getTime() + n * 60_000)
const pass = (minutes) => act(() => vi.advanceTimersByTime(minutes * 60_000))

beforeEach(() => vi.useFakeTimers({ now: NOW }))
afterEach(() => vi.useRealTimers())

function setup(props) {
  const onClosed = vi.fn()
  const view = render(<VoteNotice pending={0} onClosed={onClosed} {...props} />, { wrapper: MemoryRouter })
  return { onClosed, container: view.container }
}

describe('VoteNotice', () => {
  it('con votos pendientes, dice cuántos y cuánto queda, y lleva a votar', () => {
    setup({ pending: 5, closesAt: inMinutes(53 * 60) })

    const link = screen.getByRole('link', { name: /Votación abierta/ })
    expect(link).toHaveAttribute('href', '/votar')
    expect(link).toHaveTextContent('Te faltan 5 compañeros')
    expect(link).toHaveTextContent('Quedan 2 días y 5 h')
  })

  it('con uno solo, en singular', () => {
    setup({ pending: 1, closesAt: inMinutes(60) })
    expect(screen.getByRole('link')).toHaveTextContent('Te falta 1 compañero')
  })

  it('a quien no tiene a nadie por votar le enseña el tiempo, sin enlace', () => {
    setup({ closesAt: inMinutes(53 * 60) })

    expect(screen.getByText('Votación abierta')).toBeInTheDocument()
    expect(screen.getByText('Quedan 2 días y 5 h')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByText(/Te falta/)).not.toBeInTheDocument()
  })

  it('el tiempo avanza solo y pasa a rojo al quedar menos de 24 h', () => {
    setup({ pending: 2, closesAt: inMinutes(24 * 60) })
    expect(screen.getByText('Queda 1 día')).not.toHaveClass('text-danger')

    pass(1)

    expect(screen.getByText('Quedan 23 h y 59 min')).toHaveClass('text-danger')
  })

  it('al cerrarse desaparece y avisa una sola vez', () => {
    const { onClosed, container } = setup({ pending: 2, closesAt: inMinutes(2) })
    expect(onClosed).not.toHaveBeenCalled()

    pass(5)

    expect(container).toBeEmptyDOMElement()
    expect(onClosed).toHaveBeenCalledTimes(1)
  })
})
