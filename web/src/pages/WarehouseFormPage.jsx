import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import WarehouseMapPicker from '../components/WarehouseMapPicker.jsx'
import { createWarehouse, getWarehouse, updateWarehouse } from '../lib/warehousesApi.js'
import { extractLatLngFromGoogleMapsLink } from '../lib/googleMapsLink.js'
import './fleet.css'
import './WarehouseFormPage.css'

function isAuthError(err) {
  const m = String(err?.message ?? '').toLowerCase()
  return m.includes('401') || m.includes('unauthorized') || m.includes('no autorizado') || m.includes('token')
}

function parseOptionalCoord(raw) {
  const t = String(raw ?? '').trim()
  if (t === '') return null
  const n = Number(t)
  if (!Number.isFinite(n)) return NaN
  return n
}

export default function WarehouseFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isNew = !id

  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [mapsLink, setMapsLink] = useState('')
  const [linkApplyError, setLinkApplyError] = useState('')

  useEffect(() => {
    if (isNew) {
      setLoading(false)
      return
    }
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const w = await getWarehouse(id)
        if (cancelled) return
        setCode(String(w.code ?? ''))
        setName(String(w.name ?? ''))
        setAddress(String(w.address ?? ''))
        setLatitude(w.latitude != null && w.latitude !== '' ? String(w.latitude) : '')
        setLongitude(w.longitude != null && w.longitude !== '' ? String(w.longitude) : '')
        setIsActive(Boolean(w.isActive))
      } catch (err) {
        if (isAuthError(err)) {
          navigate('/login', { replace: true })
          return
        }
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo cargar el depósito')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [id, isNew, navigate])

  function validate() {
    if (isNew) {
      if (!code.trim()) return 'El código es obligatorio.'
    }
    if (!name.trim()) return 'El nombre es obligatorio.'
    const lat = parseOptionalCoord(latitude)
    const lng = parseOptionalCoord(longitude)
    if (Number.isNaN(lat) || Number.isNaN(lng)) return 'Latitud o longitud no son números válidos.'
    if (latitude.trim() !== '' && longitude.trim() === '') return 'Indica también la longitud, o vacía ambas.'
    if (longitude.trim() !== '' && latitude.trim() === '') return 'Indica también la latitud, o vacía ambas.'
    if (latitude.trim() !== '' && longitude.trim() !== '') {
      if (lat < -90 || lat > 90) return 'La latitud debe estar entre -90 y 90.'
      if (lng < -180 || lng > 180) return 'La longitud debe estar entre -180 y 180.'
    }
    return null
  }

  function buildPayload() {
    const lat = parseOptionalCoord(latitude)
    const lng = parseOptionalCoord(longitude)
    const coordsEmpty = latitude.trim() === '' && longitude.trim() === ''
    return {
      name: name.trim(),
      address: address.trim() || null,
      latitude: coordsEmpty ? null : lat,
      longitude: coordsEmpty ? null : lng,
      isActive,
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const v = validate()
    if (v) {
      setError(v)
      return
    }
    setSaving(true)
    try {
      if (isNew) {
        await createWarehouse({
          code: code.trim(),
          ...buildPayload(),
        })
      } else {
        await updateWarehouse(id, buildPayload())
      }
      navigate('/admin/warehouses', { state: { warehouseSuccess: 'Depósito guardado.' } })
    } catch (err) {
      if (isAuthError(err)) {
        navigate('/login', { replace: true })
        return
      }
      setError(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  function applyMapsLink() {
    setLinkApplyError('')
    const raw = mapsLink.trim()
    if (!raw) {
      setLinkApplyError('Pega un enlace de Google Maps.')
      return
    }
    const pos = extractLatLngFromGoogleMapsLink(raw)
    if (!pos) {
      setLinkApplyError('No se pudo extraer ubicación del link.')
      return
    }
    setLatitude(String(pos.lat))
    setLongitude(String(pos.lng))
  }

  if (loading) {
    return (
      <div className="fleet-shell fleet-warehouses-page">
        <div className="fleet-shell-inner fleet-shell-inner--wide">
          <p className="fleet-page-sub">Cargando depósito…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="fleet-shell fleet-warehouses-page">
      <div className="fleet-shell-inner fleet-shell-inner--wide">
        <header className="fleet-page-head">
          <div>
            <h1 className="fleet-page-title">
              {isNew ? 'Nuevo depósito' : 'Editar depósito'}
              <span className="fleet-page-title-dot">.</span>
            </h1>
            <p className="fleet-page-sub">
              {isNew
                ? 'Alta de un código de ubicación corporativa (único) con datos operativos para tracking.'
                : 'El código no se puede cambiar: está enlazado al sistema corporativo.'}
            </p>
          </div>
        </header>

        {error ? <div className="fleet-banner-error">{error}</div> : null}

        <form className="fleet-warehouse-form fleet-glass-panel fleet-panel-card" onSubmit={handleSubmit}>
          <div className="fleet-warehouse-form-grid fleet-warehouse-form-grid--2col">
            <label className="fleet-warehouse-field">
              <span>Código</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required={isNew}
                readOnly={!isNew}
                disabled={!isNew}
                autoComplete="off"
                maxLength={10}
              />
            </label>
            <label className="fleet-warehouse-field">
              <span>Nombre</span>
              <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} autoComplete="off" />
            </label>
          </div>

          <label className="fleet-warehouse-field">
            <span>Dirección</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={255} autoComplete="street-address" />
          </label>

          <div className="fleet-warehouse-form-grid fleet-warehouse-form-grid--2col">
            <label className="fleet-warehouse-field">
              <span>Latitud</span>
              <input
                type="number"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                step="any"
                placeholder="ej. 10.48"
              />
            </label>
            <label className="fleet-warehouse-field">
              <span>Longitud</span>
              <input
                type="number"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                step="any"
                placeholder="ej. -66.90"
              />
            </label>
          </div>

          <div className="fleet-warehouse-map-section">
            <h3>Ubicación en mapa</h3>
            <div className="fleet-warehouse-link-row">
              <input
                type="text"
                value={mapsLink}
                onChange={(e) => setMapsLink(e.target.value)}
                placeholder="https://maps.app.goo.gl/… o https://www.google.com/maps/…"
                aria-label="Enlace de Google Maps"
              />
              <button type="button" className="fleet-warehouse-apply-btn" onClick={applyMapsLink}>
                Aplicar
              </button>
            </div>
            {linkApplyError ? <p className="fleet-banner-error" style={{ marginTop: 0 }}>{linkApplyError}</p> : null}

            <WarehouseMapPicker
              latitude={latitude.trim() === '' ? null : latitude}
              longitude={longitude.trim() === '' ? null : longitude}
              onChange={({ latitude: lat, longitude: lng }) => {
                setLatitude(String(lat))
                setLongitude(String(lng))
              }}
            />
          </div>

          <label className="fleet-warehouse-check">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Activo
          </label>

          <div className="fleet-warehouse-actions">
            <Link to="/admin/warehouses" className="fleet-warehouse-actions__cancel">
              Cancelar
            </Link>
            <button type="submit" className="fleet-btn-new" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar depósito'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
