import { useEffect, useState } from 'react'
import api from '../api/axios'
import { useAuth } from '../context/AuthContext'
import Toast from '../components/Toast'
import Paginacion from '../components/Paginacion'
import { useToast } from '../utils/useToast'

const UNIDADES = [
  { value: 'UND', label: 'Unidad' },
  { value: 'KG',  label: 'Kilogramo' },
  { value: 'TON', label: 'Tonelada' },
  { value: 'M',   label: 'Metro' },
  { value: 'M2',  label: 'Metro cuadrado' },
  { value: 'M3',  label: 'Metro cúbico' },
  { value: 'L',   label: 'Litro' },
  { value: 'BOL', label: 'Bolsa' },
  { value: 'VAR', label: 'Varilla' },
  { value: 'PLN', label: 'Plancha' },
  { value: 'GLN', label: 'Galón' },
  { value: 'CAJ', label: 'Caja' },
]

export default function Productos() {
  const { usuario } = useAuth()
  const esAdmin = usuario?.rol === 'ADMIN'
  const { toast, mostrar, cerrar } = useToast()

  const [productos, setProductos] = useState([])
  const [categorias, setCategorias] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const [cargando, setCargando] = useState(true)
  const [modal, setModal] = useState(false)
  const [editando, setEditando] = useState(null)
  const [error, setError] = useState('')
  const [pagina, setPagina] = useState(1)
  const porPagina = 15

  const [form, setForm] = useState({
    codigo: '', nombre: '', categoria: '',
    unidad_medida: 'UND', stock_minimo: ''
  })

  const cargar = () => {
    setCargando(true)
    api.get('/productos/')
      .then(res => setProductos(res.data))
      .finally(() => setCargando(false))
  }

  useEffect(() => {
    cargar()
    api.get('/categorias/').then(res => setCategorias(res.data))
  }, [])

  const filtrados = productos.filter(p =>
    p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
    p.codigo.toLowerCase().includes(busqueda.toLowerCase())
  )

  useEffect(() => { setPagina(1) }, [busqueda])

  const totalPaginas = Math.ceil(filtrados.length / porPagina)
  const productosPaginados = filtrados.slice((pagina - 1) * porPagina, pagina * porPagina)

  const abrirNuevo = () => {
    setEditando(null)
    setForm({ codigo: '', nombre: '', categoria: '', unidad_medida: 'UND', stock_minimo: '' })
    setError('')
    setModal(true)
  }

  const abrirEditar = (p) => {
    setEditando(p)
    setForm({
      codigo: p.codigo,
      nombre: p.nombre,
      categoria: p.categoria,
      unidad_medida: p.unidad_medida,
      stock_minimo: p.stock_minimo,
    })
    setError('')
    setModal(true)
  }

  const cambiar = (campo, valor) => setForm({ ...form, [campo]: valor })

  const guardar = async () => {
    setError('')
    if (!form.codigo.trim() || !form.nombre.trim() || !form.categoria) {
      setError('Código, nombre y categoría son obligatorios.')
      return
    }
    try {
      if (editando) {
        await api.patch(`/productos/${editando.id}/`, {
          nombre: form.nombre,
          categoria: form.categoria,
          unidad_medida: form.unidad_medida,
          stock_minimo: form.stock_minimo || 0,
        })
      } else {
        await api.post('/productos/', {
          ...form,
          stock_minimo: form.stock_minimo || 0,
        })
      }
      setModal(false)
      cargar()
      mostrar(editando ? 'Producto actualizado correctamente.' : 'Producto creado correctamente.')
    } catch {
      setError('No se pudo guardar. Verifica que el código no esté repetido.')
    }
  }

  const desactivar = async (p) => {
    if (!confirm(`¿Desactivar el producto "${p.nombre}"?\n\nEl historial del Kardex se conserva.`)) return
    try {
      await api.delete(`/productos/${p.id}/`)
      cargar()
      mostrar('Producto desactivado correctamente.')
    } catch {
      mostrar('No se pudo desactivar el producto.', 'error')
    }
  }

  return (
    <div className="p-6">
      {/* Encabezado */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1A2E4A]">Productos</h1>
          <p className="text-gray-500 text-sm mt-1">Catálogo de materiales del inventario</p>
        </div>
        {esAdmin && (
          <button
            onClick={abrirNuevo}
            className="bg-[#1A2E4A] hover:bg-[#2E75B6] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
          >
            + Nuevo producto
          </button>
        )}
      </div>

      {/* Buscador */}
      <div className="mb-4">
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre o código..."
          className="w-full sm:w-80 border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
        />
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-xl shadow overflow-hidden">
        {cargando ? (
          <div className="text-center py-16 text-gray-400">Cargando...</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-[#1A2E4A] text-white">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Código</th>
                <th className="text-left px-4 py-3 font-semibold">Nombre</th>
                <th className="text-left px-4 py-3 font-semibold">Categoría</th>
                <th className="text-left px-4 py-3 font-semibold">Unidad</th>
                <th className="text-center px-4 py-3 font-semibold">Stock</th>
                <th className="text-center px-4 py-3 font-semibold">Mínimo</th>
                <th className="text-right px-4 py-3 font-semibold">Costo Prom.</th>
                <th className="text-center px-4 py-3 font-semibold">Estado</th>
                {esAdmin && (
                  <th className="text-center px-4 py-3 font-semibold">Acciones</th>
                )}
              </tr>
            </thead>
            <tbody>
              {productosPaginados.length === 0 ? (
                <tr>
                  <td colSpan={esAdmin ? 9 : 8} className="text-center py-10 text-gray-400">
                    No se encontraron productos.
                  </td>
                </tr>
              ) : (
                productosPaginados.map((p, i) => (
                  <tr key={p.id} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                    <td className="px-4 py-3 font-medium text-[#1A2E4A]">{p.codigo}</td>
                    <td className="px-4 py-3">{p.nombre}</td>
                    <td className="px-4 py-3 text-gray-600">{p.categoria_nombre}</td>
                    <td className="px-4 py-3 text-gray-600">{p.unidad_medida}</td>
                    <td className="px-4 py-3 text-center font-semibold">{p.stock_actual}</td>
                    <td className="px-4 py-3 text-center text-gray-500">{p.stock_minimo}</td>
                    <td className="px-4 py-3 text-right">S/ {Number(p.costo_promedio).toFixed(2)}</td>
                    <td className="px-4 py-3 text-center">
                      {p.bajo_minimo ? (
                        <span className="inline-block bg-red-100 text-red-700 text-xs font-semibold px-2.5 py-1 rounded-full">
                          ⚠ Bajo mínimo
                        </span>
                      ) : (
                        <span className="inline-block bg-green-100 text-green-700 text-xs font-semibold px-2.5 py-1 rounded-full">
                          ✔ OK
                        </span>
                      )}
                    </td>
                    {esAdmin && (
                      <td className="px-4 py-3 text-center space-x-2">
                        <button
                          onClick={() => abrirEditar(p)}
                          className="text-[#2E75B6] hover:underline text-xs font-semibold"
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => desactivar(p)}
                          className="text-red-600 hover:underline text-xs font-semibold"
                        >
                          Desactivar
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        <Paginacion
          pagina={pagina}
          totalPaginas={totalPaginas}
          total={filtrados.length}
          porPagina={porPagina}
          onChange={setPagina}
        />
      </div>

      {/* Resumen */}
      {!cargando && (
        <p className="text-gray-400 text-xs mt-3">
          Mostrando {filtrados.length} de {productos.length} productos
        </p>
      )}

      {/* Modal */}
      {modal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center px-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-[#1A2E4A] mb-1">
              {editando ? 'Editar producto' : 'Nuevo producto'}
            </h2>
            {editando && (
              <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
                ⚠ El stock y el costo promedio solo se modifican registrando movimientos.
              </p>
            )}

            <div className="space-y-3 mt-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Código</label>
                <input
                  type="text"
                  value={form.codigo}
                  onChange={(e) => cambiar('codigo', e.target.value)}
                  disabled={!!editando}
                  placeholder="Ej: CEM-002"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A] disabled:bg-gray-100 disabled:text-gray-400"
                />
                {editando && (
                  <p className="text-xs text-gray-400 mt-1">El código no se puede cambiar.</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
                <input
                  type="text"
                  value={form.nombre}
                  onChange={(e) => cambiar('nombre', e.target.value)}
                  placeholder="Ej: Cemento Yura 42.5kg"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Categoría</label>
                <select
                  value={form.categoria}
                  onChange={(e) => cambiar('categoria', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                >
                  <option value="">Selecciona una categoría</option>
                  {categorias.map(c => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Unidad de medida</label>
                <select
                  value={form.unidad_medida}
                  onChange={(e) => cambiar('unidad_medida', e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                >
                  {UNIDADES.map(u => (
                    <option key={u.value} value={u.value}>{u.label} ({u.value})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Stock mínimo</label>
                <input
                  type="number"
                  value={form.stock_minimo}
                  onChange={(e) => cambiar('stock_minimo', e.target.value)}
                  placeholder="0"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
                <p className="text-xs text-gray-400 mt-1">
                  El sistema alertará cuando el stock llegue a este nivel.
                </p>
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

      {toast && <Toast mensaje={toast.mensaje} tipo={toast.tipo} onClose={cerrar} />}
    </div>
  )
}
