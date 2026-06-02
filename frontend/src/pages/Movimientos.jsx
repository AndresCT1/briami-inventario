import { useEffect, useState } from 'react'
import api from '../api/axios'
import Toast from '../components/Toast'
import Paginacion from '../components/Paginacion'
import { useToast } from '../utils/useToast'

export default function Movimientos() {
  const [movimientos, setMovimientos] = useState([])
  const [productos, setProductos] = useState([])
  const [proveedores, setProveedores] = useState([])
  const [cargando, setCargando] = useState(true)
  const [modal, setModal] = useState(false)
  const [error, setError] = useState('')
  const { toast, mostrar, cerrar } = useToast()

  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroDesde, setFiltroDesde] = useState('')
  const [filtroHasta, setFiltroHasta] = useState('')
  const [pagina, setPagina] = useState(1)
  const porPagina = 10

  const [tipo, setTipo] = useState('ENTRADA')
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10))
  const [nroDocumento, setNroDocumento] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [proveedorId, setProveedorId] = useState('')
  const [detalles, setDetalles] = useState([
    { productoId: '', cantidad: '', precio: '' }
  ])

  const cargar = () => {
    setCargando(true)
    const params = new URLSearchParams()
    if (filtroTipo)  params.append('tipo', filtroTipo)
    if (filtroDesde) params.append('fecha_inicio', filtroDesde)
    if (filtroHasta) params.append('fecha_fin', filtroHasta)
    api.get(`/movimientos/?${params.toString()}`)
      .then(res => setMovimientos(res.data))
      .finally(() => setCargando(false))
  }

  useEffect(() => {
    cargar()
    api.get('/productos/').then(res => setProductos(res.data))
    api.get('/proveedores/').then(res => setProveedores(res.data))
  }, [])

  useEffect(() => {
    cargar()
    setPagina(1)
  }, [filtroTipo, filtroDesde, filtroHasta])

  const limpiarFiltros = () => {
    setFiltroTipo('')
    setFiltroDesde('')
    setFiltroHasta('')
  }

  const abrirNuevo = () => {
    setTipo('ENTRADA')
    setFecha(new Date().toISOString().slice(0, 10))
    setNroDocumento('')
    setObservaciones('')
    setProveedorId('')
    setDetalles([{ productoId: '', cantidad: '', precio: '' }])
    setError('')
    setModal(true)
  }

  const agregarDetalle = () => {
    setDetalles([...detalles, { productoId: '', cantidad: '', precio: '' }])
  }

  const eliminarDetalle = (index) => {
    if (detalles.length === 1) return
    setDetalles(detalles.filter((_, i) => i !== index))
  }

  const cambiarDetalle = (index, campo, valor) => {
    const nuevos = [...detalles]
    nuevos[index][campo] = valor
    setDetalles(nuevos)
  }

  const guardar = async () => {
    setError('')
    const detallesValidos = detalles.filter(d => d.productoId && d.cantidad)
    if (detallesValidos.length === 0) {
      setError('Agrega al menos un producto con cantidad.')
      return
    }
    const detallesData = detallesValidos.map(d => {
      const det = {
        producto:        parseInt(d.productoId),
        cantidad:        parseFloat(d.cantidad),
        precio_unitario: tipo === 'ENTRADA' ? parseFloat(d.precio || 0) : 0,
      }
      if (tipo === 'ENTRADA' && proveedorId) {
        det.proveedor = parseInt(proveedorId)
      }
      return det
    })
    try {
      await api.post('/movimientos/', {
        tipo,
        fecha,
        numero_documento: nroDocumento.trim() || undefined,
        observaciones,
        detalles: detallesData,
      })
      setModal(false)
      cargar()
      api.get('/productos/').then(res => setProductos(res.data))
      mostrar('Movimiento registrado correctamente.')
    } catch (err) {
      const msg = err.response?.data
      if (typeof msg === 'object') {
        const texto = JSON.stringify(msg)
        setError(texto.includes('insuficiente') ? 'Stock insuficiente para uno de los productos.' : 'No se pudo registrar el movimiento.')
      } else {
        setError('No se pudo registrar el movimiento.')
      }
    }
  }

  const colorTipo = (t) => {
    if (t === 'ENTRADA') return 'bg-green-100 text-green-700'
    if (t === 'SALIDA')  return 'bg-red-100 text-red-700'
    return 'bg-amber-100 text-amber-700'
  }

  const hayFiltros = filtroTipo || filtroDesde || filtroHasta
  const totalPaginas = Math.ceil(movimientos.length / porPagina)
  const movimientosPaginados = movimientos.slice((pagina - 1) * porPagina, pagina * porPagina)

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1A2E4A]">Movimientos</h1>
          <p className="text-gray-500 text-sm mt-1">Registro de entradas, salidas y ajustes</p>
        </div>
        <button
          onClick={abrirNuevo}
          className="bg-[#1A2E4A] hover:bg-[#2E75B6] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
        >
          + Nuevo movimiento
        </button>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-xl shadow p-4 mb-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Tipo</label>
            <select
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
            >
              <option value="">Todos</option>
              <option value="ENTRADA">Entrada</option>
              <option value="SALIDA">Salida</option>
              <option value="AJUSTE">Ajuste</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Desde</label>
            <input type="date" value={filtroDesde}
              onChange={(e) => setFiltroDesde(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Hasta</label>
            <input type="date" value={filtroHasta}
              onChange={(e) => setFiltroHasta(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
            />
          </div>
          {hayFiltros && (
            <button onClick={limpiarFiltros}
              className="text-sm text-gray-500 hover:text-red-600 font-medium px-3 py-2 rounded-lg hover:bg-red-50 transition-colors"
            >
              ✕ Limpiar
            </button>
          )}
        </div>
        {hayFiltros && (
          <p className="text-xs text-blue-600 mt-2 font-medium">
            {movimientos.length} resultado{movimientos.length !== 1 ? 's' : ''} encontrado{movimientos.length !== 1 ? 's' : ''}.
          </p>
        )}
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-xl shadow overflow-hidden">
        {cargando ? (
          <div className="text-center py-16 text-gray-400">Cargando...</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-[#1A2E4A] text-white">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Fecha</th>
                <th className="text-center px-4 py-3 font-semibold">Tipo</th>
                <th className="text-left px-4 py-3 font-semibold">Documento</th>
                <th className="text-left px-4 py-3 font-semibold">Producto(s)</th>
                <th className="text-left px-4 py-3 font-semibold">Observaciones</th>
                <th className="text-left px-4 py-3 font-semibold">Usuario</th>
              </tr>
            </thead>
            <tbody>
              {movimientosPaginados.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-10 text-gray-400">
                    {hayFiltros ? 'No hay movimientos con los filtros aplicados.' : 'No hay movimientos registrados.'}
                  </td>
                </tr>
              ) : (
                movimientosPaginados.map((m, i) => (
                  <tr key={m.id} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                    <td className="px-4 py-3">{m.fecha}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${colorTipo(m.tipo)}`}>
                        {m.tipo_display}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#1A2E4A]">{m.numero_documento || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {m.detalles?.map(d => `${d.producto_nombre} (${d.cantidad})`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">{m.observaciones || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{m.usuario_nombre}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        <Paginacion
          pagina={pagina}
          totalPaginas={totalPaginas}
          total={movimientos.length}
          porPagina={porPagina}
          onChange={setPagina}
        />
      </div>

      {/* Modal */}
      {modal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center px-4 z-50 overflow-y-auto py-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl p-6">
            <h2 className="text-lg font-bold text-[#1A2E4A] mb-4">Nuevo movimiento</h2>

            <div className="space-y-3">
              {/* Tipo */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
                <div className="flex gap-2">
                  {['ENTRADA', 'SALIDA', 'AJUSTE'].map(t => (
                    <button key={t} onClick={() => setTipo(t)}
                      className={`flex-1 text-sm font-semibold py-2 rounded-lg border transition-colors ${
                        tipo === t ? 'bg-[#1A2E4A] text-white border-[#1A2E4A]'
                                   : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Fecha */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
                <input type="date" value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>

              {/* Número de documento */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  N.° Documento <span className="text-gray-400 font-normal">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={nroDocumento}
                  onChange={(e) => setNroDocumento(e.target.value)}
                  placeholder="Se genera automáticamente si se deja vacío"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>

              {/* Proveedor solo en entradas */}
              {tipo === 'ENTRADA' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Proveedor</label>
                  <select value={proveedorId} onChange={(e) => setProveedorId(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                  >
                    <option value="">Selecciona un proveedor</option>
                    {proveedores.map(p => (
                      <option key={p.id} value={p.id}>{p.nombre}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Productos múltiples */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Productos ({detalles.length})
                  </label>
                  <button onClick={agregarDetalle}
                    className="text-xs text-[#2E75B6] hover:underline font-semibold"
                  >
                    + Agregar producto
                  </button>
                </div>
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {detalles.map((det, index) => (
                    <div key={index} className="flex gap-2 items-center bg-gray-50 rounded-lg p-2">
                      <select
                        value={det.productoId}
                        onChange={(e) => cambiarDetalle(index, 'productoId', e.target.value)}
                        className="flex-1 border border-gray-300 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                      >
                        <option value="">Selecciona</option>
                        {productos.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.codigo} — {p.nombre} (stock: {p.stock_actual})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        value={det.cantidad}
                        onChange={(e) => cambiarDetalle(index, 'cantidad', e.target.value)}
                        placeholder="Cant."
                        className="w-20 border border-gray-300 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                      />
                      {tipo === 'ENTRADA' && (
                        <input
                          type="number"
                          value={det.precio}
                          onChange={(e) => cambiarDetalle(index, 'precio', e.target.value)}
                          placeholder="S/ unit."
                          className="w-24 border border-gray-300 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                        />
                      )}
                      <button
                        onClick={() => eliminarDetalle(index)}
                        disabled={detalles.length === 1}
                        className="text-red-500 hover:text-red-700 disabled:opacity-30 text-lg leading-none px-1"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Observaciones */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Observaciones</label>
                <input type="text" value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  placeholder="Ej: Salida a obra Paucarpata"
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
              <button onClick={() => setModal(false)}
                className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg"
              >
                Cancelar
              </button>
              <button onClick={guardar}
                className="px-4 py-2 text-sm font-semibold bg-[#1A2E4A] hover:bg-[#2E75B6] text-white rounded-lg"
              >
                Registrar
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast mensaje={toast.mensaje} tipo={toast.tipo} onClose={cerrar} />}
    </div>
  )
}
