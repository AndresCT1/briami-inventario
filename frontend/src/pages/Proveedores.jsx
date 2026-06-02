import { useEffect, useState, useMemo } from 'react'
import api from '../api/axios'
import Toast from '../components/Toast'
import ConfirmModal from '../components/ConfirmModal'
import EmptyState from '../components/EmptyState'
import { useToast } from '../utils/useToast'

// Valida RUC peruano: 11 dígitos, tipo 10/15/17/20, dígito verificador
function validarRUC(ruc) {
  if (!/^\d{11}$/.test(ruc)) return false
  const prefijosValidos = ['10', '15', '17', '20']
  if (!prefijosValidos.some(p => ruc.startsWith(p))) return false
  const factores = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const suma     = factores.reduce((acc, f, i) => acc + parseInt(ruc[i]) * f, 0)
  const resto    = suma % 11
  const digito   = resto < 2 ? resto : 11 - resto
  return digito === parseInt(ruc[10])
}

export default function Proveedores() {
  const [proveedores, setProveedores] = useState([])
  const [cargando, setCargando]       = useState(true)
  const [modal, setModal]             = useState(false)
  const [editando, setEditando]       = useState(null)
  const [form, setForm]               = useState({ nombre: '', ruc: '', telefono: '', correo: '', direccion: '' })
  const [error, setError]             = useState('')
  const [busqueda, setBusqueda]       = useState('')
  const [orden, setOrden]             = useState('nombre')
  const [confirm, setConfirm]         = useState(null) // { prov } cuando está abierto
  const { toast, mostrar, cerrar }    = useToast()

  const filtrados = useMemo(() => {
    const q = busqueda.toLowerCase()
    let lista = proveedores.filter(p =>
      !busqueda ||
      p.nombre.toLowerCase().includes(q) ||
      (p.ruc     || '').includes(q)      ||
      (p.correo  || '').toLowerCase().includes(q)
    )
    const desc  = orden.startsWith('-')
    const campo = desc ? orden.slice(1) : orden
    lista.sort((a, b) => {
      const va = (a[campo] || '').toLowerCase()
      const vb = (b[campo] || '').toLowerCase()
      return desc ? vb.localeCompare(va, 'es') : va.localeCompare(vb, 'es')
    })
    return lista
  }, [proveedores, busqueda, orden])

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
    if (!form.nombre.trim()) { setError('El nombre es obligatorio.'); return }
    if (form.ruc && !validarRUC(form.ruc)) {
      setError('RUC inválido. Debe tener 11 dígitos y ser un RUC peruano válido.')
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

  const eliminar = (prov) => setConfirm(prov)

  const confirmarEliminar = async () => {
    try {
      await api.delete(`/proveedores/${confirm.id}/`)
      cargar()
      mostrar('Proveedor eliminado.')
    } catch {
      mostrar('No se pudo eliminar el proveedor.', 'error')
    } finally {
      setConfirm(null)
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

      {/* Barra de búsqueda y orden */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 mb-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-gray-500 mb-1">Buscar</label>
            <input
              type="text"
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
              placeholder="Nombre, RUC o correo..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Ordenar por</label>
            <select
              value={orden}
              onChange={e => setOrden(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A]"
            >
              <option value="nombre">Nombre A→Z</option>
              <option value="-nombre">Nombre Z→A</option>
              <option value="ruc">RUC A→Z</option>
              <option value="-ruc">RUC Z→A</option>
            </select>
          </div>
          {busqueda && (
            <button
              onClick={() => setBusqueda('')}
              className="text-sm text-gray-500 hover:text-red-600 font-medium px-3 py-2 rounded-lg hover:bg-red-50 transition-colors"
            >
              ✕ Limpiar
            </button>
          )}
        </div>
        <p className="text-xs text-gray-400 mt-3 pt-3 border-t border-gray-100">
          <strong className="text-gray-700">{filtrados.length}</strong> de {proveedores.length} proveedores
        </p>
      </div>

      {/* Tabla responsive */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {cargando ? (
          <div className="text-center py-16 text-gray-400">Cargando...</div>
        ) : filtrados.length === 0 ? (
          <EmptyState
            icono={busqueda ? '🔍' : '🏭'}
            titulo={busqueda ? `Sin resultados para "${busqueda}"` : 'No hay proveedores registrados'}
            descripcion={busqueda ? 'Prueba con otro nombre, RUC o correo.' : 'Agrega tu primer proveedor para comenzar.'}
            accion={!busqueda ? '+ Nuevo proveedor' : undefined}
            onAccion={!busqueda ? abrirNuevo : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[700px]">
              <thead style={{ backgroundColor: 'var(--t-primary)' }} className="text-white">
                <tr>
                  <th onClick={() => setOrden(orden === 'nombre' ? '-nombre' : 'nombre')}
                    className="text-left px-4 py-3 font-semibold cursor-pointer hover:opacity-80 select-none">
                    Nombre {orden === 'nombre' ? '↑' : orden === '-nombre' ? '↓' : '↕'}
                  </th>
                  <th onClick={() => setOrden(orden === 'ruc' ? '-ruc' : 'ruc')}
                    className="text-left px-4 py-3 font-semibold cursor-pointer hover:opacity-80 select-none">
                    RUC {orden === 'ruc' ? '↑' : orden === '-ruc' ? '↓' : '↕'}
                  </th>
                  <th className="text-left px-4 py-3 font-semibold">Teléfono</th>
                  <th className="text-left px-4 py-3 font-semibold">Correo</th>
                  <th className="text-left px-4 py-3 font-semibold hidden lg:table-cell">Dirección</th>
                  <th className="text-center px-4 py-3 font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((p, i) => (
                  <tr key={p.id} className={`border-b border-gray-50 ${i % 2 === 0 ? 'bg-gray-50' : 'bg-white'} hover:bg-blue-50 transition-colors`}>
                    <td className="px-4 py-3 font-semibold t-text-primary">{p.nombre}</td>
                    <td className="px-4 py-3 font-mono text-sm text-gray-600">{p.ruc || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{p.telefono || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{p.correo || '—'}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs hidden lg:table-cell">{p.direccion || '—'}</td>
                    <td className="px-4 py-3 text-center space-x-3">
                      <button onClick={() => abrirEditar(p)} className="t-text-secondary hover:underline text-xs font-semibold">Editar</button>
                      <button onClick={() => eliminar(p)} className="text-red-600 hover:underline text-xs font-semibold">Eliminar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
                { campo: 'nombre',   label: 'Nombre / Razón social', ph: 'Ej: Cementos Yura' },
                { campo: 'ruc',      label: 'RUC',                   ph: '20100030355'        },
                { campo: 'telefono', label: 'Teléfono',               ph: '054-123456'         },
                { campo: 'correo',   label: 'Correo',                 ph: 'ventas@proveedor.com'},
                { campo: 'direccion',label: 'Dirección',              ph: 'Dirección del proveedor'},
              ].map(({ campo, label, ph }) => (
                <div key={campo}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                  <input
                    type="text"
                    value={form[campo]}
                    onChange={(e) => cambiar(campo, e.target.value)}
                    placeholder={ph}
                    className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A] ${
                      campo === 'ruc' && form.ruc && !validarRUC(form.ruc)
                        ? 'border-red-300 bg-red-50'
                        : campo === 'ruc' && form.ruc && validarRUC(form.ruc)
                        ? 'border-green-400 bg-green-50'
                        : 'border-gray-300'
                    }`}
                  />
                  {campo === 'ruc' && form.ruc && (
                    <p className={`text-xs mt-0.5 ${validarRUC(form.ruc) ? 'text-green-600' : 'text-red-500'}`}>
                      {validarRUC(form.ruc) ? '✔ RUC válido' : '✕ RUC inválido (11 dígitos, dígito verificador)'}
                    </p>
                  )}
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
      {/* Confirmar eliminación */}
      <ConfirmModal
        isOpen={!!confirm}
        titulo="¿Eliminar proveedor?"
        mensaje={confirm ? `Se eliminará "${confirm.nombre}" permanentemente. Esta acción no se puede deshacer.` : ''}
        onConfirm={confirmarEliminar}
        onCancel={() => setConfirm(null)}
        labelOk="Sí, eliminar"
      />

      {toast && <Toast mensaje={toast.mensaje} tipo={toast.tipo} onClose={cerrar} />}
    </div>
  )
}