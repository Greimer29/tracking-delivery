import { useCallback, useEffect, useState } from 'react'

const STORAGE_PREFIX = 'tracking_settings_'

function loadStored(key, fallback) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key)
    return raw ?? fallback
  } catch {
    return fallback
  }
}

function saveStored(key, value) {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, value)
  } catch {
    /* ignore */
  }
}

export default function SettingsPage() {
  const [theme, setTheme] = useState(() => loadStored('theme', 'system'))
  const [locale, setLocale] = useState(() => loadStored('locale', 'es'))
  const [notifyPedidos, setNotifyPedidos] = useState(() => loadStored('notify_pedidos', '1') === '1')
  const [notifyFleet, setNotifyFleet] = useState(() => loadStored('notify_fleet', '1') === '1')
  const [savedHint, setSavedHint] = useState('')

  useEffect(() => {
    document.documentElement.dataset.appTheme = theme
  }, [theme])

  const persist = useCallback(() => {
    saveStored('theme', theme)
    saveStored('locale', locale)
    saveStored('notify_pedidos', notifyPedidos ? '1' : '0')
    saveStored('notify_fleet', notifyFleet ? '1' : '0')
    setSavedHint('Preferencias guardadas en este dispositivo.')
    window.setTimeout(() => setSavedHint(''), 3200)
  }, [theme, locale, notifyPedidos, notifyFleet])

  function handleSubmit(e) {
    e.preventDefault()
    persist()
  }

  return (
    <div className="panel">
      <header className="panel-header">
        <div>
          <h1>Configuración</h1>
          <p className="muted">Preferencias del panel LOBO.Go. Los cambios se guardan localmente en el navegador.</p>
        </div>
      </header>

      {savedHint ? (
        <p className="muted banner success-hint" role="status">
          {savedHint}
        </p>
      ) : null}

      <form className="settings-form" onSubmit={handleSubmit}>
        <section className="settings-section card">
          <h2 className="settings-section-title">Apariencia</h2>
          <p className="muted small settings-section-desc">Tema visual del panel (preparado para futuras versiones oscuras).</p>
          <label className="settings-field">
            <span>Tema</span>
            <select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="system">Igual que el sistema</option>
              <option value="light">Claro</option>
              <option value="dark">Oscuro (beta)</option>
            </select>
          </label>
        </section>

        <section className="settings-section card">
          <h2 className="settings-section-title">Idioma y región</h2>
          <label className="settings-field">
            <span>Idioma de la interfaz</span>
            <select value={locale} onChange={(e) => setLocale(e.target.value)}>
              <option value="es">Español</option>
              <option value="en">English (próximamente)</option>
            </select>
          </label>
        </section>

        <section className="settings-section card">
          <h2 className="settings-section-title">Notificaciones</h2>
          <p className="muted small settings-section-desc">Preferencias cuando el panel ofrezca avisos en tiempo real.</p>
          <label className="settings-toggle">
            <input
              type="checkbox"
              checked={notifyPedidos}
              onChange={(e) => setNotifyPedidos(e.target.checked)}
            />
            <span>Avisos de pedidos y sincronización</span>
          </label>
          <label className="settings-toggle">
            <input type="checkbox" checked={notifyFleet} onChange={(e) => setNotifyFleet(e.target.checked)} />
            <span>Avisos de vehículos y gastos</span>
          </label>
        </section>

        <section className="settings-section card">
          <h2 className="settings-section-title">Datos y privacidad</h2>
          <p className="muted small">
            La sesión y el token se almacenan en el navegador. Cierra sesión desde el menú de perfil si compartes este equipo.
            Para exportar o borrar datos personales, contacta a un administrador.
          </p>
        </section>

        <div className="settings-actions">
          <button type="submit" className="btn primary">
            Guardar preferencias
          </button>
        </div>
      </form>
    </div>
  )
}
