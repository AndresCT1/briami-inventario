import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const MAX_INTENTOS   = 5
const BLOQUEO_MS     = 15 * 60 * 1000  // 15 minutos
const KEY_INTENTOS   = 'login_intentos'
const KEY_BLOQUEADO  = 'login_bloqueado_hasta'

export default function Login() {
  const [username, setUsername]           = useState('')
  const [password, setPassword]           = useState('')
  const [error, setError]                 = useState('')
  const [cargando, setCargando]           = useState(false)
  const [intentos, setIntentos]           = useState(() => parseInt(localStorage.getItem(KEY_INTENTOS) || '0'))
  const [bloqueadoHasta, setBloqueadoHasta] = useState(() => parseInt(localStorage.getItem(KEY_BLOQUEADO) || '0'))
  const [segundosRestantes, setSegundosRestantes] = useState(0)
  const intervaloRef = useRef(null)
  const { login } = useAuth()
  const navigate  = useNavigate()

  const estaBloqueado = bloqueadoHasta > Date.now()

  // Cuenta regresiva mientras está bloqueado
  useEffect(() => {
    if (!estaBloqueado) {
      setSegundosRestantes(0)
      if (intervaloRef.current) clearInterval(intervaloRef.current)
      return
    }
    const calcular = () => {
      const restante = Math.max(0, Math.ceil((bloqueadoHasta - Date.now()) / 1000))
      setSegundosRestantes(restante)
      if (restante === 0) {
        clearInterval(intervaloRef.current)
        localStorage.removeItem(KEY_BLOQUEADO)
        localStorage.removeItem(KEY_INTENTOS)
        setBloqueadoHasta(0)
        setIntentos(0)
      }
    }
    calcular()
    intervaloRef.current = setInterval(calcular, 1000)
    return () => clearInterval(intervaloRef.current)
  }, [bloqueadoHasta])

  const minutos  = String(Math.floor(segundosRestantes / 60)).padStart(2, '0')
  const segundos = String(segundosRestantes % 60).padStart(2, '0')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (estaBloqueado) return
    setError('')
    setCargando(true)
    try {
      await login(username, password)
      localStorage.removeItem(KEY_INTENTOS)
      localStorage.removeItem(KEY_BLOQUEADO)
      navigate('/dashboard')
    } catch {
      const nuevosIntentos = intentos + 1
      setIntentos(nuevosIntentos)
      localStorage.setItem(KEY_INTENTOS, String(nuevosIntentos))

      if (nuevosIntentos >= MAX_INTENTOS) {
        const hasta = Date.now() + BLOQUEO_MS
        setBloqueadoHasta(hasta)
        localStorage.setItem(KEY_BLOQUEADO, String(hasta))
        setError('')
      } else {
        setError(`Usuario o contraseña incorrectos. (${nuevosIntentos}/${MAX_INTENTOS} intentos)`)
      }
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#1A2E4A] flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8">

        {/* Logo */}
        <div className="text-center mb-8">
          <img
            src="/logo_briami.jpg"
            alt="Briami Constructora"
            className="w-36 h-36 object-contain mx-auto mb-3 drop-shadow-sm"
          />
          <p className="text-gray-500 text-sm mt-1">Sistema de Inventario</p>
        </div>

        {/* Panel de bloqueo */}
        {estaBloqueado ? (
          <div className="bg-red-50 border-2 border-red-300 rounded-xl p-5 text-center">
            <p className="text-red-700 font-bold text-sm mb-1">Demasiados intentos fallidos</p>
            <p className="text-red-500 text-xs mb-3">
              Por seguridad el acceso está temporalmente bloqueado
            </p>
            <p className="text-4xl font-black text-red-700 font-mono tracking-widest">
              {minutos}:{segundos}
            </p>
            <p className="text-red-400 text-xs mt-2">
              Intenta de nuevo cuando el contador llegue a 0:00
            </p>
          </div>
        ) : (
          /* Formulario normal */
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Usuario</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={cargando}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A] disabled:opacity-50"
                placeholder="Ingresa tu usuario"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Contraseña</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={cargando}
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1A2E4A] disabled:opacity-50"
                placeholder="Ingresa tu contraseña"
                required
              />
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={cargando}
              className="w-full bg-[#1A2E4A] hover:bg-[#2E75B6] text-white font-semibold py-2.5 rounded-lg transition-colors duration-200 disabled:opacity-50"
            >
              {cargando ? 'Ingresando...' : 'Iniciar sesión'}
            </button>

            {intentos > 0 && (
              <p className="text-center text-xs text-gray-400">
                {intentos} de {MAX_INTENTOS} intentos usados
              </p>
            )}
          </form>
        )}

        <p className="text-center text-xs text-gray-400 mt-6">
          BRIAMI ASOCIADOS S.A.C. © 2026
        </p>
      </div>
    </div>
  )
}
