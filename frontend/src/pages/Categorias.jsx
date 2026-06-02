import { useEffect, useState } from 'react'
import api from '../api/axios'
import Toast from '../components/Toast'
import ConfirmModal from '../components/ConfirmModal'
import { useToast } from '../utils/useToast'

export default function Categorias() {
  const [categorias, setCategorias] = useState([])
  const [cargando, setCargando] = useState(true)
  const [modal, setModal] = useState(false)
  const [editando, setEditando] = useState(null)
  const [nombre, setNombre] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [prefijo, setPrefijo] = useState('')
  const [error, setError]   = useState('')
  const [confirmElim, setConfirmElim] = useState(null)

  const generarPrefijo = (texto) => {
    const limpio = texto.normalize('NFD').replace(/[̀-ͯ]/g, '')
    return limpio.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X')
  }
  const { toast, mostrar, cerrar } = useToast()

  const cargar = () => {
    setCargando(true)
    api.get('/categorias/')
      .then(res => setCategorias(res.data))
      .finally(() => setCargando(false))
  }

  useEffect(() => { cargar() }, [])

  const abrirNuevo = () => {
    setEditando(null)
    setNombre('')
    setDescripcion('')
    setPrefijo('')
    setError('')
    setModal(true)
  }

  const abrirEditar = (cat) => {
    setEditando(cat)
    setNombre(cat.nombre)
    setDescripcion(cat.descripcion || '')
    setPrefijo(cat.prefijo || '')
    setError('')
    setModal(true)
  }

  const handleNombreChange = (val) => {
    setNombre(val)
    if (!editando) setPrefijo(generarPrefijo(val))
  }

  const guardar = async () => {
    setError('')
    if (!nombre.trim()) {
      setError('El nombre es obligatorio.')
      return
    }
    if (!prefijo.trim() || prefijo.length < 2) {
      setError('El prefijo debe tener al menos 2 caracteres.')
      return
    }
    const prefijoFinal = prefijo.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)
    try {
      if (editando) {
        await api.put(`/categorias/${editando.id}/`, { nombre, descripcion, prefijo: prefijoFinal })
      } else {
        await api.post('/categorias/', { nombre, descripcion, prefijo: prefijoFinal })
      }
      setModal(false)
      cargar()
      mostrar(editando ? 'Categoría actualizada correctamente.' : 'Categoría creada correctamente.')
    } catch {
      setError('No se pudo guardar la categoría.')
    }
  }

  const eliminar = (cat) => setConfirmElim(cat)

  const confirmarEliminar = async () => {
    try {
      await api.delete(`/categorias/${confirmElim.id}/`)
      cargar()
      mostrar('Categoría eliminada.')
    } catch {
      mostrar('No se puede eliminar: tiene productos asociados.', 'error')
    } finally {
      setConfirmElim(null)
    }
  }

  return (
    <div className="p-6">
      {/* Encabezado */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1A2E4A]">Categorías</h1>
          <p className="text-gray-500 text-sm mt-1">Clasificación de los productos</p>
        </div>
        <button
          onClick={abrirNuevo}
          className="bg-[#1A2E4A] hover:bg-[#2E75B6] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
        >
          + Nueva categoría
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
                <th className="text-center px-4 py-3 font-semibold">Prefijo</th>
                <th className="text-left px-4 py-3 font-semibold">Descripción</th>
                <th className="text-center px-4 py-3 font-semibold">Productos</th>
                <th className="text-center px-4 py-3 font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {categorias.map((c, i) => (
                <tr key={c.id} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                  <td className="px-4 py-3 font-medium text-[#1A2E4A]">{c.nombre}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="inline-block bg-[#EBF3FB] text-[#1A2E4A] text-xs font-black px-2.5 py-1 rounded-md tracking-widest">
                      {c.prefijo}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{c.descripcion || '—'}</td>
                  <td className="px-4 py-3 text-center">{c.total_productos}</td>
                  <td className="px-4 py-3 text-center space-x-2">
                    <button
                      onClick={() => abrirEditar(c)}
                      className="text-[#2E75B6] hover:underline text-xs font-semibold"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => eliminar(c)}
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
              {editando ? 'Editar categoría' : 'Nueva categoría'}
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
                <input
                  type="text"
                  value={nombre}
                  onChange={(e) => handleNombreChange(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                  placeholder="Ej: Cemento y Cal"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Prefijo para códigos
                  <span className="text-gray-400 font-normal ml-1">(2–5 letras, se auto-genera)</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={prefijo}
                    onChange={(e) => setPrefijo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))}
                    maxLength={5}
                    className="w-28 border border-gray-300 rounded-lg px-3 py-2 text-sm font-bold tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-[#1A2E4A] uppercase"
                    placeholder="CEM"
                  />
                  <span className="text-xs text-gray-400">
                    Los productos de esta categoría serán: <strong className="text-[#1A2E4A]">{prefijo || '???'}-001</strong>, <strong className="text-[#1A2E4A]">{prefijo || '???'}-002</strong>...
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
                <textarea
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  rows="3"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                  placeholder="Descripción opcional"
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
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      <ConfirmModal
        isOpen={!!confirmElim}
        titulo="¿Eliminar categoría?"
        mensaje={confirmElim ? `Se eliminará "${confirmElim.nombre}". Solo es posible si no tiene productos activos.` : ''}
        onConfirm={confirmarEliminar}
        onCancel={() => setConfirmElim(null)}
        labelOk="Sí, eliminar"
      />
      {toast && <Toast mensaje={toast.mensaje} tipo={toast.tipo} onClose={cerrar} />}
    </div>
  )
}