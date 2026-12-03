import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PushToggle from './PushToggle'
import { UseCasesContext } from '../use-cases-context'

function renderToggle(state, overrides = {}) {
  const useCases = {
    getPushState: vi.fn().mockResolvedValue(state),
    enablePush: vi.fn().mockResolvedValue({ support: 'ready', enabled: true }),
    disablePush: vi.fn().mockResolvedValue({ support: 'ready', enabled: false }),
    ...overrides,
  }
  render(
    <UseCasesContext.Provider value={useCases}>
      <PushToggle />
    </UseCasesContext.Provider>,
  )
  return useCases
}

describe('PushToggle', () => {
  it('apagados: al pulsar la campana los activa y lo dice', async () => {
    const useCases = renderToggle({ support: 'ready', enabled: false })
    const button = await screen.findByRole('button', { name: 'Avisos' })
    expect(button).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(button)

    expect(useCases.enablePush).toHaveBeenCalled()
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Te avisaremos cuando haya votación y del MVP.')
  })

  it('el mensaje se va solo a los 5 s, para no tapar la pantalla', async () => {
    renderToggle({ support: 'ready', enabled: false })
    await userEvent.click(await screen.findByRole('button', { name: 'Avisos' }))
    expect(screen.getByRole('status')).toHaveTextContent('Te avisaremos')

    await waitFor(() => expect(screen.getByRole('status')).toBeEmptyDOMElement(), { timeout: 6000 })
  }, 8000)

  it('encendidos: al pulsar los desactiva', async () => {
    const useCases = renderToggle({ support: 'ready', enabled: true })
    const button = await screen.findByRole('button', { name: 'Avisos' })

    await userEvent.click(button)

    expect(useCases.disablePush).toHaveBeenCalled()
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('status')).toHaveTextContent('Avisos desactivados en este dispositivo.')
  })

  it('si el usuario no da permiso, explica cómo cambiarlo', async () => {
    renderToggle(
      { support: 'ready', enabled: false },
      { enablePush: vi.fn().mockResolvedValue({ support: 'denied', enabled: false }) },
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Avisos' }))

    expect(screen.getByRole('status')).toHaveTextContent('ajustes del navegador')
  })

  it('si falla, enseña el error y sigue como estaba', async () => {
    renderToggle(
      { support: 'ready', enabled: false },
      { enablePush: vi.fn().mockRejectedValue(new Error('No se han podido activar los avisos. Inténtalo de nuevo.')) },
    )
    const button = await screen.findByRole('button', { name: 'Avisos' })

    await userEvent.click(button)

    expect(screen.getByRole('alert')).toHaveTextContent('No se han podido activar los avisos.')
    expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  it('mientras guarda, el botón no repite la petición', async () => {
    let finish
    const useCases = renderToggle(
      { support: 'ready', enabled: false },
      { enablePush: vi.fn(() => new Promise((resolve) => (finish = resolve))) },
    )
    const button = await screen.findByRole('button', { name: 'Avisos' })

    await userEvent.click(button)
    await userEvent.click(button)

    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(useCases.enablePush).toHaveBeenCalledTimes(1)
    finish({ support: 'ready', enabled: true })
    expect(await screen.findByRole('status')).toBeInTheDocument()
  })

  it('en iPhone sin instalar, la campana explica cómo añadir la app a la pantalla de inicio', async () => {
    const useCases = renderToggle({ support: 'install-first', enabled: false })
    const button = await screen.findByRole('button', { name: 'Avisos' })
    expect(button).not.toHaveAttribute('aria-pressed')

    await userEvent.click(button)

    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/Añadir a pantalla de inicio/)).toBeInTheDocument()
    expect(useCases.enablePush).not.toHaveBeenCalled()
  })

  it('bloqueados en el navegador, la campana explica cómo reactivarlos', async () => {
    renderToggle({ support: 'denied', enabled: false })

    await userEvent.click(await screen.findByRole('button', { name: 'Avisos' }))

    expect(screen.getByText(/ajustes del navegador/)).toBeInTheDocument()
  })

  it('en un navegador sin Web Push no aparece', async () => {
    const useCases = renderToggle({ support: 'unsupported', enabled: false })

    await vi.waitFor(() => expect(useCases.getPushState).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Avisos' })).not.toBeInTheDocument()
  })
})
