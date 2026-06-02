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
  const [guardando, setGuardando] = useState(false)
  const [paso, setPaso] = useState('form') // 'form' | 'confirmar'
  const [dropdownAbierto, setDropdownAbierto] = useState(null)
  const { toast, mostrar, cerrar } = useToast()

  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroDesde, setFiltroDesde] = useState('')
  const [filtroHasta, setFiltroHasta] = useState('')
  const [pagina, setPagina] = useState(1)
  const porPagina = 10

  const [tipo, setTipo] = useState('ENTRADA')
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10))
  const [observaciones, setObservaciones] = useState('')
  const [proveedorId, setProveedorId] = useState('')
  const [detalles, setDetalles] = useState([
    { productoId: '', busqueda: '', cantidad: '', precio: '' }
  ])

  const cargar = () => {
    setCargando(true)
    const params = new URLSearchParams()
    if (filtroTipo)  params.append('tipo', filtroTipo)
    if (filtroDesde) params.append('fecha_inicio', filtroDesde)
    if (filtroHasta) params.append('fecha_fin', filtroHasta)
    api.get(`/movimientos/?page_size=200&${params.toString()}`)
      .then(res => setMovimientos(res.data.results ?? res.data))
      .finally(() => setCargando(false))
  }

  useEffect(() => {
    cargar()
    api.get('/productos/?page_size=200').then(res => setProductos(res.data.results ?? res.data))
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
    setObservaciones('')
    setProveedorId('')
    setDetalles([{ productoId: '', busqueda: '', cantidad: '', precio: '' }])
    setError('')
    setPaso('form')
    setModal(true)
  }

  const cerrarModal = () => {
    setModal(false)
    setPaso('form')
    setDropdownAbierto(null)
  }

  // ── Autocomplete helpers ──────────────────────────────────────────
  const filtrarProductos = (texto) => {
    if (!texto.trim()) return []
    const q = texto.toLowerCase()
    return productos
      .filter(p => p.nombre.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q))
      .slice(0, 8)
  }

  const buscarProducto = (index, texto) => {
    const nuevos = [...detalles]
    nuevos[index].busqueda = texto
    nuevos[index].productoId = ''
    setDetalles(nuevos)
    setDropdownAbierto(index)
  }

  const seleccionarProducto = (index, producto) => {
    const nuevos = [...detalles]
    nuevos[index].productoId = producto.id
    nuevos[index].busqueda = `${producto.codigo} — ${producto.nombre}`
    setDetalles(nuevos)
    setDropdownAbierto(null)
  }

  const agregarDetalle = () => {
    setDetalles([...detalles, { productoId: '', busqueda: '', cantidad: '', precio: '' }])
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

  // ── Paso 1: validar y mostrar confirmación ────────────────────────
  const solicitarConfirmacion = () => {
    setError('')
    const validos = detalles.filter(d => d.productoId && d.cantidad)
    if (validos.length === 0) {
      setError('Selecciona al menos un producto con cantidad.')
      return
    }
    if (tipo === 'ENTRADA') {
      const sinPrecio = validos.find(d => !parseFloat(d.precio || 0))
      if (sinPrecio) {
        setError('Todas las entradas requieren precio unitario.')
        return
      }
    }
    setPaso('confirmar')
  }

  // ── Paso 2: confirmar y enviar ────────────────────────────────────
  const confirmarYGuardar = async () => {
    const detallesData = detalles
      .filter(d => d.productoId && d.cantidad)
      .map(d => {
        const det = {
          producto:        parseInt(d.productoId),
          cantidad:        parseFloat(d.cantidad),
          precio_unitario: tipo === 'ENTRADA' ? parseFloat(d.precio || 0) : 0,
        }
        if (tipo === 'ENTRADA' && proveedorId) det.proveedor = parseInt(proveedorId)
        return det
      })

    setGuardando(true)
    try {
      const res = await api.post('/movimientos/', {
        tipo,
        fecha,
        observaciones,
        detalles: detallesData,
      })
      const nroDoc = res.data.numero_documento
      cerrarModal()
      cargar()
      api.get('/productos/?page_size=200').then(r => setProductos(r.data.results ?? r.data))
      mostrar(`Movimiento registrado — Documento: ${nroDoc}`)
    } catch (err) {
      const data = err.response?.data
      let mensaje = 'No se pudo registrar el movimiento.'
      if (data) {
        if (typeof data === 'string') {
          mensaje = data
        } else if (data.non_field_errors) {
          mensaje = Array.isArray(data.non_field_errors)
            ? data.non_field_errors.join(' ')
            : data.non_field_errors
        } else if (data.detail) {
          mensaje = data.detail
        } else if (data.detalles) {
          mensaje = Array.isArray(data.detalles) ? data.detalles.join(' ') : String(data.detalles)
        } else {
          const primero = Object.values(data).flat()[0]
          if (primero) mensaje = String(primero)
        }
      }
      setError(mensaje)
      setPaso('form')
    } finally {
      setGuardando(false)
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
                    <td className="px-4 py-3">
                      <span className="inline-block font-mono font-bold text-xs tracking-widest bg-gray-100 text-gray-700 px-2.5 py-1 rounded-md">
                        {m.numero_documento || '—'}
                      </span>
                    </td>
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

            {/* ── PASO 1: Formulario ── */}
            {paso === 'form' && (
              <>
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

                  {/* Aviso ajuste */}
                  {tipo === 'AJUSTE' && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">
                      <strong>⚠ Ajuste de inventario:</strong> La cantidad ingresada <strong>reemplaza</strong> el stock actual del producto (no suma ni resta). Úsalo para corregir diferencias tras un conteo físico.
                    </div>
                  )}

                  {/* Proveedor */}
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

                  {/* Productos con autocompletar */}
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
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {detalles.map((det, index) => {
                        const prodSeleccionado = productos.find(p => p.id == det.productoId)
                        const sugerencias = filtrarProductos(det.busqueda)
                        return (
                          <div key={index} className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2">

                            {/* Fila 1: buscador */}
                            <div className="relative">
                              <div className="relative">
                                <input
                                  type="text"
                                  value={det.busqueda}
                                  onChange={(e) => buscarProducto(index, e.target.value)}
                                  onFocus={() => det.busqueda && setDropdownAbierto(index)}
                                  onBlur={() => setTimeout(() => setDropdownAbierto(null), 200)}
                                  placeholder="Escribe el nombre o código del producto..."
                                  className={`w-full border rounded-lg pl-3 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A] ${
                                    det.productoId
                                      ? 'border-green-400 bg-green-50 text-green-900 font-medium'
                                      : 'border-gray-300 bg-white'
                                  }`}
                                />
                                {/* Botón limpiar selección */}
                                {det.busqueda && (
                                  <button
                                    type="button"
                                    onMouseDown={() => {
                                      cambiarDetalle(index, 'busqueda', '')
                                      cambiarDetalle(index, 'productoId', '')
                                    }}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 text-lg leading-none"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>

                              {/* Dropdown de sugerencias */}
                              {dropdownAbierto === index && sugerencias.length > 0 && (
                                <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden">
                                  <div className="px-3 py-1.5 bg-gray-50 border-b border-gray-100">
                                    <span className="text-xs text-gray-400 font-medium">
                                      {sugerencias.length} resultado{sugerencias.length !== 1 ? 's' : ''}
                                    </span>
                                  </div>
                                  <div className="max-h-52 overflow-y-auto divide-y divide-gray-100">
                                    {sugerencias.map(p => (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onMouseDown={() => seleccionarProducto(index, p)}
                                        className="w-full text-left px-3 py-3 hover:bg-blue-50 transition-colors group"
                                      >
                                        {/* Línea 1: código + nombre */}
                                        <div className="flex items-center gap-2 mb-1">
                                          <span className="inline-block bg-gray-100 group-hover:bg-blue-100 text-gray-600 group-hover:text-blue-800 font-mono font-bold text-xs px-2 py-0.5 rounded transition-colors">
                                            {p.codigo}
                                          </span>
                                          <span className="text-sm font-semibold text-gray-800 truncate">
                                            {p.nombre}
                                          </span>
                                        </div>
                                        {/* Línea 2: stock + categoría */}
                                        <div className="flex items-center gap-3 pl-0.5">
                                          <span className={`text-xs font-medium flex items-center gap-1 ${
                                            p.bajo_minimo ? 'text-red-600' : 'text-green-600'
                                          }`}>
                                            <span className={`w-1.5 h-1.5 rounded-full inline-block ${
                                              p.bajo_minimo ? 'bg-red-500' : 'bg-green-500'
                                            }`} />
                                            Stock: {p.stock_actual} {p.unidad_medida}
                                            {p.bajo_minimo && ' — bajo mínimo'}
                                          </span>
                                          <span className="text-xs text-gray-400">
                                            {p.categoria_nombre}
                                          </span>
                                        </div>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Sin resultados */}
                              {dropdownAbierto === index && det.busqueda.trim().length >= 2 && sugerencias.length === 0 && (
                                <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl px-4 py-3">
                                  <p className="text-sm text-gray-500">
                                    Sin resultados para <strong>"{det.busqueda}"</strong>
                                  </p>
                                  <p className="text-xs text-gray-400 mt-0.5">Prueba con otro nombre o código.</p>
                                </div>
                              )}
                            </div>

                            {/* Fila 2: cantidad + precio + eliminar */}
                            <div className="flex gap-2 items-center">
                              {prodSeleccionado && (
                                <span className="text-xs text-gray-500 flex-1 truncate">
                                  Unidad: <strong>{prodSeleccionado.unidad_medida}</strong>
                                  {tipo !== 'ENTRADA' && (
                                    <span className="ml-2">
                                      Disponible: <strong className={prodSeleccionado.bajo_minimo ? 'text-red-600' : 'text-green-700'}>
                                        {prodSeleccionado.stock_actual}
                                      </strong>
                                    </span>
                                  )}
                                </span>
                              )}
                              {!prodSeleccionado && (
                                <span className="flex-1 text-xs text-gray-400 italic">
                                  Selecciona un producto
                                </span>
                              )}
                              <input
                                type="number"
                                value={det.cantidad}
                                onChange={(e) => cambiarDetalle(index, 'cantidad', e.target.value)}
                                placeholder="Cantidad"
                                min="0.01"
                                step="0.01"
                                disabled={!det.productoId}
                                className="w-24 border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-[#1A2E4A] disabled:opacity-40 disabled:cursor-not-allowed"
                              />
                              {tipo === 'ENTRADA' && (
                                <input
                                  type="number"
                                  value={det.precio}
                                  onChange={(e) => cambiarDetalle(index, 'precio', e.target.value)}
                                  placeholder="S/ unit."
                                  min="0.01"
                                  step="0.01"
                                  disabled={!det.productoId}
                                  className="w-24 border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-[#1A2E4A] disabled:opacity-40 disabled:cursor-not-allowed"
                                />
                              )}
                              <button
                                onClick={() => eliminarDetalle(index)}
                                disabled={detalles.length === 1}
                                className="w-8 h-8 flex items-center justify-center rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-25 disabled:cursor-not-allowed transition-colors text-lg"
                              >
                                ×
                              </button>
                            </div>

                          </div>
                        )
                      })}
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
                  <button onClick={cerrarModal}
                    className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg"
                  >
                    Cancelar
                  </button>
                  <button onClick={solicitarConfirmacion}
                    className="px-4 py-2 text-sm font-semibold bg-[#1A2E4A] hover:bg-[#2E75B6] text-white rounded-lg"
                  >
                    Revisar →
                  </button>
                </div>
              </>
            )}

            {/* ── PASO 2: Confirmación ── */}
            {paso === 'confirmar' && (
              <>
                <h2 className="text-lg font-bold text-[#1A2E4A] mb-1">Confirmar movimiento</h2>
                <p className="text-sm text-gray-500 mb-4">Revisa los datos antes de registrar. Esta acción no se puede deshacer.</p>

                {/* Datos generales */}
                <div className="bg-gray-50 rounded-xl border border-gray-200 divide-y divide-gray-100 mb-4 text-sm">
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-gray-500">Tipo</span>
                    <span className={`font-semibold text-xs px-3 py-1 rounded-full ${colorTipo(tipo)}`}>{tipo}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-gray-500">Fecha</span>
                    <span className="font-medium">{fecha}</span>
                  </div>
                  {tipo === 'ENTRADA' && proveedorId && (
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <span className="text-gray-500">Proveedor</span>
                      <span className="font-medium">{proveedores.find(p => p.id == proveedorId)?.nombre}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-gray-500">N° Documento</span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse inline-block" />
                      Se asignará al confirmar
                    </span>
                  </div>
                  {observaciones && (
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <span className="text-gray-500">Observaciones</span>
                      <span className="font-medium text-right max-w-xs">{observaciones}</span>
                    </div>
                  )}
                </div>

                {/* Tabla de productos */}
                <div className="border border-gray-200 rounded-xl overflow-hidden mb-4">
                  <table className="w-full text-xs">
                    <thead className="bg-[#1A2E4A] text-white">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Producto</th>
                        <th className="text-right px-3 py-2 font-semibold">Cantidad</th>
                        {tipo === 'ENTRADA' && (
                          <th className="text-right px-3 py-2 font-semibold">P. Unitario</th>
                        )}
                        {tipo === 'ENTRADA' && (
                          <th className="text-right px-3 py-2 font-semibold">Subtotal</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {detalles.filter(d => d.productoId && d.cantidad).map((d, i) => {
                        const prod = productos.find(p => p.id == d.productoId)
                        const subtotal = parseFloat(d.cantidad || 0) * parseFloat(d.precio || 0)
                        return (
                          <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                            <td className="px-3 py-2">
                              <span className="font-semibold text-[#1A2E4A]">{prod?.codigo}</span>
                              <span className="text-gray-600 ml-1">{prod?.nombre}</span>
                            </td>
                            <td className="px-3 py-2 text-right font-medium">
                              {d.cantidad} {prod?.unidad_medida}
                            </td>
                            {tipo === 'ENTRADA' && (
                              <td className="px-3 py-2 text-right">S/ {parseFloat(d.precio || 0).toFixed(2)}</td>
                            )}
                            {tipo === 'ENTRADA' && (
                              <td className="px-3 py-2 text-right font-semibold text-amber-600">
                                S/ {subtotal.toFixed(2)}
                              </td>
                            )}
                          </tr>
                        )
                      })}
                      {tipo === 'ENTRADA' && (
                        <tr className="bg-[#1A2E4A] text-white">
                          <td colSpan="3" className="px-3 py-2 text-right font-semibold text-xs">Total</td>
                          <td className="px-3 py-2 text-right font-bold">
                            S/ {detalles
                              .filter(d => d.productoId && d.cantidad)
                              .reduce((acc, d) => acc + parseFloat(d.cantidad || 0) * parseFloat(d.precio || 0), 0)
                              .toFixed(2)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-lg mb-4">
                    {error}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button onClick={() => { setPaso('form'); setError('') }}
                    className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-lg"
                  >
                    ← Volver
                  </button>
                  <button onClick={confirmarYGuardar} disabled={guardando}
                    className="px-5 py-2 text-sm font-semibold bg-green-700 hover:bg-green-800 text-white rounded-lg disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {guardando ? 'Registrando...' : 'Confirmar y registrar'}
                  </button>
                </div>
              </>
            )}

          </div>
        </div>
      )}

      {toast && <Toast mensaje={toast.mensaje} tipo={toast.tipo} onClose={cerrar} />}
    </div>
  )
}
