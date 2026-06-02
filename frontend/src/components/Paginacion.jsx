export default function Paginacion({ pagina, totalPaginas, total, porPagina, onChange }) {
  if (totalPaginas <= 1) return null

  const desde = (pagina - 1) * porPagina + 1
  const hasta = Math.min(pagina * porPagina, total)

  const numeros = Array.from({ length: totalPaginas }, (_, i) => i + 1)
    .filter(n => n === 1 || n === totalPaginas || Math.abs(n - pagina) <= 1)
    .reduce((acc, n, i, arr) => {
      if (i > 0 && n - arr[i - 1] > 1) acc.push('...')
      acc.push(n)
      return acc
    }, [])

  return (
    <div className="flex items-center justify-between px-4 py-3 bg-white border-t border-gray-100">
      <p className="text-xs text-gray-500">
        Mostrando {desde} — {hasta} de {total}
      </p>
      <div className="flex gap-1">
        <button
          onClick={() => onChange(Math.max(1, pagina - 1))}
          disabled={pagina === 1}
          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 disabled:opacity-40 hover:bg-gray-50"
        >
          ← Anterior
        </button>
        {numeros.map((n, i) =>
          n === '...' ? (
            <span key={`dots-${i}`} className="px-2 py-1.5 text-xs text-gray-400">...</span>
          ) : (
            <button
              key={n}
              onClick={() => onChange(n)}
              style={pagina === n ? { backgroundColor: 'var(--t-primary)', borderColor: 'var(--t-primary)', color: '#fff' } : {}}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                pagina === n ? '' : 'border-gray-300 hover:bg-gray-50'
              }`}
            >
              {n}
            </button>
          )
        )}
        <button
          onClick={() => onChange(Math.min(totalPaginas, pagina + 1))}
          disabled={pagina === totalPaginas}
          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 disabled:opacity-40 hover:bg-gray-50"
        >
          Siguiente →
        </button>
      </div>
    </div>
  )
}
