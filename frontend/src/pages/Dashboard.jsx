import { useEffect, useState } from 'react'
import api from '../api/axios'

export default function Dashboard() {
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    api.get('/dashboard/')
      .then(res => setDatos(res.data))
      .finally(() => setCargando(false))
  }, [])

  const tarjetas = datos ? [
    { label: 'Total Productos',   valor: datos.total_productos,       color: 'bg-[#1A2E4A]', icon: '📦' },
    { label: 'Bajo Stock Mínimo', valor: datos.productos_bajo_minimo, color: 'bg-red-600',   icon: '⚠️' },
    { label: 'Categorías',        valor: datos.total_categorias,      color: 'bg-[#2E75B6]', icon: '🏷️'  },
    { label: 'Proveedores',       valor: datos.total_proveedores,     color: 'bg-green-700', icon: '🏭' },
    { label: 'Movimientos Hoy',   valor: datos.movimientos_hoy,       color: 'bg-purple-700',icon: '🔄' },
    { label: 'Valorización (S/)', valor: `S/ ${Number(datos.valorizacion_total).toFixed(2)}`,
      color: 'bg-amber-600', icon: '💰' },
  ] : []

  const productos     = datos?.stock_productos    || []
  const bajosMinimo   = datos?.bajo_minimo_lista  || []
  const topProductos  = datos?.top_valorizacion   || []
  const movsPorTipo   = datos?.movimientos_por_tipo || {}

  const entradas  = movsPorTipo.ENTRADA || 0
  const salidas   = movsPorTipo.SALIDA  || 0
  const ajustes   = movsPorTipo.AJUSTE  || 0
  const totalMovs = entradas + salidas + ajustes || 1

  const maxStock = Math.max(...productos.map(p => Math.max(p.stock_actual, p.stock_minimo)), 1)
  const maxValor = Math.max(...topProductos.map(p => p.valorizacion), 1)

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#1A2E4A]">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">Resumen general del inventario</p>
      </div>

      {cargando ? (
        <div className="text-center py-20 text-gray-400">Cargando...</div>
      ) : (
        <>
          {/* Tarjetas */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            {tarjetas.map(({ label, valor, color, icon }) => (
              <div key={label} className="bg-white rounded-xl shadow p-5 flex items-center gap-4">
                <div className={`${color} w-12 h-12 rounded-xl flex items-center justify-center text-2xl`}>
                  {icon}
                </div>
                <div>
                  <p className="text-gray-500 text-xs font-medium">{label}</p>
                  <p className="text-2xl font-bold text-[#1A2E4A]">{valor}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">

            {/* Gráfico stock por producto */}
            <div className="bg-white rounded-xl shadow p-5 lg:col-span-2">
              <h2 className="text-sm font-bold text-[#1A2E4A] mb-4">
                📊 Stock actual vs Stock mínimo
              </h2>
              {productos.length === 0 ? (
                <p className="text-gray-400 text-sm text-center py-8">Sin productos.</p>
              ) : (
                <div className="space-y-4">
                  {productos.map(p => {
                    const pctStock  = Math.min((p.stock_actual  / maxStock) * 100, 100)
                    const pctMinimo = Math.min((p.stock_minimo / maxStock) * 100, 100)
                    return (
                      <div key={p.id}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-semibold text-[#1A2E4A]">{p.codigo}</span>
                          <span className="text-gray-500">
                            Stock: <strong>{p.stock_actual}</strong> / Mín: {p.stock_minimo}
                          </span>
                        </div>
                        <div className="relative h-5 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="absolute top-0 left-0 h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pctStock}%`,
                              backgroundColor: p.bajo_minimo ? '#C0392B' : '#2E75B6'
                            }}
                          />
                          <div
                            className="absolute top-0 left-0 h-full border-r-2 border-dashed border-amber-500"
                            style={{ width: `${pctMinimo}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                  <div className="flex gap-4 mt-2 text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded-full bg-[#2E75B6] inline-block"></span> Stock OK
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded-full bg-red-600 inline-block"></span> Bajo mínimo
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 border-t-2 border-dashed border-amber-500 inline-block"></span> Límite mínimo
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Gráfico movimientos por tipo */}
            <div className="bg-white rounded-xl shadow p-5">
              <h2 className="text-sm font-bold text-[#1A2E4A] mb-4">
                🔄 Movimientos totales
              </h2>
              <div className="space-y-4">
                {[
                  { label: 'Entradas', valor: entradas, color: 'bg-green-600', pct: (entradas / totalMovs) * 100 },
                  { label: 'Salidas',  valor: salidas,  color: 'bg-red-600',   pct: (salidas  / totalMovs) * 100 },
                  { label: 'Ajustes',  valor: ajustes,  color: 'bg-amber-500', pct: (ajustes  / totalMovs) * 100 },
                ].map(({ label, valor, color, pct }) => (
                  <div key={label}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold text-gray-600">{label}</span>
                      <span className="font-bold text-[#1A2E4A]">{valor}</span>
                    </div>
                    <div className="h-5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${color} rounded-full transition-all duration-500`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                ))}
                <p className="text-xs text-gray-400 text-center mt-2">
                  Total: {entradas + salidas + ajustes} movimientos
                </p>
              </div>
            </div>
          </div>

          {/* Tabla bajo mínimo + Top valorización */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

            <div className="bg-white rounded-xl shadow p-5">
              <h2 className="text-sm font-bold text-[#1A2E4A] mb-3">
                ⚠ Productos bajo stock mínimo
              </h2>
              {bajosMinimo.length === 0 ? (
                <p className="text-green-600 text-sm font-medium py-4 text-center">
                  ✔ Todos los productos tienen stock suficiente.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100">
                      <th className="text-left py-2 text-xs font-semibold text-gray-500">Producto</th>
                      <th className="text-right py-2 text-xs font-semibold text-gray-500">Stock</th>
                      <th className="text-right py-2 text-xs font-semibold text-gray-500">Mínimo</th>
                      <th className="text-right py-2 text-xs font-semibold text-gray-500">Déficit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bajosMinimo.map(p => (
                      <tr key={p.id} className="border-b border-gray-50">
                        <td className="py-2 font-medium text-[#1A2E4A] text-xs">{p.nombre}</td>
                        <td className="py-2 text-right font-bold text-red-600">{p.stock_actual}</td>
                        <td className="py-2 text-right text-gray-400">{p.stock_minimo}</td>
                        <td className="py-2 text-right font-bold text-red-700">
                          {(p.stock_minimo - p.stock_actual).toFixed(0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bg-white rounded-xl shadow p-5">
              <h2 className="text-sm font-bold text-[#1A2E4A] mb-3">
                💰 Top productos por valorización
              </h2>
              {topProductos.length === 0 ? (
                <p className="text-gray-400 text-sm text-center py-4">Sin datos.</p>
              ) : (
                <div className="space-y-3">
                  {topProductos.map((p, i) => (
                    <div key={p.id}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="flex items-center gap-2">
                          <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white ${
                            i === 0 ? 'bg-amber-500' : i === 1 ? 'bg-gray-400' : 'bg-orange-700'
                          }`}>
                            {i + 1}
                          </span>
                          <span className="font-semibold text-[#1A2E4A]">{p.codigo}</span>
                        </span>
                        <span className="font-bold text-amber-600">S/ {p.valorizacion.toFixed(2)}</span>
                      </div>
                      <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400 rounded-full transition-all duration-500"
                          style={{ width: `${(p.valorizacion / maxValor) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 bg-blue-50 border border-blue-200 rounded-xl p-4">
            <p className="text-blue-700 text-sm font-medium">
              💡 Usa el menú lateral para gestionar productos, registrar movimientos y consultar el Kardex.
            </p>
          </div>
        </>
      )}
    </div>
  )
}
