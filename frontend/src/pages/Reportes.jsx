import { useEffect, useState, useMemo } from 'react'
import api from '../api/axios'

export default function Reportes() {
  const [tab, setTab]               = useState('stock')
  const [productos, setProductos]   = useState([])
  const [categorias, setCategorias] = useState([])
  const [movimientos, setMovimientos] = useState([])
  const [dashboard, setDashboard]   = useState(null)
  const [cargando, setCargando]     = useState(false)

  // Filtros stock
  const [busqueda, setBusqueda]         = useState('')
  const [filtroCat, setFiltroCat]       = useState('')
  const [filtroEstado, setFiltroEstado] = useState('')
  const [orden, setOrden]               = useState('nombre')

  // Filtros movimientos
  const [filtroDesde, setFiltroDesde] = useState('')
  const [filtroHasta, setFiltroHasta] = useState('')
  const [filtroTipo, setFiltroTipo]   = useState('')

  // Categoría seleccionada en tab "Por Categoría"
  const [catSeleccionada, setCatSeleccionada] = useState(null)

  useEffect(() => {
    api.get('/dashboard/').then(r => setDashboard(r.data))
    api.get('/categorias/').then(r => setCategorias(r.data))
    cargarStock()
  }, [])

  useEffect(() => {
    if (tab === 'movimientos') cargarMovimientos()
    if (tab === 'stock' || tab === 'bajo_minimo' || tab === 'categoria') cargarStock()
  }, [tab])

  const cargarStock = () => {
    setCargando(true)
    api.get('/productos/?page_size=500')
      .then(r => setProductos(r.data.results ?? r.data))
      .finally(() => setCargando(false))
  }

  const cargarMovimientos = () => {
    setCargando(true)
    const p = new URLSearchParams()
    if (filtroDesde) p.append('fecha_inicio', filtroDesde)
    if (filtroHasta) p.append('fecha_fin', filtroHasta)
    if (filtroTipo)  p.append('tipo', filtroTipo)
    api.get(`/movimientos/?page_size=500&${p}`)
      .then(r => setMovimientos(r.data.results ?? r.data))
      .finally(() => setCargando(false))
  }

  // ── Filtrado y ordenamiento de productos ─────────────────────────────────
  const productosFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase()
    let lista = productos.filter(p => {
      const matchTexto  = !busqueda ||
        p.nombre.toLowerCase().includes(q) ||
        p.codigo.toLowerCase().includes(q)
      const matchCat    = !filtroCat || String(p.categoria) === filtroCat
      const matchEstado = !filtroEstado ||
        (filtroEstado === 'bajo' ? p.bajo_minimo : !p.bajo_minimo)
      return matchTexto && matchCat && matchEstado
    })
    const desc  = orden.startsWith('-')
    const campo = desc ? orden.slice(1) : orden
    lista.sort((a, b) => {
      const va = a[campo], vb = b[campo]
      const cmp = typeof va === 'string' ? va.localeCompare(vb, 'es') : Number(va) - Number(vb)
      return desc ? -cmp : cmp
    })
    return lista
  }, [productos, busqueda, filtroCat, filtroEstado, orden])

  const valTotal = productosFiltrados.reduce(
    (s, p) => s + Number(p.stock_actual) * Number(p.costo_promedio), 0
  )
  const bajo = productos.filter(p => p.bajo_minimo)

  // ── Productos agrupados por categoría ────────────────────────────────────
  const porCategoria = useMemo(() => {
    const mapa = {}
    productos.forEach(p => {
      const k = p.categoria_nombre
      if (!mapa[k]) mapa[k] = { nombre: k, cat_id: p.categoria, items: [], val: 0, bajo: 0 }
      mapa[k].items.push(p)
      mapa[k].val  += Number(p.stock_actual) * Number(p.costo_promedio)
      if (p.bajo_minimo) mapa[k].bajo++
    })
    return Object.values(mapa).sort((a, b) => b.val - a.val)
  }, [productos])

  const prodsCatSel = useMemo(() =>
    catSeleccionada
      ? productos.filter(p => String(p.categoria) === String(catSeleccionada.cat_id))
      : [],
    [productos, catSeleccionada]
  )

  // ── Descarga ─────────────────────────────────────────────────────────────
  const descargar = async (url, nombre) => {
    try {
      const r    = await api.get(url, { responseType: 'blob' })
      const link = document.createElement('a')
      link.href  = window.URL.createObjectURL(new Blob([r.data]))
      link.download = nombre
      link.click()
      window.URL.revokeObjectURL(link.href)
    } catch {
      alert('No se pudo descargar el archivo.')
    }
  }

  const dlStock = (fmt) => {
    const p = new URLSearchParams()
    if (filtroCat) p.append('categoria_id', filtroCat)
    if (busqueda)  p.append('busqueda', busqueda)
    const sufijo = filtroCat ? `_cat${filtroCat}` : ''
    descargar(`/reportes/stock/${fmt}/?${p}`, `stock${sufijo}.${fmt === 'pdf' ? 'pdf' : 'xlsx'}`)
  }

  const dlCat = (fmt, catId, catNombre) => {
    descargar(
      `/reportes/stock/${fmt}/?categoria_id=${catId}`,
      `stock_${catNombre.replace(/\s+/g, '_').toLowerCase()}.${fmt === 'pdf' ? 'pdf' : 'xlsx'}`
    )
  }

  const dlMovimientos = (fmt) => {
    const p = new URLSearchParams()
    if (filtroDesde) p.append('fecha_inicio', filtroDesde)
    if (filtroHasta) p.append('fecha_fin', filtroHasta)
    if (filtroTipo)  p.append('tipo', filtroTipo)
    descargar(`/reportes/movimientos/${fmt}/?${p}`, `movimientos.${fmt === 'pdf' ? 'pdf' : 'xlsx'}`)
  }

  // ── Helpers UI ────────────────────────────────────────────────────────────
  const colorTipo = t =>
    t === 'ENTRADA' ? 'bg-green-100 text-green-700' :
    t === 'SALIDA'  ? 'bg-red-100 text-red-700'     : 'bg-amber-100 text-amber-700'

  const BtnOrden = ({ campo, label }) => {
    const activo = orden === campo || orden === `-${campo}`
    const desc   = orden === `-${campo}`
    return (
      <button
        onClick={() => setOrden(activo && !desc ? `-${campo}` : campo)}
        className={`flex items-center gap-1 hover:text-[#1A2E4A] transition-colors ${activo ? 'text-[#1A2E4A] font-bold' : 'text-white'}`}
      >
        {label}
        <span className="text-xs">{activo ? (desc ? '↓' : '↑') : '↕'}</span>
      </button>
    )
  }

  const hayFiltrosStock = busqueda || filtroCat || filtroEstado
  const limpiarStock = () => { setBusqueda(''); setFiltroCat(''); setFiltroEstado(''); setOrden('nombre') }

  const TABS = [
    { id: 'stock',     label: 'Stock Actual',   icon: '▦' },
    { id: 'categoria', label: 'Por Categoría',  icon: '◈' },
    { id: 'movimientos',label: 'Movimientos',    icon: '⇄' },
    { id: 'bajo_minimo',label: 'Bajo Mínimo',    icon: '⚠' },
  ]

  return (
    <div className="p-6">
      <div className="mb-5">
        <h1 className="text-2xl font-bold t-text-primary">Reportes</h1>
        <p className="text-gray-500 text-sm mt-0.5">Consulta y exporta el estado del inventario</p>
      </div>

      {/* KPIs */}
      {dashboard && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label: 'Total Productos',   val: dashboard.total_productos,       color: 't-text-primary' },
            { label: 'Bajo Stock Mínimo', val: dashboard.productos_bajo_minimo, color: 'text-red-600'   },
            { label: 'Movimientos Hoy',   val: dashboard.movimientos_hoy,       color: 'text-purple-600'},
            { label: 'Valorización',      val: `S/ ${Number(dashboard.valorizacion_total).toLocaleString('es-PE',{maximumFractionDigits:0})}`, color: 'text-amber-600' },
          ].map(k => (
            <div key={k.label} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
              <p className="text-gray-500 text-xs font-medium">{k.label}</p>
              <p className={`text-2xl font-black mt-0.5 ${k.color}`}>{k.val}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              tab === t.id
                ? 't-bg-primary text-white shadow-md'
                : 'bg-white text-gray-600 hover:bg-gray-50 shadow-sm border border-gray-100'
            }`}
          >
            <span>{t.icon}</span>{t.label}
            {t.id === 'bajo_minimo' && bajo.length > 0 && (
              <span className="bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
                {bajo.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── TAB: Stock Actual ── */}
      {tab === 'stock' && (
        <div>
          {/* Panel de filtros */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 mb-3">
            <div className="flex flex-wrap gap-3 items-end">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs font-medium text-gray-500 mb-1">Buscar producto</label>
                <input type="text" value={busqueda}
                  onChange={e => setBusqueda(e.target.value)}
                  placeholder="Nombre o código..."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Categoría</label>
                <select value={filtroCat} onChange={e => setFiltroCat(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]">
                  <option value="">Todas</option>
                  {categorias.map(c => (
                    <option key={c.id} value={c.id}>[{c.prefijo}] {c.nombre}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Estado</label>
                <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]">
                  <option value="">Todos</option>
                  <option value="ok">Stock OK</option>
                  <option value="bajo">Bajo mínimo</option>
                </select>
              </div>
              {hayFiltrosStock && (
                <button onClick={limpiarStock}
                  className="text-sm text-gray-500 hover:text-red-600 px-3 py-2 rounded-lg hover:bg-red-50 transition-colors font-medium">
                  ✕ Limpiar
                </button>
              )}
            </div>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
              <p className="text-xs text-gray-400">
                <strong className="text-gray-700">{productosFiltrados.length}</strong> de {productos.length} productos
                {valTotal > 0 && <span className="ml-3 text-amber-600 font-semibold">Val: S/ {valTotal.toLocaleString('es-PE',{maximumFractionDigits:0})}</span>}
              </p>
              <div className="flex gap-2">
                <button onClick={() => dlStock('pdf')}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors">
                  ↓ PDF
                </button>
                <button onClick={() => dlStock('excel')}
                  className="bg-green-700 hover:bg-green-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors">
                  ↓ Excel
                </button>
              </div>
            </div>
          </div>

          {/* Tabla con headers clicables */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            {cargando ? (
              <div className="text-center py-16 text-gray-400">Cargando...</div>
            ) : (
              <table className="w-full text-sm">
                <thead style={{ backgroundColor: 'var(--t-primary)' }} className="text-white">
                  <tr>
                    <th className="text-left px-4 py-3">
                      <BtnOrden campo="codigo" label="Código" />
                    </th>
                    <th className="text-left px-4 py-3">
                      <BtnOrden campo="nombre" label="Producto" />
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-white">Categoría</th>
                    <th className="text-left px-4 py-3 font-semibold text-white">Und.</th>
                    <th className="text-right px-4 py-3">
                      <BtnOrden campo="stock_actual" label="Stock" />
                    </th>
                    <th className="text-right px-4 py-3 font-semibold text-white">Mínimo</th>
                    <th className="text-right px-4 py-3">
                      <BtnOrden campo="costo_promedio" label="Costo Prom." />
                    </th>
                    <th className="text-right px-4 py-3 font-semibold text-white">Valorización</th>
                    <th className="text-center px-4 py-3 font-semibold text-white">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {productosFiltrados.length === 0 ? (
                    <tr><td colSpan="9" className="text-center py-12 text-gray-400">Sin resultados.</td></tr>
                  ) : (
                    productosFiltrados.map((p, i) => (
                      <tr key={p.id}
                        className={`border-b border-gray-50 ${p.bajo_minimo ? 'bg-red-50' : i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}`}>
                        <td className="px-4 py-2.5 font-mono text-xs t-text-primary font-semibold">{p.codigo}</td>
                        <td className="px-4 py-2.5 font-medium">{p.nombre}</td>
                        <td className="px-4 py-2.5 text-gray-500 text-xs">{p.categoria_nombre}</td>
                        <td className="px-4 py-2.5 text-gray-500 text-xs">{p.unidad_medida}</td>
                        <td className={`px-4 py-2.5 text-right font-bold ${p.bajo_minimo ? 'text-red-600' : ''}`}>
                          {p.stock_actual}
                        </td>
                        <td className="px-4 py-2.5 text-right text-gray-400">{p.stock_minimo}</td>
                        <td className="px-4 py-2.5 text-right">S/ {Number(p.costo_promedio).toFixed(2)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-amber-600">
                          S/ {(Number(p.stock_actual) * Number(p.costo_promedio)).toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {p.bajo_minimo
                            ? <span className="inline-block bg-red-100 text-red-700 text-xs font-semibold px-2 py-0.5 rounded-full">⚠ Bajo</span>
                            : <span className="inline-block bg-green-100 text-green-700 text-xs font-semibold px-2 py-0.5 rounded-full">✔ OK</span>
                          }
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── TAB: Por Categoría ── */}
      {tab === 'categoria' && (
        <div>
          {!catSeleccionada ? (
            // Vista de todas las categorías como tarjetas
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {porCategoria.map(cat => (
                <div key={cat.nombre}
                  onClick={() => setCatSeleccionada(cat)}
                  className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 cursor-pointer hover:shadow-md hover:border-blue-200 transition-all group">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <p className="font-bold t-text-primary group-hover:text-blue-600 transition-colors">
                        {cat.nombre}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">{cat.items.length} productos</p>
                    </div>
                    {cat.bajo > 0 && (
                      <span className="bg-red-100 text-red-600 text-xs font-bold px-2 py-0.5 rounded-full">
                        {cat.bajo} bajo mín.
                      </span>
                    )}
                  </div>
                  <p className="text-xl font-black text-amber-600">
                    S/ {cat.val.toLocaleString('es-PE', { maximumFractionDigits: 0 })}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">Valorización total</p>
                  <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between items-center">
                    <span className="text-xs text-blue-600 font-semibold group-hover:underline">
                      Ver productos →
                    </span>
                    <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                      <button onClick={() => dlCat('pdf', cat.cat_id, cat.nombre)}
                        className="text-xs bg-red-100 hover:bg-red-200 text-red-700 font-semibold px-2 py-0.5 rounded transition-colors">
                        PDF
                      </button>
                      <button onClick={() => dlCat('excel', cat.cat_id, cat.nombre)}
                        className="text-xs bg-green-100 hover:bg-green-200 text-green-700 font-semibold px-2 py-0.5 rounded transition-colors">
                        Excel
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            // Vista detalle de una categoría
            <div>
              <div className="flex items-center gap-3 mb-4">
                <button onClick={() => setCatSeleccionada(null)}
                  className="text-sm text-gray-500 hover:t-text-primary flex items-center gap-1 font-medium">
                  ← Volver a categorías
                </button>
                <span className="text-gray-300">|</span>
                <h2 className="text-lg font-bold t-text-primary">{catSeleccionada.nombre}</h2>
                <span className="text-xs text-gray-400">{prodsCatSel.length} productos</span>
                <div className="ml-auto flex gap-2">
                  <button onClick={() => dlCat('pdf', catSeleccionada.cat_id, catSeleccionada.nombre)}
                    className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors">
                    ↓ PDF
                  </button>
                  <button onClick={() => dlCat('excel', catSeleccionada.cat_id, catSeleccionada.nombre)}
                    className="bg-green-700 hover:bg-green-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors">
                    ↓ Excel
                  </button>
                </div>
              </div>
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <table className="w-full text-sm">
                  <thead style={{ backgroundColor: 'var(--t-primary)' }} className="text-white">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Código</th>
                      <th className="text-left px-4 py-3 font-semibold">Producto</th>
                      <th className="text-left px-4 py-3 font-semibold">Unidad</th>
                      <th className="text-right px-4 py-3 font-semibold">Stock</th>
                      <th className="text-right px-4 py-3 font-semibold">Mínimo</th>
                      <th className="text-right px-4 py-3 font-semibold">Costo Prom.</th>
                      <th className="text-right px-4 py-3 font-semibold">Valorización</th>
                      <th className="text-center px-4 py-3 font-semibold">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prodsCatSel.map((p, i) => (
                      <tr key={p.id}
                        className={`border-b border-gray-50 ${p.bajo_minimo ? 'bg-red-50' : i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}`}>
                        <td className="px-4 py-2.5 font-mono text-xs t-text-primary font-semibold">{p.codigo}</td>
                        <td className="px-4 py-2.5 font-medium">{p.nombre}</td>
                        <td className="px-4 py-2.5 text-gray-500 text-xs">{p.unidad_medida}</td>
                        <td className={`px-4 py-2.5 text-right font-bold ${p.bajo_minimo ? 'text-red-600' : ''}`}>
                          {p.stock_actual}
                        </td>
                        <td className="px-4 py-2.5 text-right text-gray-400">{p.stock_minimo}</td>
                        <td className="px-4 py-2.5 text-right">S/ {Number(p.costo_promedio).toFixed(2)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-amber-600">
                          S/ {(Number(p.stock_actual) * Number(p.costo_promedio)).toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {p.bajo_minimo
                            ? <span className="inline-block bg-red-100 text-red-700 text-xs font-semibold px-2 py-0.5 rounded-full">⚠ Bajo</span>
                            : <span className="inline-block bg-green-100 text-green-700 text-xs font-semibold px-2 py-0.5 rounded-full">✔ OK</span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ backgroundColor: 'var(--t-primary)' }} className="text-white text-xs font-bold">
                      <td colSpan="6" className="px-4 py-2 text-right">TOTAL CATEGORÍA</td>
                      <td className="px-4 py-2 text-right text-amber-300">
                        S/ {catSeleccionada.val.toLocaleString('es-PE', { maximumFractionDigits: 2 })}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB: Movimientos ── */}
      {tab === 'movimientos' && (
        <div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 mb-3">
            <div className="flex flex-wrap gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Tipo</label>
                <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]">
                  <option value="">Todos</option>
                  <option value="ENTRADA">Entradas</option>
                  <option value="SALIDA">Salidas</option>
                  <option value="AJUSTE">Ajustes</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Desde</label>
                <input type="date" value={filtroDesde} onChange={e => setFiltroDesde(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Hasta</label>
                <input type="date" value={filtroHasta} onChange={e => setFiltroHasta(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]" />
              </div>
              <button onClick={cargarMovimientos}
                className="t-bg-primary text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">
                Consultar
              </button>
            </div>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
              <p className="text-sm font-semibold t-text-primary">
                {movimientos.length} movimiento{movimientos.length !== 1 ? 's' : ''}
              </p>
              <div className="flex gap-2">
                <button onClick={() => dlMovimientos('pdf')}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">↓ PDF</button>
                <button onClick={() => dlMovimientos('excel')}
                  className="bg-green-700 hover:bg-green-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">↓ Excel</button>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead style={{ backgroundColor: 'var(--t-primary)' }} className="text-white">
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
                  <tr><td colSpan="6" className="text-center py-12 text-gray-400">Sin movimientos.</td></tr>
                ) : (
                  movimientos.map((m, i) => (
                    <tr key={m.id} className={`border-b border-gray-50 ${i % 2 === 0 ? 'bg-gray-50' : 'bg-white'}`}>
                      <td className="px-4 py-2.5">{m.fecha}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full ${colorTipo(m.tipo)}`}>
                          {m.tipo_display}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono text-xs font-bold bg-gray-100 px-2 py-0.5 rounded t-text-primary">
                          {m.numero_documento}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-gray-600 text-xs">
                        {m.detalles?.map(d => `${d.producto_nombre} (${d.cantidad})`).join(', ')}
                      </td>
                      <td className="px-4 py-2.5 text-gray-400 text-xs">{m.observaciones || '—'}</td>
                      <td className="px-4 py-2.5 text-gray-600">{m.usuario_nombre}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB: Bajo Mínimo ── */}
      {tab === 'bajo_minimo' && (
        <div>
          {bajo.length === 0 ? (
            <div className="bg-green-50 border border-green-200 rounded-xl p-10 text-center">
              <p className="text-green-700 font-bold text-lg">Todos los productos tienen stock suficiente.</p>
              <p className="text-green-500 text-sm mt-1">No hay productos por debajo del stock mínimo.</p>
            </div>
          ) : (
            <div>
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-3 flex items-center justify-between">
                <p className="text-red-700 font-semibold text-sm">
                  ⚠ {bajo.length} producto{bajo.length !== 1 ? 's' : ''} requiere{bajo.length === 1 ? '' : 'n'} reposición urgente.
                </p>
                <div className="flex gap-2">
                  <button onClick={() => descargar('/reportes/stock/pdf/?bajo_minimo=true', 'bajo_minimo.pdf')}
                    className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">↓ PDF</button>
                  <button onClick={() => descargar('/reportes/stock/excel/?bajo_minimo=true', 'bajo_minimo.xlsx')}
                    className="bg-green-700 hover:bg-green-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">↓ Excel</button>
                </div>
              </div>
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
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
                        <td className="px-4 py-2.5 font-mono text-xs font-bold text-red-700">{p.codigo}</td>
                        <td className="px-4 py-2.5 font-semibold">{p.nombre}</td>
                        <td className="px-4 py-2.5 text-gray-500 text-xs">{p.categoria_nombre}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-red-600">{p.stock_actual}</td>
                        <td className="px-4 py-2.5 text-right text-gray-500">{p.stock_minimo}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-red-700">
                          -{(Number(p.stock_minimo) - Number(p.stock_actual)).toFixed(2)}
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
