import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import PageTitle from './PageTitle'

function deviceReducesMotion(reduce) {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: query.includes('no-preference') ? !reduce : reduce,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
}

afterEach(() => vi.unstubAllGlobals())

describe('PageTitle', () => {
  it('es el encabezado principal de la pantalla', () => {
    render(<PageTitle>Plantilla</PageTitle>)
    expect(screen.getByRole('heading', { level: 1, name: 'Plantilla' })).toBeInTheDocument()
  })

  it('entra letra a letra si el dispositivo no pide reducir movimiento', () => {
    deviceReducesMotion(false)
    render(<PageTitle>Votar</PageTitle>)
    expect(screen.getByRole('heading', { level: 1 }).querySelectorAll(':scope > * > *')).toHaveLength(5)
  })

  it('las letras van agrupadas por palabras: el titular solo salta de línea entre palabras', () => {
    deviceReducesMotion(false)
    render(<PageTitle>Calendario y resultados</PageTitle>)
    const words = [...screen.getByRole('heading', { level: 1 }).children].map((w) => w.textContent)
    expect(words).toEqual(['Calendario', 'y', 'resultados'])
  })

  it('con «reducir movimiento» se queda quieto, sin partir en letras', () => {
    deviceReducesMotion(true)
    render(<PageTitle>Votar</PageTitle>)
    expect(screen.getByRole('heading', { level: 1 }).children).toHaveLength(0)
  })

  it('un título que cambia (p. ej. al cargar la ficha) se pinta sin restos del anterior', () => {
    deviceReducesMotion(false)
    const { rerender } = render(<PageTitle>Jugadores</PageTitle>)
    rerender(<PageTitle>Mesi</PageTitle>)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Mesi$/)
  })
})
