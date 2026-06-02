import { useEffect } from 'react'

export default function Toast({ mensaje, tipo = 'exito', onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000)
    return () => clearTimeout(timer)
  }, [])

  const estilos = {
    exito:   'bg-green-600 text-white',
    error:   'bg-red-600 text-white',
    alerta:  'bg-amber-500 text-white',
  }

  const iconos = {
    exito:  '✔',
    error:  '✕',
    alerta: '⚠',
  }

  return (
    <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold transition-all duration-300 ${estilos[tipo]}`}>
      <span className="text-base">{iconos[tipo]}</span>
      <span>{mensaje}</span>
      <button onClick={onClose} className="ml-2 opacity-70 hover:opacity-100 text-lg leading-none">×</button>
    </div>
  )
}