import { useEffect, useState } from 'react'
import api from '../api/axios'

export default function Kardex() {
  const [productos, setProductos] = useState([])
  const [productoId, setProductoId] = useState('')
  const [data, setData] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [filtroDesde, setFiltroDesde] = useState('')
  const [filtroHasta, setFiltroHasta] = useState('')

  useEffect(() => {
    api.get('/productos/?page_size=200').then(res => setProductos(res.data.results ?? res.data))
  }, [])

  const consultar = (id = productoId, desde = filtroDesde, hasta = filtroHasta) => {
    if (!id) { setData(null); return }
    setCargando(true)
    const params = new URLSearchParams()
    if (desde) params.append('fecha_inicio', desde)
    if (hasta) params.append('fecha_fin', hasta)
    api.get(`/productos/${id}/kardex/?${params.toString()}`)
      .then(res => setData(res.data))
      .finally(() => setCargando(false))
  }

  const limpiarFiltros = () => {
    setFiltroDesde('')
    setFiltroHasta('')
    consultar(productoId, '', '')
  }

  const colorTipo = (t) => {
    if (t === 'ENTRADA') return 'bg-green-100 text-green-700'
    if (t === 'SALIDA')  return 'bg-red-100 text-red-700'
    return 'bg-amber-100 text-amber-700'
  }

  const hayFiltros = filtroDesde || filtroHasta

  const descargar = async (url, nombreArchivo) => {
  try {
      const response = await api.get(url, { responseType: 'blob' })
      const blob = new Blob([response.data])
      const link = document.createElement('a')
      link.href = window.URL.createObjectURL(blob)
      link.download = nombreArchivo
      link.click()
      window.URL.revokeObjectURL(link.href)
    } catch {
      alert('No se pudo descargar el archivo.')
    }
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#1A2E4A]">Kardex</h1>
        <p className="text-gray-500 text-sm mt-1">Historial de movimientos por producto</p>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-xl shadow p-4 mb-4">
        <div className="flex flex-wrap gap-3 items-end">
          {/* Selector producto */}
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-gray-500 mb-1">Producto</label>
            <select
              value={productoId}
              onChange={(e) => {
                setProductoId(e.target.value)
                consultar(e.target.value, filtroDesde, filtroHasta)
              }}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
            >
              <option value="">Selecciona un producto</option>
              {productos.map(p => (
                <option key={p.id} value={p.id}>
                  {p.codigo} — {p.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Desde */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Desde</label>
            <input
              type="date"
              value={filtroDesde}
              onChange={(e) => {
                setFiltroDesde(e.target.value)
                consultar(productoId, e.target.value, filtroHasta)
              }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
            />
          </div>

          {/* Hasta */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Hasta</label>
            <input
              type="date"
              value={filtroHasta}
              onChange={(e) => {
                setFiltroHasta(e.target.value)
                consultar(productoId, filtroDesde, e.target.value)
              }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
            />
          </div>

          {/* Limpiar filtros de fecha */}
          {hayFiltros && (
            <button
              onClick={limpiarFiltros}
              className="text-sm text-gray-500 hover:text-red-600 font-medium px-3 py-2 rounded-lg hover:bg-red-50 transition-colors"
            >
              ✕ Limpiar fechas
            </button>
          )}
        </div>
      </div>

      {/* Tarjetas resumen */}
      {data && (
        <div className="mb-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-3">
            <div className="bg-white rounded-xl shadow p-4">
              <p className="text-gray-500 text-xs font-medium">Producto</p>
              <p className="text-sm font-bold text-[#1A2E4A] mt-1 truncate">{data.producto.nombre}</p>
              <p className="text-xs text-gray-400">{data.producto.unidad_medida}</p>
            </div>
            <div className="bg-white rounded-xl shadow p-4">
              <p className="text-gray-500 text-xs font-medium">Stock Actual</p>
              <p className="text-2xl font-bold text-[#1A2E4A]">{data.producto.stock_actual}</p>
            </div>
            <div className="bg-white rounded-xl shadow p-4">
              <p className="text-gray-500 text-xs font-medium">Costo Promedio</p>
              <p className="text-2xl font-bold text-[#2E75B6]">
                S/ {Number(data.producto.costo_promedio).toFixed(2)}
              </p>
            </div>
            <div className="bg-white rounded-xl shadow p-4">
              <p className="text-gray-500 text-xs font-medium">Valorización Total</p>
              <p className="text-2xl font-bold text-amber-600">
                S/ {Number(data.producto.valorizacion).toFixed(2)}
              </p>
            </div>
          </div>

          {/* Botones exportar */}
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => descargar(`/reportes/kardex/${productoId}/pdf/`, `kardex_${data.producto.codigo}.pdf`)}
              className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
            >
              ↓ PDF
            </button>
            <button
              onClick={() => descargar(`/reportes/kardex/${productoId}/excel/`, `kardex_${data.producto.codigo}.xlsx`)}
              className="bg-green-700 hover:bg-green-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
            >
              ↓ Excel
            </button>
          </div>
        </div>
      )}

      {/* Tabla Kardex */}
      {cargando ? (
        <div className="text-center py-16 text-gray-400">Cargando...</div>
      ) : data ? (
        <div className="bg-white rounded-xl shadow overflow-hidden">
          {hayFiltros && (
            <div className="px-4 py-2 bg-blue-50 border-b border-blue-100">
              <p className="text-xs text-blue-600 font-medium">
                Mostrando {data.kardex.length} movimiento{data.kardex.length !== 1 ? 's' : ''} en el período seleccionado.
              </p>
            </div>
          )}
          <table className="w-full text-sm">
            <thead className="bg-[#1A2E4A] text-white">
              <tr>
                <th className="text-left px-3 py-3 font-semibold">Fecha</th>
                <th className="text-center px-3 py-3 font-semibold">Tipo</th>
                <th className="text-left px-3 py-3 font-semibold">Documento</th>
                <th className="text-left px-3 py-3 font-semibold">Proveedor</th>
                <th className="text-right px-3 py-3 font-semibold">Cantidad</th>
                <th className="text-right px-3 py-3 font-semibold">P. Unit.</th>
                <th className="text-right px-3 py-3 font-semibold">Saldo Ant.</th>
                <th className="text-right px-3 py-3 font-semibold">Saldo</th>
                <th className="text-right px-3 py-3 font-semibold">Valorización</th>
                <th className="text-left px-3 py-3 font-semibold">Usuario</th>
              </tr>
            </thead>
            <tbody>
              {data.kardex.length === 0 ? (
                <tr>
                  <td colSpan="10" className="text-center py-10 text-gray-400">
                    No hay movimientos en el período seleccionado.
                  </td>
                </tr>
              ) : (
                data.kardex.map((k, i) => (
                  <tr key={k.id} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                    <td className="px-3 py-3">{k.fecha}</td>
                    <td className="px-3 py-3 text-center">
                      <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full ${colorTipo(k.tipo)}`}>
                        {k.tipo_display}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-medium text-[#1A2E4A]">{k.numero_documento || '—'}</td>
                    <td className="px-3 py-3 text-gray-500 text-xs">{k.proveedor_nombre || '—'}</td>
                    <td className="px-3 py-3 text-right font-medium">{k.cantidad}</td>
                    <td className="px-3 py-3 text-right">S/ {Number(k.precio_unitario).toFixed(2)}</td>
                    <td className="px-3 py-3 text-right text-gray-400">{k.saldo_anterior}</td>
                    <td className="px-3 py-3 text-right font-bold text-[#1A2E4A]">{k.saldo_posterior}</td>
                    <td className="px-3 py-3 text-right">S/ {Number(k.valorizacion).toFixed(2)}</td>
                    <td className="px-3 py-3 text-gray-500 text-xs">{k.usuario}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow text-center py-16 text-gray-400">
          Selecciona un producto para ver su Kardex.
        </div>
      )}
    </div>
  )
}