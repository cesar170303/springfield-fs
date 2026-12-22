import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from './App'
import { AuthContext } from './auth/auth-context'
import { UseCasesContext } from './use-cases-context'

const inHours = (n) => new Date(Date.now() + n * 60 * 60 * 1000)

function renderApp(auth = {}, url = '/', overrides = {}) {
  const value = {
    user: null,
    profile: null,
    role: null,
    loading: false,
    signOut: vi.fn(),
    ...auth,
  }
  // Casos de uso falsos para la plantilla y la ficha; el login no llega a usar los suyos.
  const useCases = {
    getSquadFilters: vi.fn().mockResolvedValue({ seasons: [], competitions: [], initialSeasonId: null }),
    getSquadStats: vi.fn(),
    getPlayerSheet: vi.fn().mockResolvedValue({ player: null, timeline: [], matches: [] }),
    listAccounts: vi.fn().mockResolvedValue([]),
    getVoteSession: vi.fn().mockResolvedValue([]),
    getNextVotingClose: vi.fn().mockResolvedValue(null),
    getFixtures: vi.fn().mockResolvedValue({ all: [], played: [], upcoming: [] }),
    getPushState: vi.fn().mockResolvedValue({ support: 'ready', enabled: false }),
    ...overrides,
  }
  render(
    <UseCasesContext.Provider value={useCases}>
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={[url]}>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>
    </UseCasesContext.Provider>,
  )
  return value
}

describe('App', () => {
  it('muestra "Cargando…" mientras la sesión y el perfil no están listos', () => {
    renderApp({ loading: true })

    expect(screen.getByText('Cargando…')).toBeInTheDocument()
  })

  it('no enseña el formulario de login mientras carga', () => {
    renderApp({ loading: true })

    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
  })

  it('muestra el login si no hay usuario', () => {
    renderApp()

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('la página de privacidad se ve sin sesión, con el correo del equipo', async () => {
    renderApp({}, '/privacidad')

    expect(await screen.findByRole('heading', { name: 'Privacidad', level: 1 })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'springfieldfs.app@gmail.com' })[0]).toHaveAttribute(
      'href',
      'mailto:springfieldfs.app@gmail.com',
    )
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
  })

  it('los términos se ven sin sesión y enlazan la privacidad', async () => {
    renderApp({}, '/terminos')

    expect(await screen.findByRole('heading', { name: 'Términos', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'política de privacidad' })).toHaveAttribute('href', '/privacidad')
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
  })

  it('la página de privacidad también se ve con sesión', async () => {
    renderApp({ user: { id: 'u1' }, role: 'player' }, '/privacidad')

    expect(await screen.findByRole('heading', { name: 'Privacidad', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Volver/ })).toHaveAttribute('href', '/')
  })

  it('con sesión, enseña la plantilla', async () => {
    renderApp({ user: { email: 'jugador@example.com' }, role: 'player' })

    expect(await screen.findByRole('heading', { name: 'Plantilla' })).toBeInTheDocument()
  })

  it('cierra la sesión con «Salir», que está fuera de la barra de navegación', async () => {
    const auth = renderApp({ user: { email: 'jugador@example.com' }, role: 'player' })

    const nav = await screen.findByRole('navigation', { name: 'Principal' })
    expect(within(nav).queryByRole('button', { name: 'Salir' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Salir' }))

    expect(auth.signOut).toHaveBeenCalledTimes(1)
  })

  it('la campana de avisos está arriba, junto a «Salir»', async () => {
    renderApp({ user: { email: 'jugador@example.com' }, role: 'player' })

    const bell = await screen.findByRole('button', { name: 'Avisos' })
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(nav).not.toContainElement(bell)
    expect(bell.closest('div').parentElement).toContainElement(screen.getByRole('button', { name: 'Salir' }))
  })

  it('en /partidos enseña el calendario y resultados', async () => {
    renderApp({ user: { email: 'jugador@example.com' }, role: 'player' }, '/partidos')

    expect(await screen.findByRole('heading', { name: 'Calendario y resultados' })).toBeInTheDocument()
  })

  it('en /votar enseña la votación', async () => {
    renderApp({ user: { email: 'jugador@example.com' }, role: 'player' }, '/votar')

    expect(await screen.findByText('No tienes votaciones pendientes.')).toBeInTheDocument()
  })

  it('con votos pendientes, la barra lo marca y la plantilla avisa', async () => {
    const pending = [{ player: { id: 1 } }, { player: { id: 2 } }]
    renderApp({ user: { email: 'jugador@example.com' }, role: 'player' }, '/', {
      getVoteSession: vi.fn().mockResolvedValue([{ matchId: 1, pending, votingClosesAt: inHours(5.5) }]),
    })

    expect(await screen.findByRole('link', { name: 'Votar (tienes votos pendientes)' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Votación abierta/ })).toHaveTextContent('Te faltan 2 compañeros')
    expect(screen.getByRole('link', { name: /Votación abierta/ })).toHaveTextContent('Quedan 5 h')
  })

  it('sin votos pendientes, la plantilla enseña también cuánto queda de votación', async () => {
    renderApp({ user: { email: 'staff@example.com' }, role: 'admin' }, '/', {
      getNextVotingClose: vi.fn().mockResolvedValue(inHours(5.5)),
    })

    expect(await screen.findByText(/^Quedan 5 h/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Votación abierta/ })).not.toBeInTheDocument()
  })

  it('«Salir» también está en la ficha', async () => {
    renderApp({ user: { email: 'jugador@example.com' }, role: 'player' }, '/jugador/7')

    expect(await screen.findByRole('button', { name: 'Salir' })).toBeInTheDocument()
  })

  it('en /jugador/:id enseña la ficha, con un enlace para volver a la plantilla', async () => {
    renderApp({ user: { email: 'jugador@example.com' }, role: 'player' }, '/jugador/7?temporada=2')

    expect(await screen.findByRole('link', { name: 'Volver a la plantilla' })).toHaveAttribute('href', '/?temporada=2')
    expect(await screen.findByText('Aún no hay ninguna temporada.')).toBeInTheDocument()
  })

  it('una dirección que no existe enseña el 404 y lleva al inicio o a los partidos', async () => {
    renderApp({ user: { email: 'jugador@example.com' }, role: 'player' }, '/no-existe')

    expect(await screen.findByRole('heading', { name: 'Esta página no existe' })).toHaveTextContent('404')
    expect(screen.getByText(/se ha movido o no existe/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir al inicio' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Ver partidos' })).toHaveAttribute('href', '/partidos')
  })

  it.each(['admin', 'superadmin'])('un %s ve «Admin» en la barra y entra en el panel', async (role) => {
    renderApp({ user: { email: 'staff@example.com' }, role })

    await userEvent.click(await screen.findByRole('link', { name: 'Admin' }))

    expect(await screen.findByRole('heading', { name: 'Panel' })).toBeInTheDocument()
  })

  it.each(['player', 'viewer'])('un %s no ve «Admin», y en /admin lee que la página no existe', async (role) => {
    renderApp({ user: { email: 'jugador@example.com' }, role }, '/admin')

    expect(await screen.findByRole('heading', { name: 'Esta página no existe' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('solo el superadmin entra en «Usuarios»; a un admin, esa página no existe', async () => {
    renderApp({ user: { id: 'u-1', email: 'super@example.com' }, role: 'superadmin' }, '/admin/usuarios')
    expect(await screen.findByRole('heading', { name: 'Usuarios' })).toBeInTheDocument()
  })

  it('a un admin, «Usuarios» no existe', async () => {
    renderApp({ user: { id: 'u-2', email: 'staff@example.com' }, role: 'admin' }, '/admin/usuarios')

    expect(await screen.findByRole('heading', { name: 'Esta página no existe' })).toBeInTheDocument()
  })

  it('una dirección del panel que no existe también lo dice', async () => {
    renderApp({ user: { email: 'staff@example.com' }, role: 'admin' }, '/admin/no-existe')

    expect(await screen.findByRole('heading', { name: 'Esta página no existe' })).toBeInTheDocument()
  })

  it('sin sesión, cualquier dirección enseña el login', () => {
    renderApp({}, '/jugador/7')

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })
})
