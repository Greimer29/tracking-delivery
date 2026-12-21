import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

window.addEventListener('error', (event) => {
  const msg = event?.error?.stack || event?.message || 'Error no controlado'
  console.error('[web][uncaught-error]', msg)
})

window.addEventListener('unhandledrejection', (event) => {
  const reason = event?.reason
  const msg = reason?.stack || reason?.message || String(reason ?? 'Promise rejection no controlada')
  console.error('[web][unhandled-rejection]', msg)
})

try {
  const t = localStorage.getItem('tracking_settings_theme')
  if (t && (t === 'light' || t === 'dark' || t === 'system')) {
    document.documentElement.dataset.appTheme = t
  }
} catch {
  /* ignore */
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
