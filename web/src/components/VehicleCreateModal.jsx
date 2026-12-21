import { useEffect, useId, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'

const IMAGE_MAX_BYTES = 1_500_000

const STATUS_OPTIONS = [
  { value: 'active', label: 'Activa' },
  { value: 'en_viaje', label: 'En viaje' },
  { value: 'out_of_service', label: 'Fuera de servicio' },
]

export default function VehicleCreateModal({ open, onClose, onCreated }) {
  const titleId = useId()
  const closeRef = useRef(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [operationalStatus, setOperationalStatus] = useState('active')
  const [odometerKm, setOdometerKm] = useState('')
  const [imagePreview, setImagePreview] = useState(null)
  const [imageDataUrl, setImageDataUrl] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setCode('')
    setName('')
    setOperationalStatus('active')
    setOdometerKm('')
    setImagePreview(null)
    setImageDataUrl(null)
    const t = window.setTimeout(() => closeRef.current?.focus(), 50)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  function onPickImage(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > IMAGE_MAX_BYTES) {
      setError('La imagen debe pesar menos de 1,5 MB.')
      e.target.value = ''
      return
    }
    if (!file.type.startsWith('image/')) {
      setError('Selecciona un archivo de imagen.')
      e.target.value = ''
      return
    }
    setError('')
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result === 'string') {
        setImageDataUrl(result)
        setImagePreview(result)
      }
    }
    reader.readAsDataURL(file)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const body = {
        code: code.trim(),
        name: name.trim(),
        operationalStatus,
      }
      const odo = odometerKm.trim() ? Number(odometerKm) : undefined
      if (odo !== undefined && Number.isFinite(odo) && odo >= 0) {
        body.odometerKm = odo
      }
      if (imageDataUrl) {
        body.imageUrl = imageDataUrl
      }
      await apiFetch('/api/v1/fleet/vehicles', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      onCreated?.()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el vehículo')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div className="fleet-modal-root" role="presentation">
      <button type="button" className="fleet-modal-backdrop" aria-label="Cerrar" onClick={onClose} />
      <div
        className="fleet-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="fleet-modal-header">
          <h2 id={titleId} className="fleet-modal-title">
            Nueva motocarrucha<span className="fleet-modal-title-dot">.</span>
          </h2>
          <button ref={closeRef} type="button" className="fleet-modal-close" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>
        <p className="fleet-modal-sub">Completa los datos. El código debe ser único.</p>

        <form className="fleet-modal-form" onSubmit={handleSubmit}>
          <label className="fleet-modal-field">
            <span>Código</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Ej. MC-03"
              required
              maxLength={64}
              autoComplete="off"
            />
          </label>
          <label className="fleet-modal-field">
            <span>Nombre</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre visible"
              required
              maxLength={128}
            />
          </label>
          <label className="fleet-modal-field">
            <span>Estado operativo</span>
            <select value={operationalStatus} onChange={(e) => setOperationalStatus(e.target.value)}>
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="fleet-modal-field">
            <span>Odómetro inicial (opcional)</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={odometerKm}
              onChange={(e) => setOdometerKm(e.target.value)}
              placeholder="0"
            />
          </label>
          <div className="fleet-modal-field">
            <span className="fleet-modal-field-label">Imagen (opcional)</span>
            <label className="fleet-modal-upload">
              <input type="file" accept="image/*" onChange={onPickImage} className="fleet-modal-file" />
              <span className="fleet-modal-upload-preview">
                {imagePreview ? (
                  <img src={imagePreview} alt="" />
                ) : (
                  <span className="fleet-modal-upload-placeholder">Toca para elegir imagen</span>
                )}
              </span>
            </label>
            <span className="fleet-modal-hint">Máx. 1,5 MB</span>
          </div>

          {error ? (
            <p className="fleet-modal-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="fleet-modal-actions">
            <button type="button" className="fleet-modal-btn fleet-modal-btn--ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="fleet-modal-btn fleet-modal-btn--primary" disabled={saving}>
              {saving ? 'Creando…' : 'Crear vehículo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
