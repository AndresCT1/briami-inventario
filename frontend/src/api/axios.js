import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
})

// Agrega el token JWT automáticamente a cada petición
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Cola de peticiones que esperan que el token se renueve
let refreshing = false
let subscribers = []

function notificarRenovacion(nuevoToken) {
  subscribers.forEach(cb => cb(nuevoToken))
  subscribers = []
}

// Manejo global de errores con renovación automática de token
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    if (error.response?.status !== 401 || original._retry) {
      return Promise.reject(error)
    }

    const refreshToken = localStorage.getItem('refresh_token')
    if (!refreshToken) {
      localStorage.removeItem('access_token')
      window.location.href = '/login'
      return Promise.reject(error)
    }

    // Si ya hay una renovación en curso, encolar esta petición
    if (refreshing) {
      return new Promise((resolve) => {
        subscribers.push((token) => {
          original.headers.Authorization = `Bearer ${token}`
          resolve(api(original))
        })
      })
    }

    original._retry = true
    refreshing = true

    try {
      const res = await axios.post('/api/auth/refresh/', { refresh: refreshToken })
      const nuevoToken = res.data.access
      localStorage.setItem('access_token', nuevoToken)
      // Si simplejwt rota el refresh token, guardarlo también
      if (res.data.refresh) {
        localStorage.setItem('refresh_token', res.data.refresh)
      }
      notificarRenovacion(nuevoToken)
      original.headers.Authorization = `Bearer ${nuevoToken}`
      return api(original)
    } catch {
      localStorage.removeItem('access_token')
      localStorage.removeItem('refresh_token')
      window.location.href = '/login'
      return Promise.reject(error)
    } finally {
      refreshing = false
    }
  }
)

export default api
