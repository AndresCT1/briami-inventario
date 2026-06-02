import { useEffect, useState } from 'react'
import api from '../api/axios'

async function descargarPDF() {
  const res  = await api.get('/reportes/dashboard/pdf/', { responseType: 'blob' })
  const url  = window.URL.createObjectURL(new Blob([res.data]))
  const link = document.createElement('a')
  link.href  = url
  link.download = `dashboard_${new Date().toISOString().slice(0, 10)}.pdf`
  link.click()
  window.URL.revokeObjectURL(url)
}

// ── Utilidades ──────────────────────────────────────────────────────────────
const fmt = n =>
  `S/ ${Number(n).toLocaleString('es-PE', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`

function cssVar(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

// ── Gráfico 1: Barras horizontales (categorías) ─────────────────────────────
function BarrasHorizontales({ data, colorBarra }) {
  if (!data?.length) return <p className="text-gray-400 text-sm text-center py-8">Sin datos.</p>
  const max = Math.max(...data.map(d => d.valorizacion), 1)
  return (
    <div className="space-y-3">
      {data.map((d, i) => (
        <div key={i}>
          <div className="flex justify-between items-center text-xs mb-1">
            <span className="text-gray-700 font-medium truncate max-w-[55%]">
              {d.categoria__nombre}
            </span>
            <span className="font-bold text-gray-800 ml-2">{fmt(d.valorizacion)}</span>
          </div>
          <div className="relative h-5 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700 flex items-center justify-end pr-2"
              style={{ width: `${Math.max((d.valorizacion / max) * 100, 3)}%`, backgroundColor: colorBarra }}
            >
              {(d.valorizacion / max) > 0.25 && (
                <span className="text-white text-[10px] font-bold">{d.total}</span>
              )}
            </div>
          </div>
        </div>
      ))}
      <p className="text-[10px] text-gray-400 text-right pt-1">número = cantidad de productos</p>
    </div>
  )
}

// ── Gráfico 2: Donut (movimientos por tipo) ──────────────────────────────────
function DonutChart({ entradas, salidas, ajustes }) {
  const datos = [
    { label: 'Entradas', valor: entradas, color: '#059669' },
    { label: 'Salidas',  valor: salidas,  color: '#DC2626' },
    { label: 'Ajustes',  valor: ajustes,  color: '#D97706' },
  ].filter(d => d.valor > 0)

  const total = datos.reduce((s, d) => s + d.valor, 0)
  if (total === 0) return <p className="text-gray-400 text-sm text-center py-8">Sin movimientos.</p>

  const r = 38
  const cx = 55, cy = 55
  const circunferencia = 2 * Math.PI * r

  let angulo = -90
  const segmentos = datos.map(d => {
    const grados  = (d.valor / total) * 360
    const inicio  = angulo
    angulo       += grados
    return { ...d, inicio, grados }
  })

  const arco = (inicio, grados) => {
    const rad1 = (inicio * Math.PI) / 180
    const rad2 = ((inicio + grados) * Math.PI) / 180
    const x1 = cx + r * Math.cos(rad1)
    const y1 = cy + r * Math.sin(rad1)
    const x2 = cx + r * Math.cos(rad2)
    const y2 = cy + r * Math.sin(rad2)
    const largeArc = grados > 180 ? 1 : 0
    return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox="0 0 110 110" className="w-36 h-36">
        {segmentos.map((s, i) => (
          <path
            key={i}
            d={arco(s.inicio, s.grados)}
            fill="none"
            stroke={s.color}
            strokeWidth="14"
            strokeLinecap="butt"
          />
        ))}
        <text x={cx} y={cy - 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="#1f2937">
          {total}
        </text>
        <text x={cx} y={cy + 10} textAnchor="middle" fontSize="8" fill="#9CA3AF">
          total
        </text>
      </svg>
      <div className="w-full grid grid-cols-3 gap-1 text-center">
        {datos.map(d => (
          <div key={d.label}>
            <div className="w-2.5 h-2.5 rounded-full mx-auto mb-0.5" style={{ backgroundColor: d.color }} />
            <p className="text-xs text-gray-500">{d.label}</p>
            <p className="text-lg font-black" style={{ color: d.color }}>{d.valor}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Gráfico 3: Área (tendencia 30 días) ──────────────────────────────────────
function AreaTendencia({ datos }) {
  if (!datos?.length) return <p className="text-gray-400 text-sm text-center py-8">Sin datos.</p>

  const W = 600, H = 100, PAD = 8
  const series = [
    { key: 'entradas', color: '#059669', label: 'Entradas' },
    { key: 'salidas',  color: '#DC2626', label: 'Salidas'  },
    { key: 'ajustes',  color: '#D97706', label: 'Ajustes', dashed: true },
  ]
  const maxVal = Math.max(...datos.flatMap(d => series.map(s => d[s.key])), 1)

  const puntos = (key) =>
    datos.map((d, i) => {
      const x = (i / (datos.length - 1)) * W
      const y = H - PAD - ((d[key] / maxVal) * (H - PAD * 2))
      return `${x},${y}`
    }).join(' ')

  const area = (key) => {
    const pts = datos.map((d, i) => {
      const x = (i / (datos.length - 1)) * W
      const y = H - PAD - ((d[key] / maxVal) * (H - PAD * 2))
      return [x, y]
    })
    const linea = pts.map(([x, y]) => `${x},${y}`).join(' L ')
    return `M ${pts[0][0]},${H} L ${linea} L ${pts[pts.length - 1][0]},${H} Z`
  }

  // Ticks del eje X: cada ~7 días
  const ticksX = datos.filter((_, i) => i % 7 === 0 || i === datos.length - 1)

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H + 20}`} className="w-full" style={{ height: 130 }}>
        {/* Líneas de fondo */}
        {[0, 0.25, 0.5, 0.75, 1].map(pct => {
          const y = H - PAD - pct * (H - PAD * 2)
          return (
            <line key={pct} x1="0" y1={y} x2={W} y2={y}
              stroke="#F3F4F6" strokeWidth="1" />
          )
        })}

        {/* Áreas y líneas */}
        {series.map(s => (
          <g key={s.key}>
            <path d={area(s.key)} fill={s.color} fillOpacity="0.08" />
            <polyline
              points={puntos(s.key)}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={s.dashed ? '5 3' : undefined}
            />
          </g>
        ))}

        {/* Etiquetas eje X */}
        {ticksX.map((d, i) => {
          const idx = datos.indexOf(d)
          const x = (idx / (datos.length - 1)) * W
          return (
            <text key={i} x={x} y={H + 16}
              textAnchor="middle" fontSize="9" fill="#9CA3AF">
              {d.dia}
            </text>
          )
        })}
      </svg>

      {/* Leyenda */}
      <div className="flex justify-center gap-5 mt-1">
        {series.map(s => (
          <span key={s.key} className="flex items-center gap-1.5 text-xs text-gray-500">
            <span
              className="inline-block h-0.5 w-5 rounded-full"
              style={{
                backgroundColor: s.color,
                backgroundImage: s.dashed
                  ? `repeating-linear-gradient(90deg, ${s.color} 0 4px, transparent 4px 7px)`
                  : 'none',
              }}
            />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  )
}

// ── Dashboard principal ───────────────────────────────────────────────────────
export default function Dashboard() {
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    api.get('/dashboard/')
      .then(res => setDatos(res.data))
      .finally(() => setCargando(false))
  }, [])

  if (cargando) return (
    <div className="flex items-center justify-center h-full py-32 text-gray-400">
      Cargando...
    </div>
  )

  const PRIMARY   = cssVar('--t-primary',   '#1A2E4A')
  const SECONDARY = cssVar('--t-secondary', '#2E75B6')

  const bajosMinimo  = datos?.bajo_minimo_lista   || []
  const topProductos = datos?.top_valorizacion    || []
  const porCategoria = datos?.stock_por_categoria || []
  const mov30        = datos?.mov_30_dias         || []
  const movsPorTipo  = datos?.movimientos_por_tipo || {}
  const maxTopVal    = topProductos[0]?.valorizacion || 1

  const tarjetas = [
    { label: 'Total Productos',   valor: datos.total_productos,       icon: '▦', bg: PRIMARY    },
    { label: 'Bajo Stock Mínimo', valor: datos.productos_bajo_minimo, icon: '⚠', bg: '#DC2626'  },
    { label: 'Categorías',        valor: datos.total_categorias,      icon: '◈', bg: SECONDARY  },
    { label: 'Proveedores',       valor: datos.total_proveedores,     icon: '◉', bg: '#059669'  },
    { label: 'Movimientos Hoy',   valor: datos.movimientos_hoy,       icon: '⇄', bg: '#7C3AED'  },
    { label: 'Valorización',
      valor: fmt(datos.valorizacion_total),
      icon: 'S/', bg: '#D97706', small: true },
  ]

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold t-text-primary">Dashboard</h1>
          <p className="text-gray-500 text-sm mt-0.5">Resumen general del inventario</p>
        </div>
        <button
          onClick={descargarPDF}
          className="flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl border transition-colors t-bg-primary text-white hover:opacity-90"
          title="Descargar resumen ejecutivo en PDF"
        >
          ↓ Imprimir resumen
        </button>
      </div>

      {/* ── Tarjetas ── */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {tarjetas.map(({ label, valor, icon, bg, small }) => (
          <div key={label}
            className="rounded-2xl shadow-sm p-4 flex items-center gap-3 transition-transform hover:scale-[1.02] cursor-default"
            style={{ backgroundColor: bg, color: '#fff' }}
          >
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-lg font-bold flex-shrink-0">
              {icon}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium opacity-75 truncate">{label}</p>
              <p className={`font-black mt-0.5 leading-tight ${small ? 'text-lg' : 'text-2xl'}`}>
                {valor}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Gráficos fila 1 ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Barras por categoría */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-bold t-text-primary mb-4 flex items-center gap-2">
            <span className="w-1.5 h-4 rounded-full inline-block" style={{ backgroundColor: SECONDARY }} />
            Valorización por categoría
          </h2>
          <BarrasHorizontales data={porCategoria} colorBarra={SECONDARY} />
        </div>

        {/* Donut movimientos */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-bold t-text-primary mb-4 flex items-center gap-2">
            <span className="w-1.5 h-4 rounded-full bg-green-500 inline-block" />
            Movimientos por tipo
          </h2>
          <DonutChart
            entradas={movsPorTipo.ENTRADA || 0}
            salidas={movsPorTipo.SALIDA   || 0}
            ajustes={movsPorTipo.AJUSTE   || 0}
          />
        </div>
      </div>

      {/* ── Tendencia 30 días ── */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <h2 className="text-sm font-bold t-text-primary mb-4 flex items-center gap-2">
          <span className="w-1.5 h-4 rounded-full bg-purple-500 inline-block" />
          Actividad — últimos 30 días
        </h2>
        <AreaTendencia datos={mov30} />
      </div>

      {/* ── Tablas ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Bajo mínimo */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-bold t-text-primary mb-3 flex items-center gap-2">
            <span className="w-1.5 h-4 rounded-full bg-red-500 inline-block" />
            Bajo stock mínimo
            {bajosMinimo.length > 0 && (
              <span className="ml-auto bg-red-100 text-red-700 text-xs font-bold px-2 py-0.5 rounded-full">
                {bajosMinimo.length}
              </span>
            )}
          </h2>
          {bajosMinimo.length === 0 ? (
            <p className="text-green-600 text-sm font-medium py-6 text-center">
              Todos los productos tienen stock suficiente.
            </p>
          ) : (
            <div className="max-h-52 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left py-2 font-semibold text-gray-400">Producto</th>
                    <th className="text-right py-2 font-semibold text-gray-400">Stock</th>
                    <th className="text-right py-2 font-semibold text-gray-400">Mínimo</th>
                    <th className="text-right py-2 font-semibold text-gray-400">Déficit</th>
                  </tr>
                </thead>
                <tbody>
                  {bajosMinimo.map(p => (
                    <tr key={p.id} className="border-b border-gray-50 hover:bg-red-50 transition-colors">
                      <td className="py-2 font-medium t-text-primary truncate max-w-[140px]">{p.nombre}</td>
                      <td className="py-2 text-right font-bold text-red-600">{p.stock_actual}</td>
                      <td className="py-2 text-right text-gray-400">{p.stock_minimo}</td>
                      <td className="py-2 text-right font-bold text-red-700">
                        {(p.stock_minimo - p.stock_actual).toFixed(0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Top 5 valorización */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h2 className="text-sm font-bold t-text-primary mb-3 flex items-center gap-2">
            <span className="w-1.5 h-4 rounded-full bg-amber-500 inline-block" />
            Top productos por valorización
          </h2>
          {topProductos.length === 0 ? (
            <p className="text-gray-400 text-sm text-center py-6">Sin datos.</p>
          ) : (
            <div className="space-y-3">
              {topProductos.map((p, i) => (
                <div key={p.id}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-black text-white flex-shrink-0"
                        style={{ backgroundColor: i === 0 ? '#D97706' : i === 1 ? '#9CA3AF' : '#92400E' }}
                      >
                        {i + 1}
                      </span>
                      <span className="font-semibold t-text-primary truncate">{p.nombre}</span>
                    </span>
                    <span className="font-bold text-amber-600 ml-2 flex-shrink-0">
                      {fmt(p.valorizacion)}
                    </span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${(p.valorizacion / maxTopVal) * 100}%`,
                        backgroundColor: SECONDARY,
                        opacity: 0.65,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
