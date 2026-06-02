import { createContext, useContext, useState, useEffect } from 'react'

export const TEMAS = {
  anil: {
    id: 'anil',
    nombre: 'Añil',
    dot: '#2E75B6',
    vars: {
      '--t-primary':        '#1A2E4A',
      '--t-primary-hover':  '#2E75B6',
      '--t-secondary':      '#2E75B6',
      '--t-secondary-rgb':  '46,117,182',
      '--t-accent-light':   '#EBF3FB',
      '--t-sidebar-border': '#2E75B6',
      '--t-text-on-primary':'#ffffff',
    },
  },
  esmeralda: {
    id: 'esmeralda',
    nombre: 'Esmeralda',
    dot: '#059669',
    vars: {
      '--t-primary':        '#064E3B',
      '--t-primary-hover':  '#065F46',
      '--t-secondary':      '#059669',
      '--t-secondary-rgb':  '5,150,105',
      '--t-accent-light':   '#D1FAE5',
      '--t-sidebar-border': '#065F46',
      '--t-text-on-primary':'#ffffff',
    },
  },
  carbon: {
    id: 'carbon',
    nombre: 'Carbón',
    dot: '#52525B',
    vars: {
      '--t-primary':        '#18181B',
      '--t-primary-hover':  '#27272A',
      '--t-secondary':      '#52525B',
      '--t-secondary-rgb':  '82,82,91',
      '--t-accent-light':   '#F4F4F5',
      '--t-sidebar-border': '#3F3F46',
      '--t-text-on-primary':'#ffffff',
    },
  },
  cobre: {
    id: 'cobre',
    nombre: 'Cobre',
    dot: '#C2410C',
    vars: {
      '--t-primary':        '#431407',
      '--t-primary-hover':  '#7C2D12',
      '--t-secondary':      '#C2410C',
      '--t-secondary-rgb':  '194,65,12',
      '--t-accent-light':   '#FFF7ED',
      '--t-sidebar-border': '#7C2D12',
      '--t-text-on-primary':'#ffffff',
    },
  },
  indigo: {
    id: 'indigo',
    nombre: 'Índigo',
    dot: '#4F46E5',
    vars: {
      '--t-primary':        '#1E1B4B',
      '--t-primary-hover':  '#312E81',
      '--t-secondary':      '#4F46E5',
      '--t-secondary-rgb':  '79,70,229',
      '--t-accent-light':   '#EEF2FF',
      '--t-sidebar-border': '#3730A3',
      '--t-text-on-primary':'#ffffff',
    },
  },
}

const ThemeContext = createContext()

function aplicarTema(tema) {
  const root = document.documentElement
  Object.entries(tema.vars).forEach(([prop, val]) => {
    root.style.setProperty(prop, val)
  })
}

export function ThemeProvider({ children }) {
  const [temaId, setTemaId] = useState(
    () => localStorage.getItem('briami_tema') || 'anil'
  )

  useEffect(() => {
    const tema = TEMAS[temaId] || TEMAS.anil
    aplicarTema(tema)
    localStorage.setItem('briami_tema', temaId)
  }, [temaId])

  return (
    <ThemeContext.Provider value={{ temaId, setTemaId, temas: TEMAS }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
