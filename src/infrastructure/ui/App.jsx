import { lazy, Suspense } from 'react'
import { Outlet, Route, Routes, useLocation } from 'react-router'
import { isStaff } from '../../domain/user'
import { useAuth } from './auth/auth-context'
import BottomNav from './components/BottomNav'
import Icon from './components/Icon'
import Login from './components/Login'
import NotFound from './components/NotFound'
import PushToggle from './components/PushToggle'
import { useAsync } from './use-async'
import { useUseCases } from './use-cases-context'

// Cada pantalla va en su archivo: el login (la primera visita) no descarga las pantallas con sesión ni GSAP.
const SquadScreen = lazy(() => import('./components/SquadScreen'))
const PlayerScreen = lazy(() => import('./components/PlayerScreen'))
const FixturesScreen = lazy(() => import('./components/FixturesScreen'))
const RankingsScreen = lazy(() => import('./components/RankingsScreen'))
const VoteScreen = lazy(() => import('./components/VoteScreen'))
const PrivacyScreen = lazy(() => import('./components/PrivacyScreen'))
const TermsScreen = lazy(() => import('./components/TermsScreen'))

const loadingScreen = <p className="px-4 py-6 text-center text-text-muted">Cargando…</p>

// El panel se descarga solo al entrar en él. Sin red (o tras un despliegue nuevo) la descarga falla: se dice.
const AdminRoutes = lazy(() => import('./components/admin/AdminRoutes').catch(() => ({ default: AdminUnavailable })))

function AdminUnavailable() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6">
      <p role="alert" className="type-small text-danger">
        No se pudo cargar el panel. Comprueba la conexión y recarga la página.
      </p>
    </main>
  )
}

/**
 * Cuántos compañeros te faltan por votar y cuándo se cierra la votación, para el punto de «Votar» y el aviso de la
 * plantilla. El cierre es el de tu próximo partido por votar o, si no te falta nadie, el de la próxima votación del
 * equipo. Se vuelve a pedir al entrar en la votación, al salir de ella y con `refresh`, que se llama al confirmarse los
 * votos de un partido y al llegar a cero la cuenta atrás.
 */
function usePendingVotes(userId) {
  const { getVoteSession, getNextVotingClose } = useUseCases()
  const key = useLocation().pathname === '/votar' ? 'voting' : 'elsewhere'
  const { data: session, reload: reloadSession } = useAsync(() => getVoteSession(userId), key)
  const { data: nextClose, reload: reloadNextClose } = useAsync(getNextVotingClose, key)
  return {
    count: session?.reduce((n, match) => n + match.pending.length, 0) ?? 0,
    // Hasta saber si te falta alguien, nada: así el aviso no cambia de forma recién pintado.
    closesAt: session && (session[0]?.votingClosesAt ?? nextClose),
    refresh() {
      reloadSession()
      reloadNextClose()
    },
  }
}

/** Marco de las pantallas con sesión: la campana de avisos y «Salir» arriba a la derecha, la pantalla y la barra flotante (ADR-0004). */
function AppShell({ onSignOut, staff, userId }) {
  const { count: pendingVotes, closesAt: votingClosesAt, refresh: refreshPendingVotes } = usePendingVotes(userId)
  return (
    // pb: hueco para que la barra flotante no tape el final de la pantalla. overflow-x-clip: la tarjeta de votación sale
    // por un lado sin ensanchar la página; si la ensanchara, el móvil alejaría el zoom y se vería todo encogido.
    <div className="overflow-x-clip pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
      <div className="relative mx-auto flex max-w-5xl justify-end gap-1 px-4 pt-3">
        <PushToggle />
        <button
          type="button"
          onClick={onSignOut}
          className="flex min-h-11 items-center gap-2 rounded-full px-3 type-small text-text-muted transition hover:bg-text/10 hover:text-text"
        >
          <Icon name="logout" />
          Salir
        </button>
      </div>
      <Suspense fallback={loadingScreen}>
        <Outlet context={{ pendingVotes, votingClosesAt, refreshPendingVotes }} />
      </Suspense>
      <BottomNav staff={staff} pendingVotes={pendingVotes} />
    </div>
  )
}

function App() {
  const { user, role, loading, signOut } = useAuth()
  const { pathname } = useLocation()
  const staff = isStaff(role)

  // Páginas legales públicas: se leen antes de entrar, sin esperar a la sesión.
  const legal = { '/privacidad': PrivacyScreen, '/terminos': TermsScreen }[pathname]
  if (legal) {
    const Legal = legal
    return (
      <Suspense fallback={loadingScreen}>
        <Legal />
      </Suspense>
    )
  }

  if (loading) {
    return <main className="grid min-h-dvh place-items-center text-text-muted">Cargando…</main>
  }
  if (!user) return <Login />

  return (
    <Routes>
      <Route element={<AppShell onSignOut={signOut} staff={staff} userId={user.id} />}>
        <Route index element={<SquadScreen />} />
        <Route path="jugador/:playerId" element={<PlayerScreen />} />
        <Route path="partidos" element={<FixturesScreen />} />
        <Route path="rankings" element={<RankingsScreen />} />
        <Route path="votar" element={<VoteScreen />} />
        {staff && (
          <Route
            path="admin/*"
            element={
              <Suspense fallback={loadingScreen}>
                <AdminRoutes role={role} userId={user.id} />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

export default App
