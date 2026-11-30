import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Noto Sans (fallback aberto da Segoe UI) servida pelo próprio site (sem dependência de serviços externos)
import '@fontsource/noto-sans/latin-400.css'
import '@fontsource/noto-sans/latin-ext-400.css'
import '@fontsource/noto-sans/latin-500.css'
import '@fontsource/noto-sans/latin-ext-500.css'
import '@fontsource/noto-sans/latin-600.css'
import '@fontsource/noto-sans/latin-ext-600.css'
import '@fontsource/noto-sans/latin-700.css'
import '@fontsource/noto-sans/latin-ext-700.css'
import '@fontsource/noto-sans/latin-800.css'
import '@fontsource/noto-sans/latin-ext-800.css'
import '@fontsource/noto-sans/latin-900.css'
import '@fontsource/noto-sans/latin-ext-900.css'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
