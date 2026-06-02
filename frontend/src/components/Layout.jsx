import { useAuth } from '../context/AuthContext'
import { NavLink, Outlet } from 'react-router-dom'
import { useEffect, useState } from 'react'
import api from '../api/axios'

export default function Layout() {
  const { usuario, logout } = useAuth()
  const [bajoMinimo, setBajoMinimo] = useState(0)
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

  const menu = [
    { to: '/dashboard',   icon: '📊', label: 'Dashboard',   badge: null,                         soloAdmin: false },
    { to: '/productos',   icon: '📦', label: 'Productos',   badge: bajoMinimo > 0 ? bajoMinimo : null, soloAdmin: false },
    { to: '/categorias',  icon: '🏷️',  label: 'Categorías',  badge: null,                         soloAdmin: false },
    { to: '/proveedores', icon: '🏭', label: 'Proveedores', badge: null,                         soloAdmin: false },
    { to: '/movimientos', icon: '🔄', label: 'Movimientos', badge: null,                         soloAdmin: false },
    { to: '/kardex',      icon: '📋', label: 'Kardex',      badge: null,                         soloAdmin: false },
    { to: '/reportes',    icon: '📈', label: 'Reportes',    badge: null,                         soloAdmin: false },
    { to: '/usuarios',    icon: '👥', label: 'Usuarios',    badge: null,                         soloAdmin: true  },
  ]

  return (
    <div className="flex h-screen bg-gray-100">

      {/* Sidebar */}
      <aside className="w-64 bg-[#1A2E4A] text-white flex flex-col">
        {/* Logo */}
        <div className="px-6 py-5 border-b border-[#2E75B6]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#2E75B6] rounded-lg flex items-center justify-center font-bold text-lg">
              B
            </div>
            <div>
              <p className="font-bold text-sm leading-tight">Constructora</p>
              <p className="font-bold text-sm leading-tight">Briami</p>
            </div>
          </div>
        </div>

        {/* Navegación */}
        <nav className="flex-1 px-4 py-4 space-y-1">
          {menu
            .filter(item => !item.soloAdmin || esAdmin)
            .map(({ to, icon, label, badge }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#2E75B6] text-white'
                      : 'text-gray-300 hover:bg-[#2E75B6]/40 hover:text-white'
                  }`
                }
              >
                <div className="flex items-center gap-3">
                  <span>{icon}</span>
                  <span>{label}</span>
                </div>
                {badge !== null && (
                  <span className="bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                    {badge}
                  </span>
                )}
              </NavLink>
            ))}
        </nav>

        {/* Usuario + Logout */}
        <div className="px-4 py-4 border-t border-[#2E75B6]">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 bg-[#2E75B6] rounded-full flex items-center justify-center text-sm font-bold">
              {usuario?.nombre_completo?.charAt(0) || 'U'}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-semibold truncate">{usuario?.nombre_completo}</p>
              <p className="text-xs text-gray-400">
                {usuario?.rol === 'ADMIN' ? 'Administrador' : 'Almacenero'}
              </p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full text-xs text-gray-400 hover:text-white hover:bg-red-600/20 py-2 rounded-lg transition-colors"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}
