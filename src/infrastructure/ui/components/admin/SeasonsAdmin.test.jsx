import { describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SeasonsAdmin from './SeasonsAdmin'
import { UseCasesContext } from '../../use-cases-context'

const SEASONS = [
  { id: 2, name: '2026/27', startDate: '2026-09-01', endDate: '2027-06-30', isCurrent: true },
  { id: 1, name: '2025/26', startDate: '2025-09-01', endDate: '2026-06-30', isCurrent: false },
]

function renderScreen(overrides = {}) {
  const useCases = {
    listSeasons: vi.fn().mockResolvedValue(SEASONS),
    saveSeason: vi.fn().mockResolvedValue(),
    setCurrentSeason: vi.fn().mockResolvedValue(),
    ...overrides,
  }
  render(
    <UseCasesContext.Provider value={useCases}>
      <SeasonsAdmin />
    </UseCasesContext.Provider>,
  )
  return useCases
}

const row = async (name) => (await screen.findByText(name)).closest('li')

async function fillForm({ name, startDate, endDate }) {
  for (const [label, value] of [
    ['Nombre', name],
    ['Inicio', startDate],
    ['Fin', endDate],
  ]) {
    const field = screen.getByLabelText(label)
    await userEvent.clear(field)
    if (value) await userEvent.type(field, value)
  }
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
}

describe('SeasonsAdmin', () => {
  it('lista las temporadas con sus fechas y dice cuál es la actual', async () => {
    renderScreen()

    const current = await row('2026/27')
    expect(current).toHaveTextContent('1 sept 2026 – 30 jun 2027')
    expect(within(current).getByText('Actual')).toBeInTheDocument()
    expect(within(current).queryByRole('button', { name: 'Marcar como actual: 2026/27' })).not.toBeInTheDocument()
    expect(within(await row('2025/26')).queryByText('Actual')).not.toBeInTheDocument()
  })

  it('el nombre no pasa del límite de la base de datos', async () => {
    renderScreen()

    await userEvent.click(await screen.findByRole('button', { name: 'Nueva temporada' }))
    expect(screen.getByLabelText('Nombre')).toHaveAttribute('maxlength', '20')
  })

  it('un nombre solo con espacios no se envía y se explica', async () => {
    const useCases = renderScreen()

    await userEvent.click(await screen.findByRole('button', { name: 'Nueva temporada' }))
    await fillForm({ name: '   ', startDate: '2027-09-01', endDate: '2028-06-30' })
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El nombre de la temporada tiene que tener entre 1 y 20 caracteres.',
    )
    expect(useCases.saveSeason).not.toHaveBeenCalled()
  })

  it('crea una temporada, lo confirma y vuelve a cargar la lista', async () => {
    const useCases = renderScreen()

    await userEvent.click(await screen.findByRole('button', { name: 'Nueva temporada' }))
    await fillForm({ name: '2027/28', startDate: '2027-09-01', endDate: '2028-06-30' })

    expect(useCases.saveSeason).toHaveBeenCalledWith({
      name: '2027/28',
      startDate: '2027-09-01',
      endDate: '2028-06-30',
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Temporada guardada.')
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument()
    await vi.waitFor(() => expect(useCases.listSeasons).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('button', { name: 'Nueva temporada' })).toHaveFocus()
  })

  it('edita una temporada con sus datos ya puestos', async () => {
    const useCases = renderScreen()

    await userEvent.click(within(await row('2025/26')).getByRole('button', { name: 'Editar 2025/26' }))
    expect(screen.getByLabelText('Nombre')).toHaveValue('2025/26')
    expect(screen.getByLabelText('Inicio')).toHaveValue('2025-09-01')
    await fillForm({ name: '2025-26', startDate: '2025-09-01', endDate: '2026-06-30' })

    expect(useCases.saveSeason).toHaveBeenCalledWith({
      id: 1,
      name: '2025-26',
      startDate: '2025-09-01',
      endDate: '2026-06-30',
    })
  })

  it('si no se puede guardar, enseña la frase y no pierde lo escrito', async () => {
    renderScreen({ saveSeason: vi.fn().mockRejectedValue(new Error('Ya hay una temporada con ese nombre.')) })

    await userEvent.click(await screen.findByRole('button', { name: 'Nueva temporada' }))
    await fillForm({ name: '2026/27', startDate: '2026-09-01', endDate: '2027-06-30' })

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya hay una temporada con ese nombre.')
    expect(screen.getByLabelText('Nombre')).toHaveValue('2026/27')
  })

  it('sin fechas no se envía', async () => {
    const useCases = renderScreen()

    await userEvent.click(await screen.findByRole('button', { name: 'Nueva temporada' }))
    await fillForm({ name: '2027/28' })

    expect(useCases.saveSeason).not.toHaveBeenCalled()
  })

  it('mientras guarda, no se puede enviar dos veces', async () => {
    const useCases = renderScreen({ saveSeason: vi.fn(() => new Promise(() => {})) })

    await userEvent.click(await screen.findByRole('button', { name: 'Nueva temporada' }))
    await fillForm({ name: '2027/28', startDate: '2027-09-01', endDate: '2028-06-30' })
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(useCases.saveSeason).toHaveBeenCalledTimes(1)
  })

  it('mientras guarda no se puede cancelar: ya va de camino', async () => {
    renderScreen({ saveSeason: vi.fn(() => new Promise(() => {})) })

    await userEvent.click(await screen.findByRole('button', { name: 'Editar 2025/26' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
  })

  it('un guardado lento no cierra el formulario abierto después, y se anuncia igual', async () => {
    let finish
    const useCases = renderScreen({ saveSeason: vi.fn(() => new Promise((resolve) => (finish = resolve))) })
    await userEvent.click(await screen.findByRole('button', { name: 'Editar 2025/26' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    await userEvent.click(screen.getByRole('button', { name: 'Nueva temporada' }))
    await userEvent.type(screen.getByLabelText('Nombre'), 'a medias')
    await act(async () => finish())

    expect(screen.getByLabelText('Nombre')).toHaveValue('a medias')
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('Temporada guardada.')
    expect(useCases.listSeasons).toHaveBeenCalledTimes(2)
  })

  it('si el guardado lento falla con otro formulario abierto, el error no se pierde', async () => {
    let fail
    renderScreen({ saveSeason: vi.fn(() => new Promise((_, reject) => (fail = reject))) })
    await userEvent.click(await screen.findByRole('button', { name: 'Editar 2025/26' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

    await userEvent.click(screen.getByRole('button', { name: 'Nueva temporada' }))
    await act(async () => fail(new Error('Ya hay una temporada con ese nombre.')))

    expect(screen.getByRole('alert')).toHaveTextContent('Ya hay una temporada con ese nombre.')
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument()
  })

  it('dos toques seguidos marcan la actual una sola vez', async () => {
    const useCases = renderScreen({ setCurrentSeason: vi.fn(() => new Promise(() => {})) })

    const button = await screen.findByRole('button', { name: 'Marcar como actual: 2025/26' })
    await userEvent.click(button)
    await userEvent.click(button)

    expect(useCases.setCurrentSeason).toHaveBeenCalledTimes(1)
  })

  it('tras un fallo de carga, «Reintentar» vuelve a pedir la lista', async () => {
    renderScreen({
      listSeasons: vi.fn().mockRejectedValueOnce(new Error('No se pudieron cargar.')).mockResolvedValue(SEASONS),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('2025/26')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('cancelar cierra el formulario sin guardar', async () => {
    const useCases = renderScreen()

    await userEvent.click(await screen.findByRole('button', { name: 'Nueva temporada' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument()
    expect(useCases.saveSeason).not.toHaveBeenCalled()
  })

  it('marca otra temporada como actual y recarga', async () => {
    const useCases = renderScreen()

    await userEvent.click(await screen.findByRole('button', { name: 'Marcar como actual: 2025/26' }))

    expect(useCases.setCurrentSeason).toHaveBeenCalledWith(1)
    expect(await screen.findByRole('status')).toHaveTextContent('2025/26 es la temporada actual.')
    expect(screen.getByRole('button', { name: 'Nueva temporada' })).toHaveFocus() // el botón pulsado va a desaparecer
    await vi.waitFor(() => expect(useCases.listSeasons).toHaveBeenCalledTimes(2))
  })

  it('si no se puede marcar, lo dice y recarga para enseñar el estado real', async () => {
    const useCases = renderScreen({ setCurrentSeason: vi.fn().mockRejectedValue(new Error('No se pudo.')) })

    await userEvent.click(await screen.findByRole('button', { name: 'Marcar como actual: 2025/26' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo.')
    await waitFor(() => expect(useCases.listSeasons).toHaveBeenCalledTimes(2))
  })

  it('al abrir otro formulario, desaparece el aviso anterior', async () => {
    renderScreen()
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar como actual: 2025/26' }))
    expect(await screen.findByText('2025/26 es la temporada actual.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Nueva temporada' }))

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('borra una temporada desde su edición, avisando de lo que se lleva', async () => {
    const deleteSeason = vi.fn().mockResolvedValue()
    const useCases = renderScreen({ deleteSeason })

    await userEvent.click(await screen.findByRole('button', { name: 'Editar 2025/26' }))
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    expect(
      screen.getByText('¿Borrar 2025/26? Se borran también su plantilla y sus votantes. No se puede deshacer.'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }))

    expect(deleteSeason).toHaveBeenCalledWith(1)
    expect(screen.getByRole('status')).toHaveTextContent('Temporada borrada.')
    await vi.waitFor(() => expect(useCases.listSeasons).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('button', { name: 'Nueva temporada' })).toHaveFocus()
  })

  it('al crear no hay nada que borrar', async () => {
    renderScreen()

    await userEvent.click(await screen.findByRole('button', { name: 'Nueva temporada' }))

    expect(screen.queryByRole('button', { name: 'Borrar' })).not.toBeInTheDocument()
  })

  it('sin temporadas, invita a crear la primera', async () => {
    renderScreen({ listSeasons: vi.fn().mockResolvedValue([]) })

    expect(await screen.findByText('Aún no hay ninguna temporada. Crea la primera.')).toBeInTheDocument()
  })

  it('si no se pueden cargar, lo dice', async () => {
    renderScreen({ listSeasons: vi.fn().mockRejectedValue(new Error('No se pudieron cargar las temporadas.')) })

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las temporadas.')
  })
})
