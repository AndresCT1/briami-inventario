import { useEffect, useState } from 'react'
import api from '../api/axios'
import Toast from '../components/Toast'
import { useToast } from '../utils/useToast'

export default function Proveedores() {
  const [proveedores, setProveedores] = useState([])
  const [cargando, setCargando] = useState(true)
  const [modal, setModal] = useState(false)
  const [editando, setEditando] = useState(null)
  const [form, setForm] = useState({ nombre: '', ruc: '', telefono: '', correo: '', direccion: '' })
  const [error, setError] = useState('')
  const { toast, mostrar, cerrar } = useToast()

  const cargar = () => {
    setCargando(true)
    api.get('/proveedores/')
      .then(res => setProveedores(res.data))
      .finally(() => setCargando(false))
  }

  useEffect(() => { cargar() }, [])

  const abrirNuevo = () => {
    setEditando(null)
    setForm({ nombre: '', ruc: '', telefono: '', correo: '', direccion: '' })
    setError('')
    setModal(true)
  }

  const abrirEditar = (prov) => {
    setEditando(prov)
    setForm({
      nombre: prov.nombre || '',
      ruc: prov.ruc || '',
      telefono: prov.telefono || '',
      correo: prov.correo || '',
      direccion: prov.direccion || '',
    })
    setError('')
    setModal(true)
  }

  const cambiar = (campo, valor) => setForm({ ...form, [campo]: valor })

  const guardar = async () => {
    setError('')
    if (!form.nombre.trim()) {
      setError('El nombre es obligatorio.')
      return
    }
    try {
      if (editando) {
        await api.put(`/proveedores/${editando.id}/`, form)
      } else {
        await api.post('/proveedores/', form)
      }
      setModal(false)
      cargar()
      mostrar(editando ? 'Proveedor actualizado correctamente.' : 'Proveedor creado correctamente.')
    } catch {
      setError('No se pudo guardar. Verifica que el RUC no esté repetido.')
    }
  }

  const eliminar = async (prov) => {
    if (!confirm(`¿Eliminar el proveedor "${prov.nombre}"?`)) return
    try {
      await api.delete(`/proveedores/${prov.id}/`)
      cargar()
      mostrar('Proveedor eliminado.')
    } catch {
      alert('No se pudo eliminar el proveedor.')
    }
  }

  return (
    <div className="p-6">
      {/* Encabezado */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1A2E4A]">Proveedores</h1>
          <p className="text-gray-500 text-sm mt-1">Proveedores de materiales</p>
        </div>
        <button
          onClick={abrirNuevo}
          className="bg-[#1A2E4A] hover:bg-[#2E75B6] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
        >
          + Nuevo proveedor
        </button>
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-xl shadow overflow-hidden">
        {cargando ? (
          <div className="text-center py-16 text-gray-400">Cargando...</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-[#1A2E4A] text-white">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Nombre</th>
                <th className="text-left px-4 py-3 font-semibold">RUC</th>
                <th className="text-left px-4 py-3 font-semibold">Teléfono</th>
                <th className="text-left px-4 py-3 font-semibold">Correo</th>
                <th className="text-center px-4 py-3 font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {proveedores.map((p, i) => (
                <tr key={p.id} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                  <td className="px-4 py-3 font-medium text-[#1A2E4A]">{p.nombre}</td>
                  <td className="px-4 py-3 text-gray-600">{p.ruc || '—'}</td>
                  <td className="px-4 py-3 text-gray-600">{p.telefono || '—'}</td>
                  <td className="px-4 py-3 text-gray-600">{p.correo || '—'}</td>
                  <td className="px-4 py-3 text-center space-x-2">
                    <button
                      onClick={() => abrirEditar(p)}
                      className="text-[#2E75B6] hover:underline text-xs font-semibold"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => eliminar(p)}
                      className="text-red-600 hover:underline text-xs font-semibold"
                    >
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal */}
      {modal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center px-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-[#1A2E4A] mb-4">
              {editando ? 'Editar proveedor' : 'Nuevo proveedor'}
            </h2>

            <div className="space-y-3">
              {[
                { campo: 'nombre', label: 'Nombre / Razón social', ph: 'Ej: Cementos Yura' },
                { campo: 'ruc', label: 'RUC', ph: '20100030355' },
                { campo: 'telefono', label: 'Teléfono', ph: '054-123456' },
                { campo: 'correo', label: 'Correo', ph: 'ventas@proveedor.com' },
                { campo: 'direccion', label: 'Dirección', ph: 'Dirección del proveedor' },
              ].map(({ campo, label, ph }) => (
                <div key={campo}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                  <input
                    type="text"
                    value={form[campo]}
                    onChange={(e) => cambiar(campo, e.target.value)}
                    placeholder={ph}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                  />
                </div>
              ))}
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
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Toast */}
      {toast && <Toast mensaje={toast.mensaje} tipo={toast.tipo} onClose={cerrar} />}
    </div>
  )
}