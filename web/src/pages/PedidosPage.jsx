import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import OrderWideCard from '../components/OrderWideCard.jsx'
import PedidosKpiSkeleton from '../components/PedidosKpiSkeleton.jsx'
import { PedidosOrdersSkeleton } from '../components/PedidosPageSkeleton.jsx'
import WarehouseMapPicker from '../components/WarehouseMapPicker.jsx'
import { useDriverShift } from '../context/DriverShiftContext.jsx'
import { apiFetch, getApiBase, getCurrentUser } from '../lib/api'
import {
  startDriverLocationTracking,
  stopDriverLocationTracking,
} from '../lib/driverLocationTracking.js'
import { subscribeOrdersLiveSync } from '../lib/ordersLiveSync.js'
import { canAssignTransportReaction, canManageTransportFeedback } from '../lib/transportFeedback.js'
import './fleet.css'

const LIMIT = 200
/** Refresco silencioso para otras pestañas / dispositivos (ms). */
const ORDERS_POLL_MS = 15000

/** Porcentaje respecto al total de pedidos sincronizados (referencia 100%). */
function pctOfSync(part, syncedTotal) {
  const t = Number(syncedTotal)
  const p = Number(part)
  if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(p) || p <= 0) return 0
  return Math.min(100, Math.round((p / t) * 100))
}

function OrderKpiDonut({ percent, gradientId, stops }) {
  const cx = 24
  const cy = 24
  const r = 18
  const c = 2 * Math.PI * r
  const p = Math.min(100, Math.max(0, Number(percent)))
  const dash = (p / 100) * c
  return (
    <svg className="fleet-pedidos-kpi-donut" width="56" height="56" viewBox="0 0 48 48" aria-hidden>
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          {stops.map((s, i) => (
            <stop key={i} offset={s.offset} stopColor={s.color} />
          ))}
        </linearGradient>
      </defs>
      <circle
        className="fleet-pedidos-kpi-donut__track"
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        strokeWidth="3.5"
      />
      <circle
        className="fleet-pedidos-kpi-donut__arc"
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${c}`}
        transform={`rotate(-90 ${cx} ${cy})`}
        style={{ filter: 'drop-shadow(0 0 6px rgba(255,255,255,0.15))' }}
      />
    </svg>
  )
}

const FILTER = {
  pending: 'pending',
  inProgress: 'inProgress',
  completed: 'completed',
  synced: 'synced',
}

const FILTER_LABEL = {
  [FILTER.pending]: 'Pendientes',       
  [FILTER.inProgress]: 'En proceso',
  [FILTER.completed]: 'Completados',
  [FILTER.synced]: 'Sincronizados',
}

const FILTER_SECTION_TITLE = {
  [FILTER.pending]: 'Pedidos pendientes',
  [FILTER.inProgress]: 'Pedidos en proceso',
  [FILTER.completed]: 'Pedidos completados',
  [FILTER.synced]: 'Todos los pedidos sincronizados',
}

function parseBooleanEnv(value) {
  if (value == null) return null
  const normalized = String(value).trim().toLowerCase()
  if (normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on') {
    return true
  }
  if (normalized === '0' || normalized === 'false' || normalized === 'no' || normalized === 'off') {
    return false
  }
  return null
}

function filterRowsByKpi(rows, filterKey) {
  if (filterKey === FILTER.synced) return rows
  const map = { [FILTER.pending]: 0, [FILTER.inProgress]: 1, [FILTER.completed]: 2 }
  const want = map[filterKey]
  return rows.filter((row) => Number(row.status) === want)
}

function toNumberOrNull(v) {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function isValidCoord(lat, lng) {
  if (lat == null || lng == null) return false
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false
  if (lat === 0 && lng === 0) return false
  return true
}

export default function PedidosPage() {
  const navigate = useNavigate()
  const kpiId = useId().replace(/:/g, '')
  const user = getCurrentUser()
  const isAdmin = user?.role === 'admin'
  const canOpenObservationsModal = canManageTransportFeedback(user)
  const assignTransportReaction = canAssignTransportReaction(user)
  const apiBase = getApiBase().toLowerCase()
  const explicitCorporateSync = parseBooleanEnv(import.meta.env.VITE_CORPORATE_SYNC_ENABLED)
  const corporateSyncEnabled =
    explicitCorporateSync ?? !(apiBase.includes('railway.app') || apiBase.includes('up.railway.app'))
  const driverShift = useDriverShift()
  const isDriver = driverShift.isDriver
  const shiftVehicleId = driverShift.shift?.vehicleId ?? null
  /** No usar `!!vehicleId`: el id 0 sería falso; el turno debe existir y tener unidad. */
  const driverHasUnitForShift =
    driverShift.shift != null && shiftVehicleId != null && shiftVehicleId !== ''

  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const [syncMessage, setSyncMessage] = useState('')
  const [cards, setCards] = useState({ pending: 0, inProgress: 0, completed: 0, total: 0, synced: 0 })
  const [rows, setRows] = useState([])
  const [kpiFilter, setKpiFilter] = useState(() => FILTER.pending)
  const [orderAction, setOrderAction] = useState(null)
  const [orderActionDoc, setOrderActionDoc] = useState(null)
  const [destinationModalOpen, setDestinationModalOpen] = useState(false)
  const [destinationDoc, setDestinationDoc] = useState('')
  const [destinationMapsLink, setDestinationMapsLink] = useState('')
  const [destinationAddress, setDestinationAddress] = useState('')
  const [destinationLat, setDestinationLat] = useState(null)
  const [destinationLng, setDestinationLng] = useState(null)
  const [destinationSource, setDestinationSource] = useState(null)
  const [destinationNote, setDestinationNote] = useState('')
  const [originLat, setOriginLat] = useState(null)
  const [originLng, setOriginLng] = useState(null)
  const [destinationSavedFeedback, setDestinationSavedFeedback] = useState('')
  const [destinationSaving, setDestinationSaving] = useState(false)
  const [destinationError, setDestinationError] = useState('')

  const load = useCallback(async () => {
    setError('')
    setLoading(true)
    try {
      const [dash, orders] = await Promise.all([
        apiFetch('/api/v1/tracking/pedidos/dashboard'),
        apiFetch(`/api/v1/tracking/pedidos/stored?page=1&perPage=${LIMIT}`),
      ])
      setCards(dash?.cards ?? { pending: 0, inProgress: 0, completed: 0, total: 0, synced: 0 })
      setRows(orders?.data ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar dashboard')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  const applyTransportReactionToRow = useCallback((patch) => {
    const doc = patch?.numeroDocumento
    if (doc == null || doc === '') return
    const docStr = String(doc)
    setRows((prev) =>
      prev.map((row) =>
        String(row.numeroDocumento) === docStr
          ? {
              ...row,
              adminReaction: patch.adminReaction ?? null,
              adminFeedbackAt: patch.adminFeedbackAt ?? null,
            }
          : row
      )
    )
  }, [])

  const refreshOrdersSilently = useCallback(async () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    try {
      const [dash, orders] = await Promise.all([
        apiFetch('/api/v1/tracking/pedidos/dashboard'),
        apiFetch(`/api/v1/tracking/pedidos/stored?page=1&perPage=${LIMIT}`),
      ])
      setCards(dash?.cards ?? { pending: 0, inProgress: 0, completed: 0, total: 0, synced: 0 })
      setRows(orders?.data ?? [])
    } catch {
      /* no molestar al usuario en segundo plano */
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    return subscribeOrdersLiveSync((msg) => {
      if (msg.type === 'transportReaction' && msg.payload) applyTransportReactionToRow(msg.payload)
    })
  }, [applyTransportReactionToRow])

  useEffect(() => {
    const id = window.setInterval(() => {
      void refreshOrdersSilently()
    }, ORDERS_POLL_MS)
    return () => window.clearInterval(id)
  }, [refreshOrdersSilently])

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') void refreshOrdersSilently()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [refreshOrdersSilently])

  const syncedRef = cards.synced ?? 0
  const pctPending = pctOfSync(cards.pending, syncedRef)
  const pctProgress = pctOfSync(cards.inProgress, syncedRef)
  const pctCompleted = pctOfSync(cards.completed, syncedRef)
  const pctSynced = syncedRef > 0 ? 100 : 0

  /** Una motocarrucha solo puede tener un pedido en traslado (status 1) a la vez. */
  const driverHasTripInProgress = useMemo(() => {
    if (!isDriver || !driverHasUnitForShift) return false
    return rows.some(
      (r) =>
        Number(r.status) === 1 &&
        r.vehicleId != null &&
        Number(r.vehicleId) === Number(shiftVehicleId)
    )
  }, [isDriver, driverHasUnitForShift, shiftVehicleId, rows])

  const filteredRows = useMemo(() => filterRowsByKpi(rows, kpiFilter), [rows, kpiFilter])

  async function handleSync() {
    setSyncing(true)
    setError('')
    setSyncMessage('')
    try {
      const result = await apiFetch(`/api/v1/tracking/pedidos/sync?limit=${LIMIT}`, { method: 'POST' })
      setSyncMessage(result?.message ?? 'Sincronización completada')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al sincronizar')
    } finally {
      setSyncing(false)
    }
  }

  async function handleTakeOrder(row) {
    const doc = row.numeroDocumento
    setOrderAction('take')
    setOrderActionDoc(doc)
    setError('')
    try {
      await apiFetch('/api/v1/tracking/pedidos/claim', {
        method: 'POST',
        body: JSON.stringify({ numeroDocumento: doc }),
      })
      await startDriverLocationTracking(doc)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo tomar el pedido')
    } finally {
      setOrderAction(null)
      setOrderActionDoc(null)
    }
  }

  async function handleCompleteOrder(row) {
    const doc = row.numeroDocumento
    setOrderAction('complete')
    setOrderActionDoc(doc)
    setError('')
    try {
      await apiFetch('/api/v1/tracking/pedidos/complete', {
        method: 'POST',
        body: JSON.stringify({ numeroDocumento: doc }),
      })
      await stopDriverLocationTracking()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el pedido')
    } finally {
      setOrderAction(null)
      setOrderActionDoc(null)
    }
  }

  function openDestinationModal(row) {
    setDestinationDoc(String(row.numeroDocumento ?? ''))
    // Aunque no se edite en UI, se conserva para no borrarlo al guardar.
    setDestinationMapsLink(String(row.destinationMapsLink ?? ''))
    setDestinationAddress(String(row.destinationAddress ?? ''))
    setDestinationNote(String(row.destinationNote ?? ''))
    const dLat = toNumberOrNull(row.destinationLat)
    const dLng = toNumberOrNull(row.destinationLng)
    const oLat = toNumberOrNull(row.originLat)
    const oLng = toNumberOrNull(row.originLng)

    setOriginLat(oLat)
    setOriginLng(oLng)

    if (isValidCoord(dLat, dLng)) {
      setDestinationLat(dLat)
      setDestinationLng(dLng)
      setDestinationSource(row.destinationSource ?? 'admin_map')
    } else if (isValidCoord(oLat, oLng)) {
      // Pedido sin destino: usar origen como punto de partida.
      setDestinationLat(oLat)
      setDestinationLng(oLng)
      setDestinationSource('admin_map')
    } else {
      setDestinationLat(null)
      setDestinationLng(null)
      setDestinationSource(null)
    }
    setDestinationError('')
    setDestinationModalOpen(true)
  }

  function handleDestinationMapChange({ latitude, longitude }) {
    setDestinationLat(latitude)
    setDestinationLng(longitude)
    setDestinationSource('admin_map')
  }

  async function saveDestination() {
    if (!destinationDoc) return
    if (!isValidCoord(destinationLat, destinationLng)) {
      setDestinationError('Selecciona una ubicación en el mapa')
      return
    }
    setDestinationError('')
    setDestinationSaving(true)
    setDestinationError('')
    setError('')
    try {
      await apiFetch(`/api/v1/tracking/pedidos/${encodeURIComponent(destinationDoc)}/destination`, {
        method: 'PATCH',
        body: JSON.stringify({
          numeroDocumento: destinationDoc,
          destinationAddress: destinationAddress.trim() || null,
          destinationLat,
          destinationLng,
          destinationSource: destinationSource || 'admin_map',
          googleMapsLink: String(destinationMapsLink ?? '').trim() || undefined,
          destinationNote: destinationNote.trim() || null,
        }),
      })
      setDestinationModalOpen(false)
      setDestinationSavedFeedback('Destino guardado correctamente')
      window.setTimeout(() => setDestinationSavedFeedback(''), 3000)
      await refreshOrdersSilently()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar destino'
      setDestinationError(msg)
      setError(msg)
    } finally {
      setDestinationSaving(false)
    }
  }

  return (
    <div className="fleet-shell">
      <div className="fleet-shell-inner fleet-shell-inner--wide">
        {destinationSavedFeedback ? (
          <div className="fleet-toast-success" role="status">
            {destinationSavedFeedback}
          </div>
        ) : null}
        <header className="fleet-page-head">
          <div>
            <h1 className="fleet-page-title">
              Pedidos<span className="fleet-page-title-dot">.</span>
            </h1>
          </div>
          <div className="fleet-head-actions">
            <button type="button" className="fleet-btn-refresh" onClick={load} disabled={loading || syncing}>
              {loading ? 'Actualizando…' : 'Actualizar'}
            </button>
            {isAdmin && corporateSyncEnabled ? (
              <button type="button" className="fleet-btn-new" onClick={handleSync} disabled={loading || syncing}>
                {syncing ? 'Sincronizando…' : 'Sincronizar desde corporativo'}
              </button>
            ) : null}
          </div>
        </header>

        {error ? <div className="fleet-banner-error">{error}</div> : null}
        {syncMessage ? (
          <div className="fleet-banner-success" role="status">
            {syncMessage}
          </div>
        ) : null}

        {loading ? (
          <PedidosKpiSkeleton />
        ) : (
          <div className="fleet-kpi-row fleet-pedidos-kpi-grid" aria-label="Resumen de pedidos">
            <button
              type="button"
              className={`fleet-pedidos-kpi-card fleet-pedidos-kpi-card--pending${kpiFilter === FILTER.pending ? ' is-active' : ''}`}
              onClick={() => setKpiFilter(FILTER.pending)}
              aria-pressed={kpiFilter === FILTER.pending}
              aria-label={`Pendientes: ${cards.pending} pedidos, ${pctPending} por ciento del total sincronizado. Filtrar tabla`}
            >
              <div className="fleet-pedidos-kpi-card__main">
                <div className="fleet-pedidos-kpi-card__copy">
                  <span className="fleet-pedidos-kpi-card__label">{FILTER_LABEL[FILTER.pending]}</span>
                  <span className="fleet-pedidos-kpi-card__value">{cards.pending}</span>
                  <span className="fleet-pedidos-kpi-card__meta">
                    {syncedRef > 0 ? `${pctPending}% respecto a ${syncedRef} sincronizados` : 'Sin base de sincronizados'}
                  </span>
                </div>
                <div className="fleet-pedidos-kpi-card__ring">
                  <OrderKpiDonut
                    percent={pctPending}
                    gradientId={`${kpiId}-g-pending`}
                    stops={[
                      { offset: '0%', color: '#fb923c' },
                      { offset: '100%', color: '#f43f5e' },
                    ]}
                  />
                  <span className="fleet-pedidos-kpi-card__pct">{pctPending}%</span>
                </div>
              </div>
            </button>

            <button
              type="button"
              className={`fleet-pedidos-kpi-card fleet-pedidos-kpi-card--progress${kpiFilter === FILTER.inProgress ? ' is-active' : ''}`}
              onClick={() => setKpiFilter(FILTER.inProgress)}
              aria-pressed={kpiFilter === FILTER.inProgress}
              aria-label={`En proceso: ${cards.inProgress} pedidos, ${pctProgress} por ciento del total sincronizado. Filtrar tabla`}
            >
              <div className="fleet-pedidos-kpi-card__main">
                <div className="fleet-pedidos-kpi-card__copy">
                  <span className="fleet-pedidos-kpi-card__label">{FILTER_LABEL[FILTER.inProgress]}</span>
                  <span className="fleet-pedidos-kpi-card__value">{cards.inProgress}</span>
                  <span className="fleet-pedidos-kpi-card__meta">
                    {syncedRef > 0 ? `${pctProgress}% respecto a ${syncedRef} sincronizados` : 'Sin base de sincronizados'}
                  </span>
                </div>
                <div className="fleet-pedidos-kpi-card__ring">
                  <OrderKpiDonut
                    percent={pctProgress}
                    gradientId={`${kpiId}-g-progress`}
                    stops={[
                      { offset: '0%', color: '#38bdf8' },
                      { offset: '100%', color: '#2196f3' },
                    ]}
                  />
                  <span className="fleet-pedidos-kpi-card__pct">{pctProgress}%</span>
                </div>
              </div>
            </button>

            <button
              type="button"
              className={`fleet-pedidos-kpi-card fleet-pedidos-kpi-card--done${kpiFilter === FILTER.completed ? ' is-active' : ''}`}
              onClick={() => setKpiFilter(FILTER.completed)}
              aria-pressed={kpiFilter === FILTER.completed}
              aria-label={`Completados: ${cards.completed} pedidos, ${pctCompleted} por ciento del total sincronizado. Filtrar tabla`}
            >
              <div className="fleet-pedidos-kpi-card__main">
                <div className="fleet-pedidos-kpi-card__copy">
                  <span className="fleet-pedidos-kpi-card__label">{FILTER_LABEL[FILTER.completed]}</span>
                  <span className="fleet-pedidos-kpi-card__value">{cards.completed}</span>
                  <span className="fleet-pedidos-kpi-card__meta">
                    {syncedRef > 0 ? `${pctCompleted}% respecto a ${syncedRef} sincronizados` : 'Sin base de sincronizados'}
                  </span>
                </div>
                <div className="fleet-pedidos-kpi-card__ring">
                  <OrderKpiDonut
                    percent={pctCompleted}
                    gradientId={`${kpiId}-g-done`}
                    stops={[
                      { offset: '0%', color: '#4ade80' },
                      { offset: '100%', color: '#22c55e' },
                    ]}
                  />
                  <span className="fleet-pedidos-kpi-card__pct">{pctCompleted}%</span>
                </div>
              </div>
            </button>

            <button
              type="button"
              className={`fleet-pedidos-kpi-card fleet-pedidos-kpi-card--sync${kpiFilter === FILTER.synced ? ' is-active' : ''}`}
              onClick={() => setKpiFilter(FILTER.synced)}
              aria-pressed={kpiFilter === FILTER.synced}
              aria-label={`Sincronizados: ${cards.synced} pedidos, referencia cien por ciento. Mostrar todos en tabla`}
            >
              <div className="fleet-pedidos-kpi-card__main">
                <div className="fleet-pedidos-kpi-card__copy">
                  <span className="fleet-pedidos-kpi-card__label">{FILTER_LABEL[FILTER.synced]}</span>
                  <span className="fleet-pedidos-kpi-card__value">{cards.synced}</span>
                  <span className="fleet-pedidos-kpi-card__meta">
                    {cards.total != null ? `Referencia 100% · corporativo ${cards.total}` : 'Referencia 100% del resumen'}
                  </span>
                </div>
                <div className="fleet-pedidos-kpi-card__ring">
                  <OrderKpiDonut
                    percent={pctSynced}
                    gradientId={`${kpiId}-g-sync`}
                    stops={[
                      { offset: '0%', color: '#a78bfa' },
                      { offset: '55%', color: '#7c3aed' },
                      { offset: '100%', color: '#2196f3' },
                    ]}
                  />
                  <span className="fleet-pedidos-kpi-card__pct">{pctSynced}%</span>
                </div>
              </div>
            </button>
          </div>
        )}
      </div>

      <div className="fleet-shell-inner fleet-shell-inner--wide">
        <section
          className="fleet-glass-panel fleet-panel-card"
          aria-label="Listado de pedidos"
          aria-busy={loading}
        >
          <h2 className="fleet-section-title">{FILTER_SECTION_TITLE[kpiFilter]}</h2>
          {isDriver && driverHasUnitForShift ? (
            <p className="fleet-pedidos-driver-hint" role="note">
              <strong>Tomar pedido:</strong> aparece en la tarjeta solo si el pedido está{' '}
              <strong>pendiente</strong>, <strong>sin unidad asignada</strong> y tú no tienes ya otro
              traslado en curso. Usa el filtro <strong>Pendientes</strong> arriba si no ves el botón.
            </p>
          ) : null}

          {loading ? (
            <PedidosOrdersSkeleton />
          ) : (
            <div key={kpiFilter} className="fleet-pedidos-cards">
              {rows.length === 0 ? (
                <p className="fleet-page-sub">No hay pedidos sincronizados.</p>
              ) : filteredRows.length === 0 ? (
                <p className="fleet-page-sub">No hay pedidos en esta categoría con el filtro actual.</p>
              ) : (
                filteredRows.map((row) => {
                  const st = Number(row.status)
                  const vid = row.vehicleId != null ? Number(row.vehicleId) : null
                  const showTake =
                    isDriver &&
                    driverHasUnitForShift &&
                    st === 0 &&
                    vid == null &&
                    !driverHasTripInProgress
                  const showComplete =
                    st === 1 &&
                    (isAdmin || (isDriver && driverHasUnitForShift && vid === shiftVehicleId))
                  const busy =
                    orderActionDoc === row.numeroDocumento ? orderAction : null
                  const hasDestination =
                    isValidCoord(toNumberOrNull(row.destinationLat), toNumberOrNull(row.destinationLng)) ||
                    String(row.destinationMapsLink ?? '').trim().length > 0
                  return (
                    <OrderWideCard
                      key={row.id}
                      order={row}
                      contextVehicle={null}
                      showTakeOrder={showTake}
                      showCompleteOrder={showComplete}
                      onTakeOrder={() => handleTakeOrder(row)}
                      onCompleteOrder={() => handleCompleteOrder(row)}
                      actionBusy={busy}
                      canAssignTransportReaction={assignTransportReaction}
                      canOpenObservationsModal={canOpenObservationsModal}
                      onTransportReactionSaved={applyTransportReactionToRow}
                      onOrderRefresh={load}
                      onOpenLiveMap={() =>
                        navigate(`/pedidos/${encodeURIComponent(String(row.numeroDocumento ?? ''))}/mapa`)
                      }
                      onEditDestination={isAdmin ? () => openDestinationModal(row) : undefined}
                      hasDestination={hasDestination}
                    />
                  )
                })
              )}
            </div>
          )}
        </section>
      </div>

      {destinationModalOpen ? (
        <div className="fleet-modal-root" role="dialog" aria-modal="true" aria-label="Definir destino">
          <button
            type="button"
            className="fleet-modal-backdrop"
            onClick={() => {
              if (!destinationSaving) setDestinationModalOpen(false)
            }}
            aria-label="Cerrar modal"
          />
          <div className="fleet-modal-panel fleet-modal-dest">
            <header className="fleet-modal-header">
              <h3 className="fleet-modal-title">
                Definir destino<span className="fleet-modal-title-dot">.</span>
              </h3>
              <button
                type="button"
                className="fleet-modal-close"
                onClick={() => setDestinationModalOpen(false)}
                disabled={destinationSaving}
              >
                ×
              </button>
            </header>
            <p className="fleet-modal-sub">Pedido {destinationDoc}</p>
            {destinationError ? (
              <p className="fleet-banner-error" role="alert">
                {destinationError}
              </p>
            ) : null}
            <div className="fleet-modal-form">
              <section className="fleet-modal-section">
                <WarehouseMapPicker
                  latitude={destinationLat}
                  longitude={destinationLng}
                  onChange={handleDestinationMapChange}
                />
                {!isValidCoord(destinationLat, destinationLng) ? (
                  <small className="fleet-modal-hint">
                    Click en el mapa o arrastra el pin para fijar el destino.
                  </small>
                ) : null}
              </section>

              <section className="fleet-modal-section">
                <label className="fleet-modal-field">
                  <span>Dirección de destino (opcional)</span>
                </label>
                <input
                  className="fleet-modal-input"
                  value={destinationAddress}
                  onChange={(e) => setDestinationAddress(e.target.value)}
                  placeholder="Solo si quieres respaldo o referencia escrita"
                />
              </section>

              <section className="fleet-modal-section">
                <label className="fleet-modal-field">
                  <span>Referencia / Nota para el repartidor</span>
                </label>
                <textarea
                  className="fleet-modal-textarea"
                  value={destinationNote}
                  onChange={(e) => setDestinationNote(e.target.value)}
                  placeholder="Ej: portón verde, tocar timbre 2 veces, preguntar por María..."
                  maxLength={500}
                  rows={3}
                />
                <small className="fleet-modal-hint">{destinationNote.length}/500 caracteres</small>
              </section>

              <section className="fleet-modal-section fleet-modal-dest-coords">
                <div>
                  <label>Latitud</label>
                  <input
                    className="fleet-modal-input"
                    type="number"
                    step="any"
                    value={destinationLat ?? ''}
                    onChange={(e) => {
                      const v = e.target.value === '' ? null : Number(e.target.value)
                      setDestinationLat(Number.isFinite(v) ? v : null)
                      setDestinationSource('admin_map')
                    }}
                  />
                </div>
                <div>
                  <label>Longitud</label>
                  <input
                    className="fleet-modal-input"
                    type="number"
                    step="any"
                    value={destinationLng ?? ''}
                    onChange={(e) => {
                      const v = e.target.value === '' ? null : Number(e.target.value)
                      setDestinationLng(Number.isFinite(v) ? v : null)
                      setDestinationSource('admin_map')
                    }}
                  />
                </div>
              </section>

              <footer className="fleet-modal-actions fleet-modal-footer">
                <button
                  type="button"
                  className="fleet-modal-btn fleet-modal-btn--ghost"
                  onClick={() => setDestinationModalOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="fleet-modal-btn fleet-modal-btn--primary"
                  onClick={saveDestination}
                  disabled={destinationSaving || !isValidCoord(destinationLat, destinationLng)}
                >
                  {destinationSaving ? 'Guardando...' : 'Guardar destino'}
                </button>
              </footer>
            </div>
            {destinationError ? (
              <p className="fleet-banner-error fleet-modal-error" role="alert">
                {destinationError}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
