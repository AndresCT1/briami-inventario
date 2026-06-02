import { useEffect, useState } from 'react'
import api from '../api/axios'

export default function Reportes() {
  const [tab, setTab] = useState('stock')
  const [productos, setProductos] = useState([])
  const [movimientos, setMovimientos] = useState([])
  const [dashboard, setDashboard] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [filtroDesde, setFiltroDesde] = useState('')
  const [filtroHasta, setFiltroHasta] = useState('')

  useEffect(() => {
    api.get('/dashboard/').then(res => setDashboard(res.data))
    cargarStock()
  }, [])

  const cargarStock = () => {
    setCargando(true)
    api.get('/productos/')
      .then(res => setProductos(res.data))
      .finally(() => setCargando(false))
  }

  const cargarMovimientos = () => {
    setCargando(true)
    const params = new URLSearchParams()
    if (filtroDesde) params.append('fecha_inicio', filtroDesde)
    if (filtroHasta) params.append('fecha_fin', filtroHasta)
    api.get(`/movimientos/?${params.toString()}`)
      .then(res => setMovimientos(res.data))
      .finally(() => setCargando(false))
  }

  useEffect(() => {
    if (tab === 'movimientos') cargarMovimientos()
    if (tab === 'stock' || tab === 'bajo_minimo') cargarStock()
  }, [tab])

  const bajo = productos.filter(p => p.bajo_minimo)
  const valorizacionTotal = productos.reduce(
    (acc, p) => acc + Number(p.stock_actual) * Number(p.costo_promedio), 0
  )

  const colorTipo = (t) => {
    if (t === 'ENTRADA') return 'bg-green-100 text-green-700'
    if (t === 'SALIDA') return 'bg-red-100 text-red-700'
    return 'bg-amber-100 text-amber-700'
  }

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

  const tabs = [
    { id: 'stock', label: '📦 Stock Actual' },
    { id: 'movimientos', label: '🔄 Movimientos' },
    { id: 'bajo_minimo', label: '⚠ Bajo Mínimo' },
  ]

  return (
    <div className="p-6">

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#1A2E4A]">Reportes</h1>
        <p className="text-gray-500 text-sm mt-1">Consulta el estado del inventario</p>
      </div>

      {dashboard && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-xl shadow p-4">
            <p className="text-gray-500 text-xs font-medium">Total Productos</p>
            <p className="text-2xl font-bold text-[#1A2E4A]">{dashboard.total_productos}</p>
          </div>
          <div className="bg-white rounded-xl shadow p-4">
            <p className="text-gray-500 text-xs font-medium">Bajo Stock Mínimo</p>
            <p className="text-2xl font-bold text-red-600">{dashboard.productos_bajo_minimo}</p>
          </div>
          <div className="bg-white rounded-xl shadow p-4">
            <p className="text-gray-500 text-xs font-medium">Movimientos Hoy</p>
            <p className="text-2xl font-bold text-[#2E75B6]">{dashboard.movimientos_hoy}</p>
          </div>
          <div className="bg-white rounded-xl shadow p-4">
            <p className="text-gray-500 text-xs font-medium">Valorización Total</p>
            <p className="text-2xl font-bold text-amber-600">
              S/ {Number(dashboard.valorizacion_total).toFixed(2)}
            </p>
          </div>
        </div>
      )}

      <div className="flex gap-2 mb-4">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#1A2E4A] text-white'
                : 'bg-white text-gray-600 hover:bg-gray-100 shadow'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'stock' && (
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <p className="text-sm font-semibold text-[#1A2E4A]">
              Stock actual — {productos.length} productos
            </p>
            <div className="flex items-center gap-2">
              <p className="text-sm text-amber-600 font-semibold mr-4">
                Valorización total: S/ {valorizacionTotal.toFixed(2)}
              </p>
              <button
                onClick={() => descargar('/reportes/stock/pdf/', 'stock_actual.pdf')}
                className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
              >
                ↓ PDF
              </button>
              <button
                onClick={() => descargar('/reportes/stock/excel/', 'stock_actual.xlsx')}
                className="bg-green-700 hover:bg-green-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
              >
                ↓ Excel
              </button>
            </div>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-[#1A2E4A] text-white">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Código</th>
                <th className="text-left px-4 py-3 font-semibold">Producto</th>
                <th className="text-left px-4 py-3 font-semibold">Categoría</th>
                <th className="text-left px-4 py-3 font-semibold">Unidad</th>
                <th className="text-right px-4 py-3 font-semibold">Stock</th>
                <th className="text-right px-4 py-3 font-semibold">Mínimo</th>
                <th className="text-right px-4 py-3 font-semibold">Costo Prom.</th>
                <th className="text-right px-4 py-3 font-semibold">Valorización</th>
                <th className="text-center px-4 py-3 font-semibold">Estado</th>
              </tr>
            </thead>
            <tbody>
              {productos.map((p, i) => (
                <tr key={p.id} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                  <td className="px-4 py-3 font-medium text-[#1A2E4A]">{p.codigo}</td>
                  <td className="px-4 py-3">{p.nombre}</td>
                  <td className="px-4 py-3 text-gray-500">{p.categoria_nombre}</td>
                  <td className="px-4 py-3 text-gray-500">{p.unidad_medida}</td>
                  <td className="px-4 py-3 text-right font-bold">{p.stock_actual}</td>
                  <td className="px-4 py-3 text-right text-gray-400">{p.stock_minimo}</td>
                  <td className="px-4 py-3 text-right">
                    S/ {Number(p.costo_promedio).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-amber-600">
                    S/ {(Number(p.stock_actual) * Number(p.costo_promedio)).toFixed(2)}
                  </td>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'movimientos' && (
        <div>
          <div className="bg-white rounded-xl shadow p-4 mb-4">
            <div className="flex flex-wrap gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Desde</label>
                <input
                  type="date"
                  value={filtroDesde}
                  onChange={(e) => setFiltroDesde(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Hasta</label>
                <input
                  type="date"
                  value={filtroHasta}
                  onChange={(e) => setFiltroHasta(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>
              <button
                onClick={cargarMovimientos}
                className="bg-[#1A2E4A] hover:bg-[#2E75B6] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
              >
                Consultar
              </button>
            </div>
          </div>
          <div className="bg-white rounded-xl shadow overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100">
              <p className="text-sm font-semibold text-[#1A2E4A]">
                {movimientos.length} movimiento{movimientos.length !== 1 ? 's' : ''}
                {(filtroDesde || filtroHasta) ? ' en el período seleccionado' : ' en total'}
              </p>
            </div>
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
                {movimientos.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-10 text-gray-400">
                      No hay movimientos en el período seleccionado.
                    </td>
                  </tr>
                ) : (
                  movimientos.map((m, i) => (
                    <tr key={m.id} className={i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                      <td className="px-4 py-3">{m.fecha}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${colorTipo(m.tipo)}`}>
                          {m.tipo_display}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#1A2E4A]">
                        {m.numero_documento || '—'}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {m.detalles?.map(d => `${d.producto_nombre} (${d.cantidad})`).join(', ')}
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs">
                        {m.observaciones || '—'}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{m.usuario_nombre}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'bajo_minimo' && (
        <div>
          {bajo.length === 0 ? (
            <div className="bg-green-50 border border-green-200 rounded-xl p-8 text-center">
              <p className="text-green-700 font-semibold text-lg">
                ✔ Todos los productos tienen stock suficiente.
              </p>
              <p className="text-green-600 text-sm mt-1">
                No hay productos por debajo del stock mínimo.
              </p>
            </div>
          ) : (
            <div>
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
                <p className="text-red-700 font-semibold text-sm">
                  ⚠ {bajo.length} producto{bajo.length !== 1 ? 's' : ''} requiere{bajo.length === 1 ? '' : 'n'} reposición urgente.
                </p>
              </div>
              <div className="bg-white rounded-xl shadow overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-red-600 text-white">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Código</th>
                      <th className="text-left px-4 py-3 font-semibold">Producto</th>
                      <th className="text-left px-4 py-3 font-semibold">Categoría</th>
                      <th className="text-right px-4 py-3 font-semibold">Stock Actual</th>
                      <th className="text-right px-4 py-3 font-semibold">Stock Mínimo</th>
                      <th className="text-right px-4 py-3 font-semibold">Déficit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bajo.map((p, i) => (
                      <tr key={p.id} className={i % 2 === 0 ? 'bg-red-50' : 'bg-white'}>
                        <td className="px-4 py-3 font-medium text-red-700">{p.codigo}</td>
                        <td className="px-4 py-3 font-semibold">{p.nombre}</td>
                        <td className="px-4 py-3 text-gray-500">{p.categoria_nombre}</td>
                        <td className="px-4 py-3 text-right font-bold text-red-600">
                          {p.stock_actual}
                        </td>
                        <td className="px-4 py-3 text-right text-gray-500">{p.stock_minimo}</td>
                        <td className="px-4 py-3 text-right font-bold text-red-700">
                          {(Number(p.stock_minimo) - Number(p.stock_actual)).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

    </div>
  )
}
