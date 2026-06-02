/**
 * Modal de confirmación reutilizable que reemplaza al confirm() nativo del navegador.
 * Props:
 *   isOpen    — boolean
 *   titulo    — string
 *   mensaje   — string | ReactNode
 *   onConfirm — función llamada al confirmar
 *   onCancel  — función llamada al cancelar
 *   tipo      — 'danger' | 'warning' | 'info' (default: 'danger')
 *   labelOk   — texto del botón de confirmación (default: 'Confirmar')
 *   labelCancel — texto del botón de cancelar (default: 'Cancelar')
 */
export default function ConfirmModal({
  isOpen,
  titulo     = '¿Estás seguro?',
  mensaje    = 'Esta acción no se puede deshacer.',
  onConfirm,
  onCancel,
  tipo       = 'danger',
  labelOk    = 'Confirmar',
  labelCancel = 'Cancelar',
}) {
  if (!isOpen) return null

  const estilos = {
    danger:  { icon: '🗑', iconBg: 'bg-red-100',   iconColor: 'text-red-600',   btn: 'bg-red-600 hover:bg-red-700'     },
    warning: { icon: '⚠',  iconBg: 'bg-amber-100', iconColor: 'text-amber-600', btn: 'bg-amber-500 hover:bg-amber-600' },
    info:    { icon: 'ℹ',  iconBg: 'bg-blue-100',  iconColor: 'text-blue-600',  btn: 't-bg-primary hover:opacity-90'   },
  }
  const s = estilos[tipo] || estilos.danger

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center">
        <div className={`w-14 h-14 ${s.iconBg} rounded-full flex items-center justify-center mx-auto mb-4 text-2xl ${s.iconColor}`}>
          {s.icon}
        </div>
        <h3 className="text-base font-bold text-gray-800 mb-2">{titulo}</h3>
        <p className="text-sm text-gray-500 mb-6">{mensaje}</p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2 text-sm font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
          >
            {labelCancel}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 px-4 py-2 text-sm font-semibold text-white rounded-xl transition-colors ${s.btn}`}
          >
            {labelOk}
          </button>
        </div>
      </div>
    </div>
  )
}
