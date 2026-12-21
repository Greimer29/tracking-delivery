import { useEffect, useRef, useState } from 'react'
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom'
import DriverShiftModal from './components/DriverShiftModal.jsx'
import FleetLoadSkeleton from './components/FleetLoadSkeleton.jsx'
import PedidosPageSkeleton from './components/PedidosPageSkeleton.jsx'
import { DriverShiftProvider, useDriverShift } from './context/DriverShiftContext.jsx'
import { clearToken, getCurrentUser, getToken } from './lib/api'
import { stopDriverLocationTracking } from './lib/driverLocationTracking.js'
import LoginPage from './pages/LoginPage.jsx'
import SignupPage from './pages/SignupPage.jsx'
import PedidosPage from './pages/PedidosPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import AdminUsersPage from './pages/AdminUsersPage.jsx'
import FleetPage from './pages/FleetPage.jsx'
import OrderLiveMapPage from './pages/OrderLiveMapPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import WarehouseFormPage from './pages/WarehouseFormPage.jsx'
import WarehousesPage from './pages/WarehousesPage.jsx'
import './App.css'

const LOGO_SRC = '/favicon.png'
const SIDEBAR_BREAKPOINT = 1024

/** Rutas donde el mapa llena el área útil: el nav lateral va contraído por defecto (escritorio). */
function isLiveMapPathname(pathname) {
  const p = String(pathname || '')
  if (p === '/mapa') return true
  if (p.startsWith('/mapa/')) return true
  return /^\/pedidos\/[^/]+\/mapa\/?$/.test(p)
}

function IconUserCircle() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
      <path
        fill="currentColor"
        d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"
      />
    </svg>
  )
}

function roleTypeLabel(role) {
  if (role === 'admin') return 'Administrador'
  if (role === 'supervisor') return 'Supervisor'
  if (role === 'driver') return 'Repartidor'
  return role ? String(role) : ''
}

function displayUserName(user) {
  const n = user?.fullName?.trim()
  if (n) return n
  if (user?.email) return user.email.split('@')[0] ?? user.email
  return 'Usuario'
}

function AuthenticatedLayout() {
  if (!getToken()) {
    return <Navigate to="/login" replace />
  }
  return (
    <DriverShiftProvider>
      <Layout>
        <Outlet />
      </Layout>
    </DriverShiftProvider>
  )
}

function RequireAdmin({ children }) {
  const user = getCurrentUser()
  if (user?.role !== 'admin') {
    return <Navigate to="/pedidos" replace />
  }
  return children
}

/** Redirige la ruta legacy /admin/warehouses/:id/edit → /depositos/:id */
function LegacyWarehouseEditRedirect() {
  const { id } = useParams()
  if (!id) return <Navigate to="/depositos" replace />
  return <Navigate to={`/depositos/${encodeURIComponent(id)}`} replace />
}

function Layout({ children }) {
  const user = getCurrentUser()
  const navigate = useNavigate()
  const location = useLocation()
  const driverShift = useDriverShift()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const profileWrapRef = useRef(null)

  const isAdmin = user?.role === 'admin'
  const isDriver = user?.role === 'driver'
  const driverBoot = isDriver && driverShift.loading
  const driverNeedsShift = isDriver && !driverShift.loading && driverShift.needsShiftChoice
  const showMain = !driverBoot && !driverNeedsShift
  const liveMapRoute = isLiveMapPathname(location.pathname)

  useEffect(() => {
    function onResize() {
      if (window.innerWidth >= SIDEBAR_BREAKPOINT) {
        setSidebarOpen(false)
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (liveMapRoute) setSidebarOpen(false)
  }, [liveMapRoute, location.pathname])

  useEffect(() => {
    if (!profileOpen) return
    function onPointerDown(e) {
      if (profileWrapRef.current && !profileWrapRef.current.contains(e.target)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown, { passive: true })
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
    }
  }, [profileOpen])

  function logout() {
    void stopDriverLocationTracking()
    clearToken()
    setProfileOpen(false)
    setSidebarOpen(false)
    navigate('/login', { replace: true })
  }

  function toggleSidebar() {
    setSidebarOpen((o) => !o)
  }

  const sidebarNavClass = ({ isActive }) => (isActive ? 'app-sidebar-link active' : 'app-sidebar-link')

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <button
          type="button"
          className={`app-sidebar-toggle${sidebarOpen ? ' app-sidebar-toggle--open' : ''}`}
          aria-expanded={sidebarOpen}
          aria-controls="app-sidebar-nav"
          onClick={toggleSidebar}
        >
          <span className="app-sidebar-toggle-label">{sidebarOpen ? 'Cerrar menú lateral' : 'Abrir menú lateral'}</span>
          <span className="app-sidebar-toggle-burger" aria-hidden>
            <span />
            <span />
            <span />
          </span>
        </button>

        <Link to="/pedidos" className="app-topbar-brand" onClick={() => setSidebarOpen(false)}>
          <img src={LOGO_SRC} alt="" className="app-topbar-logo" width={40} height={40} />
          <span className="app-topbar-brand-text">
            <span className="app-topbar-company">Lobo<span className="app-topbar-company-dot">.</span>Go</span>
          </span>
        </Link>

        <div className="app-topbar-spacer" />

        {user ? (
          <div className="app-topbar-user">
            <div className="app-topbar-user-text" title={user.email ?? undefined}>
              <span className="app-topbar-name">{displayUserName(user)}</span>
              {user.role ? <span className="app-topbar-role">{roleTypeLabel(user.role)}</span> : null}
            </div>
            <div className="app-profile-wrap" ref={profileWrapRef}>
              <button
                type="button"
                className="app-profile-trigger"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                aria-controls="app-profile-menu"
                onClick={() => setProfileOpen((p) => !p)}
              >
                <IconUserCircle />
                <span className="app-profile-trigger-label">Menú de perfil</span>
              </button>
              {profileOpen ? (
                <div id="app-profile-menu" className="app-profile-dropdown" role="menu">
                  <Link
                    to="/profile"
                    className="app-profile-dropdown-item"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                  >
                    Perfil
                  </Link>
                  {isDriver ? null : (
                    <Link
                      to="/configuracion"
                      className="app-profile-dropdown-item"
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                    >
                      Configuraciones
                    </Link>
                  )}
                  {isDriver && driverShift.shift ? (
                    <button
                      type="button"
                      className="app-profile-dropdown-item"
                      role="menuitem"
                      onClick={async () => {
                        setProfileOpen(false)
                        try {
                          await driverShift.endShift()
                        } catch {
                          /* error en contexto */
                        }
                      }}
                    >
                      Cerrar turno ({driverShift.shift.vehicle?.code ?? 'unidad'})
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="app-profile-dropdown-item app-profile-dropdown-item--danger"
                    role="menuitem"
                    onClick={logout}
                  >
                    Cerrar sesión
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </header>

      <div className={`app-shell-body${liveMapRoute ? ' app-shell-body--live-map' : ''}`}>
        <aside
          id="app-sidebar-nav"
          className={`app-sidebar${sidebarOpen ? ' app-sidebar--open' : ''}`}
          aria-label="Secciones"
        >
          <nav className="app-sidebar-inner">
            <NavLink to="/pedidos" end className={sidebarNavClass} onClick={() => setSidebarOpen(false)}>
              Pedidos
            </NavLink>
            <NavLink to="/vehiculos" className={sidebarNavClass} onClick={() => setSidebarOpen(false)}>
              Vehículos
            </NavLink>
            <NavLink to="/mapa" className={sidebarNavClass} onClick={() => setSidebarOpen(false)}>
              Mapa
            </NavLink>
            {isAdmin ? (
              <NavLink to="/depositos" className={sidebarNavClass} onClick={() => setSidebarOpen(false)}>
                Depósitos
              </NavLink>
            ) : null}
            {isAdmin ? (
              <NavLink to="/usuarios" className={sidebarNavClass} onClick={() => setSidebarOpen(false)}>
                Usuarios
              </NavLink>
            ) : null}
          </nav>
        </aside>

        {sidebarOpen ? (
          <button
            type="button"
            className="app-sidebar-backdrop"
            aria-label="Cerrar menú lateral"
            onClick={() => setSidebarOpen(false)}
          />
        ) : null}

        <main className="app-main">
          {driverBoot ? (
            <div className="fleet-shell" aria-busy="true" aria-label="Cargando turno">
              {location.pathname.startsWith('/vehiculos') ? (
                <FleetLoadSkeleton />
              ) : (
                <div className="fleet-shell-inner fleet-shell-inner--wide">
                  <PedidosPageSkeleton />
                </div>
              )}
            </div>
          ) : null}
          {driverNeedsShift ? <DriverShiftModal startShift={driverShift.startShift} /> : null}
          {showMain ? children : null}
        </main>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />

        <Route element={<AuthenticatedLayout />}>
          <Route path="/pedidos" element={<PedidosPage />} />
          <Route path="/mapa" element={<OrderLiveMapPage />} />
          <Route path="/mapa/:numeroDocumento" element={<OrderLiveMapPage />} />
          <Route path="/pedidos/:numeroDocumento/mapa" element={<OrderLiveMapPage />} />
          <Route path="/vehiculos" element={<FleetPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/configuracion" element={<SettingsPage />} />
          <Route
            path="/depositos"
            element={
              <RequireAdmin>
                <WarehousesPage />
              </RequireAdmin>
            }
          />
          <Route
            path="/depositos/nuevo"
            element={
              <RequireAdmin>
                <WarehouseFormPage />
              </RequireAdmin>
            }
          />
          <Route
            path="/depositos/:id"
            element={
              <RequireAdmin>
                <WarehouseFormPage />
              </RequireAdmin>
            }
          />
          <Route path="/admin/warehouses" element={<Navigate to="/depositos" replace />} />
          <Route path="/admin/warehouses/new" element={<Navigate to="/depositos/nuevo" replace />} />
          <Route path="/admin/warehouses/:id/edit" element={<LegacyWarehouseEditRedirect />} />
          <Route
            path="/usuarios"
            element={
              <RequireAdmin>
                <AdminUsersPage />
              </RequireAdmin>
            }
          />
        </Route>

        <Route path="/dashboard" element={<Navigate to="/pedidos" replace />} />
        <Route path="/fleet" element={<Navigate to="/vehiculos" replace />} />
        <Route path="/admin/users" element={<Navigate to="/usuarios" replace />} />

        <Route path="/" element={<Navigate to="/pedidos" replace />} />
        <Route path="*" element={<Navigate to="/pedidos" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
