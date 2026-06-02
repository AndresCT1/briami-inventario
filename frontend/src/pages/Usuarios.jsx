import { useEffect, useState } from 'react'
import api from '../api/axios'
import Toast from '../components/Toast'
import { useToast } from '../utils/useToast'
import { useAuth } from '../context/AuthContext'
import { Navigate } from 'react-router-dom'

export default function Usuarios() {
  const { usuario } = useAuth()
  const { toast, mostrar, cerrar } = useToast()

  // Solo admins pueden ver esta página
  if (usuario?.rol !== 'ADMIN') return <Navigate to="/dashboard" />

  const [usuarios, setUsuarios] = useState([])
  const [cargando, setCargando] = useState(true)
  const [modal, setModal] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    username: '', nombre_completo: '', rol: 'ALMACENERO', password: '', password2: ''
  })

  const cargar = () => {
    setCargando(true)
    api.get('/usuarios/')
      .then(res => setUsuarios(res.data))
      .finally(() => setCargando(false))
  }

  useEffect(() => { cargar() }, [])

  const abrirNuevo = () => {
    setForm({ username: '', nombre_completo: '', rol: 'ALMACENERO', password: '', password2: '' })
    setError('')
    setModal(true)
  }

  const cambiar = (campo, valor) => setForm({ ...form, [campo]: valor })

  const guardar = async () => {
    setError('')
    if (!form.username.trim() || !form.nombre_completo.trim()) {
      setError('Usuario y nombre completo son obligatorios.')
      return
    }
    if (form.password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    if (form.password !== form.password2) {
      setError('Las contraseñas no coinciden.')
      return
    }
    try {
      await api.post('/usuarios/', {
        username: form.username,
        nombre_completo: form.nombre_completo,
        rol: form.rol,
        password: form.password,
      })
      setModal(false)
      cargar()
      mostrar('Usuario creado correctamente.')
    } catch (err) {
      const data = err.response?.data
      if (data?.username) {
        setError('Ese nombre de usuario ya existe.')
      } else {
        setError('No se pudo crear el usuario.')
      }
    }
  }

  const toggleActivo = async (u) => {
    const accion = u.activo ? 'desactivar' : 'activar'
    if (!confirm(`¿Deseas ${accion} al usuario "${u.nombre_completo}"?`)) return
    try {
      await api.patch(`/usuarios/${u.id}/`, { activo: !u.activo })
      cargar()
      mostrar(`Usuario ${u.activo ? 'desactivado' : 'activado'} correctamente.`)
    } catch {
      mostrar('No se pudo actualizar el usuario.', 'error')
    }
  }

  const colorRol = (rol) =>
    rol === 'ADMIN'
      ? 'bg-purple-100 text-purple-700'
      : 'bg-blue-100 text-blue-700'

  return (
    <div className="p-6">
      {/* Encabezado */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1A2E4A]">Usuarios</h1>
          <p className="text-gray-500 text-sm mt-1">Gestión de accesos al sistema</p>
        </div>
        <button
          onClick={abrirNuevo}
          className="bg-[#1A2E4A] hover:bg-[#2E75B6] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
        >
          + Nuevo usuario
        </button>
      </div>

      {/* Aviso */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 mb-4">
        <p className="text-blue-700 text-sm">
          🔒 Solo los <strong>Administradores</strong> pueden ver y gestionar esta sección.
        </p>
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-xl shadow overflow-hidden">
        {cargando ? (
          <div className="text-center py-16 text-gray-400">Cargando...</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-[#1A2E4A] text-white">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Usuario</th>
                <th className="text-left px-4 py-3 font-semibold">Nombre completo</th>
                <th className="text-center px-4 py-3 font-semibold">Rol</th>
                <th className="text-center px-4 py-3 font-semibold">Estado</th>
                <th className="text-center px-4 py-3 font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.length === 0 ? (
                <tr>
                  <td colSpan="5" className="text-center py-10 text-gray-400">
                    No hay usuarios registrados.
                  </td>
                </tr>
              ) : (
                usuarios.map((u, i) => (
                  <tr key={u.id} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                    <td className="px-4 py-3 font-medium text-[#1A2E4A]">
                      {u.username}
                    </td>
                    <td className="px-4 py-3">{u.nombre_completo}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${colorRol(u.rol)}`}>
                        {u.rol === 'ADMIN' ? 'Administrador' : 'Almacenero'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {u.activo ? (
                        <span className="inline-block bg-green-100 text-green-700 text-xs font-semibold px-2.5 py-1 rounded-full">
                          ✔ Activo
                        </span>
                      ) : (
                        <span className="inline-block bg-gray-100 text-gray-500 text-xs font-semibold px-2.5 py-1 rounded-full">
                          Inactivo
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {u.username !== 'admin' && (
                        <button
                          onClick={() => toggleActivo(u)}
                          className={`text-xs font-semibold hover:underline ${
                            u.activo ? 'text-red-600' : 'text-green-600'
                          }`}
                        >
                          {u.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      )}
                      {u.username === 'admin' && (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal nuevo usuario */}
      {modal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center px-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-[#1A2E4A] mb-4">Nuevo usuario</h2>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nombre de usuario
                </label>
                <input
                  type="text"
                  value={form.username}
                  onChange={(e) => cambiar('username', e.target.value)}
                  placeholder="Ej: almacenero1"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  value={form.nombre_completo}
                  onChange={(e) => cambiar('nombre_completo', e.target.value)}
                  placeholder="Ej: Juan Pérez Torres"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Rol</label>
                <select
                  value={form.rol}
                  onChange={(e) => cambiar('rol', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                >
                  <option value="ALMACENERO">Almacenero</option>
                  <option value="ADMIN">Administrador</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Contraseña
                </label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => cambiar('password', e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Confirmar contraseña
                </label>
                <input
                  type="password"
                  value={form.password2}
                  onChange={(e) => cambiar('password2', e.target.value)}
                  placeholder="Repite la contraseña"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-lg">
                  {error}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setModal(false)}
                className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                onClick={guardar}
                className="px-4 py-2 text-sm font-semibold bg-[#1A2E4A] hover:bg-[#2E75B6] text-white rounded-lg"
              >
                Crear usuario
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast mensaje={toast.mensaje} tipo={toast.tipo} onClose={cerrar} />}
    </div>
  )
}