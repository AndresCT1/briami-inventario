import { useAuth } from '../context/AuthContext'
import { useTheme, TEMAS } from '../context/ThemeContext'
import { NavLink, Outlet } from 'react-router-dom'
import { useEffect, useState } from 'react'
import api from '../api/axios'

function getTokenExp() {
  try {
    const token   = localStorage.getItem('access_token')
    if (!token) return null
    const payload = JSON.parse(atob(token.split('.')[1]))
    return payload.exp ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

export default function Layout() {
  const { usuario, logout } = useAuth()
  const { temaId, setTemaId } = useTheme()
  const [bajoMinimo, setBajoMinimo]           = useState(0)
  const [selectorAbierto, setSelectorAbierto] = useState(false)
  const [sesionPorExpirar, setSesionPorExpirar] = useState(false)
  const esAdmin = usuario?.rol === 'ADMIN'

  useEffect(() => {
    const cargarAlertas = () => {
      api.get('/dashboard/')
        .then(res => setBajoMinimo(res.data.productos_bajo_minimo))
        .catch(() => {})
    }
    cargarAlertas()
    const intervalo = setInterval(cargarAlertas, 60000)
    return () => clearInterval(intervalo)
  }, [])

  // Verificar expiración del token cada minuto
  useEffect(() => {
    const verificar = () => {
      const exp = getTokenExp()
      if (!exp) return
      const restanteMs = exp - Date.now()
      setSesionPorExpirar(restanteMs > 0 && restanteMs < 5 * 60 * 1000)
    }
    verificar()
    const t = setInterval(verificar, 60000)
    return () => clearInterval(t)
  }, [])

  const renovarSesion = async () => {
    try {
      const res = await api.post('/auth/refresh/', {
        refresh: localStorage.getItem('refresh_token')
      })
      localStorage.setItem('access_token', res.data.access)
      if (res.data.refresh) localStorage.setItem('refresh_token', res.data.refresh)
      setSesionPorExpirar(false)
    } catch {
      logout()
    }
  }

  const menu = [
    { to: '/dashboard',   icon: '⬡',  label: 'Dashboard',   badge: null,                              soloAdmin: false },
    { to: '/productos',   icon: '▦',  label: 'Productos',   badge: bajoMinimo > 0 ? bajoMinimo : null, soloAdmin: false },
    { to: '/categorias',  icon: '◈',  label: 'Categorías',  badge: null,                              soloAdmin: false },
    { to: '/proveedores', icon: '◉',  label: 'Proveedores', badge: null,                              soloAdmin: false },
    { to: '/movimientos', icon: '⇄',  label: 'Movimientos', badge: null,                              soloAdmin: false },
    { to: '/kardex',      icon: '≡',  label: 'Kardex',      badge: null,                              soloAdmin: false },
    { to: '/reportes',    icon: '↗',  label: 'Reportes',    badge: null,                              soloAdmin: false },
    { to: '/usuarios',    icon: '⊙',  label: 'Usuarios',    badge: null,                              soloAdmin: true  },
  ]

  return (
    <div className="flex h-screen bg-gray-100">

      {/* Sidebar */}
      <aside
        className="w-64 flex flex-col flex-shrink-0 shadow-xl"
        style={{ backgroundColor: 'var(--t-primary)' }}
      >
        {/* Logo */}
        <div
          className="px-4 py-4 flex items-center gap-3"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}
        >
          <div className="w-11 h-11 rounded-xl bg-white p-1 flex items-center justify-center flex-shrink-0 shadow-sm overflow-hidden">
            <img
              src="/logo_briami.jpg"
              alt="Briami"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="font-black text-sm text-white leading-tight tracking-wide truncate">BRIAMI</p>
            <p className="text-xs text-white/50 leading-tight">Sistema de Inventario</p>
          </div>
        </div>

        {/* Navegación */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {menu
            .filter(item => !item.soloAdmin || esAdmin)
            .map(({ to, icon, label, badge }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                    isActive ? 'text-white shadow-sm' : 'text-white/60 hover:text-white hover:bg-white/10'
                  }`
                }
                style={({ isActive }) =>
                  isActive ? { backgroundColor: 'var(--t-secondary)' } : {}
                }
              >
                <div className="flex items-center gap-3">
                  <span className="text-base w-5 text-center select-none">{icon}</span>
                  <span className="tracking-wide">{label}</span>
                </div>
                {badge !== null && (
                  <span className="bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                    {badge}
                  </span>
                )}
              </NavLink>
            ))}
        </nav>

        {/* Selector de tema */}
        <div
          className="px-4 py-3"
          style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}
        >
          <button
            onClick={() => setSelectorAbierto(v => !v)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors text-xs font-medium"
          >
            <span className="flex items-center gap-2">
              <span>◑</span>
              <span>Tema: {TEMAS[temaId]?.nombre}</span>
            </span>
            <span className="text-white/30">{selectorAbierto ? '▴' : '▾'}</span>
          </button>

          {selectorAbierto && (
            <div className="mt-2 grid grid-cols-5 gap-1.5 px-1 pb-1">
              {Object.values(TEMAS).map(t => (
                <button
                  key={t.id}
                  onClick={() => { setTemaId(t.id); setSelectorAbierto(false) }}
                  title={t.nombre}
                  className="flex flex-col items-center gap-1 group"
                >
                  <span
                    className="w-7 h-7 rounded-full border-2 transition-transform group-hover:scale-110"
                    style={{
                      backgroundColor: t.dot,
                      borderColor: temaId === t.id ? '#ffffff' : 'transparent',
                      boxShadow: temaId === t.id ? '0 0 0 1px rgba(255,255,255,0.4)' : 'none',
                    }}
                  />
                  <span className="text-[9px] text-white/40 group-hover:text-white/70 transition-colors leading-none">
                    {t.nombre}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Usuario + Logout */}
        <div
          className="px-4 py-4"
          style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}
        >
          <div className="flex items-center gap-3 mb-3">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
              style={{ backgroundColor: 'var(--t-secondary)', color: 'var(--t-text-on-primary)' }}
            >
              {usuario?.nombre_completo?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-semibold text-white truncate">{usuario?.nombre_completo}</p>
              <p className="text-xs text-white/40">
                {usuario?.rol === 'ADMIN' ? 'Administrador' : 'Almacenero'}
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full text-xs text-white/40 hover:text-white hover:bg-red-500/20 py-2 rounded-lg transition-colors"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="flex-1 overflow-y-auto">
        {sesionPorExpirar && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center justify-between text-sm">
            <span className="text-amber-700 font-medium">
              ⚠ Tu sesión expira en menos de 5 minutos
            </span>
            <button
              onClick={renovarSesion}
              className="text-amber-700 hover:text-amber-900 font-semibold underline text-xs"
            >
              Renovar sesión
            </button>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  )
}
