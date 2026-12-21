import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch, clearToken } from '../lib/api'
import { stopDriverLocationTracking } from '../lib/driverLocationTracking.js'
import { resolveSafeImageUrl } from '../lib/imageUrl.js'
import './driver-shift-modal.css'
import './skeleton.css'

const PLACEHOLDER_IMG = '/vehicle-placeholder.svg'

/**
 * Modal obligatorio para repartidor: elegir motocarrucha e iniciar turno del día.
 * @param {(vehicleId: number) => Promise<unknown>} props.startShift
 */
export default function DriverShiftModal({ startShift }) {
  const navigate = useNavigate()
  const [vehicles, setVehicles] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/v1/fleet/stats')
      const list = (res?.vehicles ?? []).filter((v) => v.operationalStatus !== 'out_of_service')
      setVehicles(list)
      if (list.length === 1) setSelectedId(list[0].id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar unidades')
      setVehicles([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function handleStart() {
    if (selectedId == null) {
      setError('Seleccione una motocarrucha')
      return
    }
    setSaving(true)
    setError('')
    try {
      await startShift(selectedId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar el turno')
    } finally {
      setSaving(false)
    }
  }

  function handleBackToLogin() {
    void stopDriverLocationTracking()
    clearToken()
    navigate('/login', { replace: true })
  }

  return (
    <div className="dsm-overlay" role="dialog" aria-modal="true" aria-labelledby="dsm-title">
      <div className="dsm-panel">
        <h2 id="dsm-title" className="dsm-title">
          Abrir turno del día
        </h2>
        <p className="dsm-desc">
          Indica en qué motocarrucha trabajarás hoy. Podrás registrar gastos y pedidos asociados a esta unidad hasta que cierres el
          turno.
        </p>

        {loading ? (
          <ul className="dsm-list" aria-busy="true" aria-label="Cargando motocarruchas">
            {[1, 2, 3].map((i) => (
              <li key={i}>
                <div className="dsm-unit dsm-unit--skeleton" aria-hidden="true">
                  <span className="dsm-unit-img">
                    <span className="sk sk-line" style={{ width: '100%', height: '100%', borderRadius: '12px' }} />
                  </span>
                  <span className="dsm-unit-text">
                    <span className="sk sk-line sk-w-40" style={{ height: '0.72rem' }} />
                    <span className="sk sk-line sk-w-70" style={{ height: '0.88rem', marginTop: '0.28rem' }} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : vehicles.length === 0 ? (
          <p className="dsm-error">No hay motocarruchas disponibles (activas). Contacte a un administrador.</p>
        ) : (
          <ul className="dsm-list">
            {vehicles.map((v) => {
              const sel = selectedId === v.id
              return (
                <li key={v.id}>
                  <button
                    type="button"
                    className={`dsm-unit${sel ? ' dsm-unit--selected' : ''}`}
                    onClick={() => setSelectedId(v.id)}
                    aria-pressed={sel}
                  >
                    <span className="dsm-unit-img">
                      <img src={resolveSafeImageUrl(v.imageUrl, PLACEHOLDER_IMG)} alt="" loading="lazy" />
                    </span>
                    <span className="dsm-unit-text">
                      <span className="dsm-unit-code">{v.code}</span>
                      <span className="dsm-unit-name">{v.name}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {error ? <p className="dsm-error">{error}</p> : null}

        <div className="dsm-actions">
          <button type="button" className="dsm-btn-secondary" onClick={handleBackToLogin} disabled={saving}>
            Volver al login
          </button>
          <button type="button" className="dsm-btn-primary" disabled={saving || loading || vehicles.length === 0} onClick={handleStart}>
            {saving ? 'Iniciando…' : 'Iniciar turno'}
          </button>
        </div>
      </div>
    </div>
  )
}
