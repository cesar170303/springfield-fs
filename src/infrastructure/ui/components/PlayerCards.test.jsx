import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { gsap } from 'gsap'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import PlayerCards from './PlayerCards'

const player = (id, name, shirtNumber, position, stats = {}) => ({
  id,
  name,
  fullName: `${name} Pérez López`,
  shirtNumber,
  position,
  photoUrl: null,
  matchesPlayed: 0,
  goals: 0,
  assists: 0,
  mvps: 0,
  avgRating: null,
  ...stats,
})

const SQUAD = [
  player(3, 'Chino', 10, 'winger', { matchesPlayed: 9, goals: 11, assists: 4, mvps: 5, avgRating: 8.27, isCaptain: true }),
  player(1, 'Tano', 1, 'goalkeeper', { photoUrl: 'https://fotos/tano.webp' }),
  player(4, 'Pitu', 7, 'winger'),
  player(2, 'Rulo', 4, 'defender'),
]

function WhereAmI() {
  const { pathname, search } = useLocation()
  return <p>Estás en {pathname + search}</p>
}

function renderCards(players = SQUAD) {
  render(
    <MemoryRouter initialEntries={['/?temporada=2']}>
      <Routes>
        <Route path="/" element={<PlayerCards players={players} />} />
        <Route path="/jugador/:playerId" element={<WhereAmI />} />
      </Routes>
    </MemoryRouter>,
  )
}

// Cifra de una tarjeta: el término (lo que oye el lector de pantalla) y su valor.
const statOf = (card, term) => within(card).getByText(term).closest('dt').nextSibling.textContent
const cardNames = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)

afterEach(() => vi.unstubAllGlobals())

describe('PlayerCards', () => {
  it('enseña una tarjeta por jugador, ordenadas por dorsal', () => {
    renderCards()

    expect(cardNames()).toEqual(['Tano', 'Rulo', 'Pitu', 'Chino'])
  })

  it('cada tarjeta lleva dorsal, nombre completo, posición, media y PJ, G, A y MVP', () => {
    renderCards()

    const chino = screen.getByRole('article', { name: 'Chino' })
    expect(within(chino).getByText('10')).toBeInTheDocument()
    expect(within(chino).getByText('Chino Pérez López')).toBeInTheDocument()
    expect(within(chino).getByText('Ala')).toBeInTheDocument()
    expect(chino).toHaveTextContent('Valoración media 8,3')
    expect(statOf(chino, 'partidos jugados')).toBe('9')
    expect(statOf(chino, 'goles')).toBe('11')
    expect(statOf(chino, 'asistencias')).toBe('4')
    expect(statOf(chino, 'MVPs')).toBe('5')
  })

  it('sin media todavía, no hay sello; con foto, la enseña', () => {
    renderCards()

    const tano = screen.getByRole('article', { name: 'Tano' })
    expect(tano).not.toHaveTextContent('Valoración media')
    expect(tano.querySelector('img')).toHaveAttribute('src', 'https://fotos/tano.webp')
  })

  it('el capitán lleva la «C»; los demás, no', () => {
    renderCards()

    expect(within(screen.getByRole('article', { name: 'Chino' })).getByText('Capitán')).toBeInTheDocument()
    expect(within(screen.getByRole('article', { name: 'Tano' })).queryByText('Capitán')).not.toBeInTheDocument()
  })

  it('filtra por posición, con cuántos hay en cada una y solo las posiciones con jugadores', async () => {
    renderCards()

    const filter = screen.getByRole('group', { name: 'Posición' })
    expect(
      within(filter)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Todos 4', 'Portero 1', 'Cierre 1', 'Ala 2'])

    await userEvent.click(within(filter).getByRole('button', { name: 'Ala 2' }))

    expect(cardNames()).toEqual(['Pitu', 'Chino'])
    expect(within(filter).getByRole('button', { name: 'Ala 2' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('al tocar una tarjeta abre la ficha con los filtros de la URL', async () => {
    renderCards()

    await userEvent.click(screen.getByRole('link', { name: /Chino/ }))

    expect(screen.getByText('Estás en /jugador/3?temporada=2')).toBeInTheDocument()
  })

  it('las tarjetas entran con movimiento', () => {
    const motion = (reduce) =>
      vi.stubGlobal('matchMedia', (query) => ({
        matches: query.includes('no-preference') ? !reduce : reduce,
        media: query,
        addEventListener() {},
        removeEventListener() {},
      }))

    motion(false)
    renderCards()
    expect(gsap.getTweensOf(screen.getByRole('article', { name: 'Chino' }))).not.toHaveLength(0)
  })

  it('con «reducir movimiento», nada se anima', () => {
    vi.stubGlobal('matchMedia', (query) => ({
      matches: !query.includes('no-preference'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }))
    renderCards()

    expect(gsap.getTweensOf(screen.getByRole('article', { name: 'Chino' }))).toHaveLength(0)
  })
})
