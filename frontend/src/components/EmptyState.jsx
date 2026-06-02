/**
 * Estado vacío descriptivo con icono, mensaje y call-to-action opcional.
 */
export default function EmptyState({ icono = '📭', titulo, descripcion, accion, onAccion }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="text-5xl mb-4 select-none">{icono}</div>
      <p className="text-base font-semibold text-gray-700 mb-1">{titulo}</p>
      {descripcion && (
        <p className="text-sm text-gray-400 max-w-xs mb-5">{descripcion}</p>
      )}
      {accion && onAccion && (
        <button
          onClick={onAccion}
          className="t-bg-primary text-white text-sm font-semibold px-4 py-2 rounded-xl transition-opacity hover:opacity-90"
        >
          {accion}
        </button>
      )}
    </div>
  )
}
