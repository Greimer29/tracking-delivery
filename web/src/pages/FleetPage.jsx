import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import FleetExpenseModal from '../components/FleetExpenseModal.jsx'
import {
  FleetLoadingPanels,
  FleetLoadingStats,
  FleetVehicleStripSkeleton,
} from '../components/FleetLoadSkeleton.jsx'
import { FleetExpensesTableSkeleton, FleetHistogramSkeleton, FleetOrdersListSkeleton } from '../components/FleetPanelSkeletons.jsx'
import OrderWideCard from '../components/OrderWideCard.jsx'
import VehicleCreateModal from '../components/VehicleCreateModal.jsx'
import { useDriverShift } from '../context/DriverShiftContext.jsx'
import { apiFetch, getCurrentUser } from '../lib/api'
import {
  startDriverLocationTracking,
  stopDriverLocationTracking,
} from '../lib/driverLocationTracking.js'
import { resolveSafeImageUrl } from '../lib/imageUrl.js'
import { subscribeOrdersLiveSync } from '../lib/ordersLiveSync.js'
import { canAssignTransportReaction, canManageTransportFeedback } from '../lib/transportFeedback.js'
import './fleet.css'

const PLACEHOLDER_IMG = '/vehicle-placeholder.svg'
const FLEET_PANEL_POLL_MS = 15000

function formatMoney(value) {
  if (value == null) return '—'
  const n = Number(value)
  return Number.isFinite(n)
    ? n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : String(value)
}

function formatKm(value) {
  const n = Number(value ?? 0)
  return Number.isFinite(n)
    ? `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`
    : '—'
}

function capitalizeEs(s) {
  if (!s) return ''
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function statusLabel(status) {
  if (status === 'active') return 'Activa'
  if (status === 'out_of_service') return 'Fuera de servicio'
  if (status === 'en_viaje') return 'En viaje'
  return status ?? '—'
}

function cardPillClass(status) {
  if (status === 'active') return 'fleet-vcard-pill fleet-vcard-pill--active'
  if (status === 'out_of_service') return 'fleet-vcard-pill fleet-vcard-pill--off'
  if (status === 'en_viaje') return 'fleet-vcard-pill fleet-vcard-pill--trip'
  return 'fleet-vcard-pill'
}

function tableStatusClass(status) {
  if (status === 'active') return 'fleet-status fleet-status--ok'
  if (status === 'out_of_service') return 'fleet-status fleet-status--off'
  if (status === 'en_viaje') return 'fleet-status fleet-status--trip'
  return 'fleet-status'
}

function expenseTypeLabel(t) {
  if (t === 'gasolina') return 'Gasolina'
  if (t === 'pieza') return 'Pieza'
  if (t === 'averia') return 'Avería'
  return t ?? '—'
}

function formatShortDate(iso) {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })
  } catch {
    return iso
  }
}

export default function FleetPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const currentUser = getCurrentUser()
  const isAdmin = currentUser?.role === 'admin'
  const canOpenObservationsModal = canManageTransportFeedback(currentUser)
  const assignTransportReaction = canAssignTransportReaction(currentUser)
  const driverShift = useDriverShift()
  const isDriver = driverShift.isDriver
  const shiftVehicleId = driverShift.shift?.vehicleId ?? null

  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [savedHint, setSavedHint] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [expenseModalOpen, setExpenseModalOpen] = useState(false)
  const [selectedVehicleId, setSelectedVehicleId] = useState(null)
  const [panel, setPanel] = useState(null)
  const [panelLoading, setPanelLoading] = useState(false)
  const [panelError, setPanelError] = useState('')
  const [expandedOrderId, setExpandedOrderId] = useState(null)
  const [statusSaving, setStatusSaving] = useState(false)
  const [orderAction, setOrderAction] = useState(null)
  const [orderActionDoc, setOrderActionDoc] = useState(null)

  const load = useCallback(async () => {
    setError('')
    setLoading(true)
    try {
      const res = await apiFetch('/api/v1/fleet/stats')
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar vehículos')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const vehicles = data?.vehicles ?? []
  const stripVehicles = useMemo(() => {
    if (isDriver && shiftVehicleId != null) {
      return vehicles.filter((v) => Number(v.id) === Number(shiftVehicleId))
    }
    return vehicles
  }, [isDriver, shiftVehicleId, vehicles])
  const hasVehicles = vehicles.length > 0
  const hasStripVehicles = stripVehicles.length > 0

  /** Repartidor: solo un pedido en traslado por motocarrucha; panel lista pedidos de la unidad seleccionada. */
  const driverHasTripInProgressOnPanel = useMemo(() => {
    if (!isDriver || shiftVehicleId == null || selectedVehicleId == null) return false
    if (Number(selectedVehicleId) !== Number(shiftVehicleId)) return false
    return (panel?.orders ?? []).some(
      (o) =>
        Number(o.status) === 1 &&
        o.vehicleId != null &&
        Number(o.vehicleId) === Number(shiftVehicleId)
    )
  }, [isDriver, shiftVehicleId, selectedVehicleId, panel?.orders])

  useEffect(() => {
    if (!hasVehicles) {
      setSelectedVehicleId(null)
      return
    }
    if (isDriver && shiftVehicleId != null) {
      const match = vehicles.some((v) => Number(v.id) === Number(shiftVehicleId))
      setSelectedVehicleId(match ? Number(shiftVehicleId) : null)
      return
    }
    setSelectedVehicleId((prev) => {
      if (prev != null && vehicles.some((v) => Number(v.id) === Number(prev))) return prev
      return null
    })
  }, [hasVehicles, vehicles, isDriver, shiftVehicleId])

  useEffect(() => {
    if (!hasVehicles || isDriver) return
    const fromQuery = Number(searchParams.get('vehicleId'))
    if (!Number.isFinite(fromQuery) || fromQuery < 1) return
    const exists = vehicles.some((v) => Number(v.id) === Number(fromQuery))
    if (exists) {
      setSelectedVehicleId(Number(fromQuery))
    }
  }, [searchParams, hasVehicles, vehicles, isDriver])

  const loadPanel = useCallback(async (vehicleId) => {
    if (vehicleId == null) {
      setPanel(null)
      return
    }
    setPanelError('')
    setPanelLoading(true)
    setExpandedOrderId(null)
    try {
      const res = await apiFetch(`/api/v1/fleet/vehicles/${vehicleId}/panel`)
      setPanel(res)
    } catch (err) {
      setPanel(null)
      setPanelError(err instanceof Error ? err.message : 'Error al cargar el panel')
    } finally {
      setPanelLoading(false)
    }
  }, [])

  const refreshPanelSilently = useCallback(async (vehicleId) => {
    if (vehicleId == null) return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    try {
      const res = await apiFetch(`/api/v1/fleet/vehicles/${vehicleId}/panel`)
      setPanel(res)
    } catch {
      /* segundo plano */
    }
  }, [])

  const applyTransportReactionToPanelOrder = useCallback((patch) => {
    const doc = patch?.numeroDocumento
    if (doc == null || doc === '') return
    const docStr = String(doc)
    setPanel((p) => {
      if (!p?.orders?.length) return p
      return {
        ...p,
        orders: p.orders.map((o) =>
          String(o.numeroDocumento) === docStr
            ? {
                ...o,
                adminReaction: patch.adminReaction ?? null,
                adminFeedbackAt: patch.adminFeedbackAt ?? null,
              }
            : o
        ),
      }
    })
  }, [])

  useEffect(() => {
    loadPanel(selectedVehicleId)
  }, [selectedVehicleId, loadPanel])

  useEffect(() => {
    return subscribeOrdersLiveSync((msg) => {
      if (msg.type === 'transportReaction' && msg.payload) applyTransportReactionToPanelOrder(msg.payload)
    })
  }, [applyTransportReactionToPanelOrder])

  useEffect(() => {
    if (selectedVehicleId == null) return
    const id = window.setInterval(() => {
      void refreshPanelSilently(selectedVehicleId)
    }, FLEET_PANEL_POLL_MS)
    return () => window.clearInterval(id)
  }, [selectedVehicleId, refreshPanelSilently])

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && selectedVehicleId != null) {
        void refreshPanelSilently(selectedVehicleId)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [selectedVehicleId, refreshPanelSilently])

  useEffect(() => {
    setExpenseModalOpen(false)
  }, [selectedVehicleId])

  const onExpenseSaved = useCallback(async () => {
    setSavedHint('Gasto registrado correctamente.')
    window.setTimeout(() => setSavedHint(''), 4000)
    await load()
    if (selectedVehicleId != null) await loadPanel(selectedVehicleId)
  }, [load, loadPanel, selectedVehicleId])

  const patchVehicleStatus = useCallback(
    async (operationalStatus) => {
      if (selectedVehicleId == null) return
      setStatusSaving(true)
      setPanelError('')
      try {
        await apiFetch(`/api/v1/fleet/vehicles/${selectedVehicleId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ operationalStatus }),
        })
        setSavedHint('Estado de la unidad actualizado.')
        window.setTimeout(() => setSavedHint(''), 4000)
        await load()
        await loadPanel(selectedVehicleId)
      } catch (err) {
        setPanelError(err instanceof Error ? err.message : 'Error al actualizar estado')
      } finally {
        setStatusSaving(false)
      }
    },
    [selectedVehicleId, load, loadPanel]
  )

  async function handleTakeOrder(row) {
    const doc = row.numeroDocumento
    setOrderAction('take')
    setOrderActionDoc(doc)
    setPanelError('')
    try {
      await apiFetch('/api/v1/tracking/pedidos/claim', {
        method: 'POST',
        body: JSON.stringify({ numeroDocumento: doc }),
      })
      await startDriverLocationTracking(doc)
      if (selectedVehicleId != null) await loadPanel(selectedVehicleId)
      await load()
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'No se pudo tomar el pedido')
    } finally {
      setOrderAction(null)
      setOrderActionDoc(null)
    }
  }

  async function handleCompleteOrder(row) {
    const doc = row.numeroDocumento
    setOrderAction('complete')
    setOrderActionDoc(doc)
    setPanelError('')
    try {
      await apiFetch('/api/v1/tracking/pedidos/complete', {
        method: 'POST',
        body: JSON.stringify({ numeroDocumento: doc }),
      })
      await stopDriverLocationTracking()
      if (selectedVehicleId != null) await loadPanel(selectedVehicleId)
      await load()
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'No se pudo completar el pedido')
    } finally {
      setOrderAction(null)
      setOrderActionDoc(null)
    }
  }

  const expenseRows = useMemo(() => {
    const groups = panel?.expensesByMonth ?? []
    const rows = []
    for (const g of groups) {
      for (const ex of g.items) rows.push(ex)
    }
    return rows.sort((a, b) => new Date(b.expenseDate).getTime() - new Date(a.expenseDate).getTime())
  }, [panel?.expensesByMonth])

  const hist = panel?.histogram ?? []
  const histMax = Math.max(1, ...hist.map((h) => h.count))
  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) ?? null
  const canEditVehicleStatus =
    isAdmin || (isDriver && shiftVehicleId != null && Number(selectedVehicleId) === Number(shiftVehicleId))

  return (
    <div className="fleet-shell">
      {isAdmin ? (
        <VehicleCreateModal open={modalOpen} onClose={() => setModalOpen(false)} onCreated={load} />
      ) : null}
      <FleetExpenseModal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        vehicleId={selectedVehicleId}
        vehicleLabel={selectedVehicle ? `${selectedVehicle.code} — ${selectedVehicle.name}` : ''}
        onSaved={onExpenseSaved}
      />

      <div className="fleet-shell-inner fleet-shell-inner--wide">
        <header className="fleet-page-head">
          <div>
            <h1 className="fleet-page-title">
              Vehículos<span className="fleet-page-title-dot">.</span>
            </h1>
          </div>
          <div className="fleet-head-actions">
            <button type="button" className="fleet-btn-refresh" onClick={load} disabled={loading}>
              {loading ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>
        </header>

        {error ? <div className="fleet-banner-error">{error}</div> : null}
        {savedHint ? (
          <div className="fleet-banner-success" role="status">
            {savedHint}
          </div>
        ) : null}

        {loading ? (
          <FleetLoadingStats />
        ) : data ? (
          <div className="fleet-kpi-row" aria-label="Resumen">
            <span className="fleet-kpi-chip">
              <strong>{data.totalVehicles}</strong>
              unidades
            </span>
            <span className="fleet-kpi-chip">
              <strong>{data.outOfService}</strong>
              fuera de servicio
            </span>
            <span className="fleet-kpi-chip">
              <strong>${formatMoney(data.totals?.overall ?? 0)}</strong>
              gasto total
            </span>
          </div>
        ) : null}
      </div>

      <div className="fleet-carousel-rail">
        <section aria-label="Motocarruchas registradas">
          {loading ? (
            <FleetVehicleStripSkeleton />
          ) : !hasVehicles ? (
            <div className="fleet-vehicle-strip fleet-vehicle-strip--empty">
              {isAdmin ? (
                <button
                  type="button"
                  className="fleet-vcard fleet-vcard--add"
                  style={{ animationDelay: '0.04s' }}
                  onClick={() => setModalOpen(true)}
                >
                  <span className="fleet-vcard-add-icon" aria-hidden>
                    +
                  </span>
                  <span className="fleet-vcard-add-label">Nueva unidad</span>
                </button>
              ) : null}
              <p className="fleet-empty-inline">
                <strong>No hay motocarruchas todavía.</strong>{' '}
                {isAdmin ? 'Pulsa «+» para crear la primera.' : 'Contacte a un administrador.'}
              </p>
            </div>
          ) : !hasStripVehicles ? (
            <p className="fleet-page-sub fleet-carousel-rail__hint">
              No se encontró la unidad de su turno en el listado. Actualice o contacte a un administrador.
            </p>
          ) : (
            <div className="fleet-vehicle-strip">
              {stripVehicles.map((v, i) => (
                <button
                  key={v.id}
                  type="button"
                  className={`fleet-vcard fleet-vcard--btn fleet-vcard--${i % 4} ${
                    selectedVehicleId === v.id ? 'fleet-vcard--selected' : ''
                  }`}
                  style={{ animationDelay: `${0.04 + i * 0.06}s` }}
                  onClick={() => setSelectedVehicleId(v.id)}
                >
                  <span className={cardPillClass(v.operationalStatus)}>{statusLabel(v.operationalStatus)}</span>
                  <div className="fleet-vcard-image">
                    <img
                      src={resolveSafeImageUrl(v.imageUrl, PLACEHOLDER_IMG)}
                      alt=""
                      loading="lazy"
                      onError={(e) => {
                        if (e.currentTarget.dataset.fallbackApplied === '1') return
                        e.currentTarget.dataset.fallbackApplied = '1'
                        e.currentTarget.src = PLACEHOLDER_IMG
                      }}
                    />
                  </div>
                  <div className="fleet-vcard-body">
                    <p className="fleet-vcard-code">{v.code}</p>
                    <p className="fleet-vcard-name">{v.name}</p>
                  </div>
                </button>
              ))}
              {isAdmin ? (
                <button
                  type="button"
                  className="fleet-vcard fleet-vcard--add"
                  style={{ animationDelay: `${0.04 + stripVehicles.length * 0.06}s` }}
                  onClick={() => setModalOpen(true)}
                >
                  <span className="fleet-vcard-add-icon" aria-hidden>
                    +
                  </span>
                  <span className="fleet-vcard-add-label">Nueva unidad</span>
                </button>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <div className="fleet-shell-inner fleet-shell-inner--wide">
        {loading ? (
          <FleetLoadingPanels />
        ) : (
          <>
        {hasStripVehicles && selectedVehicleId == null ? (
          <p className="fleet-page-sub fleet-panel-select-hint">
            Seleccione una unidad en el carrusel para ver el historial de gastos, el histograma de pedidos y las facturas.
          </p>
        ) : null}

        {hasStripVehicles && selectedVehicleId != null ? (
          <section aria-label="Panel de la unidad seleccionada" aria-busy={panelLoading}>
            {panelError ? <div className="fleet-banner-error fleet-panel-banner">{panelError}</div> : null}
            <div className="fleet-panel-grid">
            <div className="fleet-panel-grid__col fleet-panel-grid__col--left">
              <div className="fleet-glass-panel fleet-panel-card fleet-panel-card--expenses">
                <div className="fleet-exp-card-head">
                  <h2 className="fleet-section-title fleet-exp-card-head__title">Historial de gastos</h2>
                  <button
                    type="button"
                    className="fleet-btn-register-expense"
                    onClick={() => setExpenseModalOpen(true)}
                  >
                    Registrar gasto
                  </button>
                </div>
                {selectedVehicle ? (
                  <div className="fleet-exp-vehicle-summary">
                    <div className="fleet-exp-vehicle-summary__head">
                      <span className="fleet-exp-vehicle-summary__code">{selectedVehicle.code}</span>
                      <span className="fleet-exp-vehicle-summary__name">{selectedVehicle.name}</span>
                      <span className={tableStatusClass(selectedVehicle.operationalStatus)}>
                        {statusLabel(selectedVehicle.operationalStatus)}
                      </span>
                    </div>
                    {canEditVehicleStatus ? (
                      <div className="fleet-status-actions" role="group" aria-label="Cambiar estado operativo">
                        <button
                          type="button"
                          className="fleet-status-actions__btn"
                          disabled={statusSaving || selectedVehicle.operationalStatus === 'active'}
                          onClick={() => patchVehicleStatus('active')}
                        >
                          Marcar activa
                        </button>
                        <button
                          type="button"
                          className="fleet-status-actions__btn fleet-status-actions__btn--off"
                          disabled={statusSaving || selectedVehicle.operationalStatus === 'out_of_service'}
                          onClick={() => patchVehicleStatus('out_of_service')}
                        >
                          Fuera de servicio
                        </button>
                      </div>
                    ) : null}
                    <dl className="fleet-exp-vehicle-summary__stats">
                      <div>
                        <dt>Odómetro</dt>
                        <dd>{formatKm(selectedVehicle.odometerKm)}</dd>
                      </div>
                      <div>
                        <dt>Gasolina</dt>
                        <dd>${formatMoney(selectedVehicle.expenses?.fuel)}</dd>
                      </div>
                      <div>
                        <dt>Piezas</dt>
                        <dd>${formatMoney(selectedVehicle.expenses?.parts)}</dd>
                      </div>
                      <div>
                        <dt>Averías</dt>
                        <dd>${formatMoney(selectedVehicle.expenses?.breakdown)}</dd>
                      </div>
                      <div className="fleet-exp-vehicle-summary__total">
                        <dt>Total acum.</dt>
                        <dd>${formatMoney(selectedVehicle.expenses?.overall)}</dd>
                      </div>
                    </dl>
                  </div>
                ) : null}
                <p className="fleet-form-card-desc">Todos los registros de gasto de esta unidad (más recientes primero).</p>
                <div className="fleet-exp-table-scroll">
                  {panelLoading ? (
                    <FleetExpensesTableSkeleton rows={6} />
                  ) : expenseRows.length === 0 ? (
                    <p className="fleet-page-sub">Sin movimientos de gasto para esta unidad.</p>
                  ) : (
                    <table className="fleet-exp-table">
                      <thead>
                        <tr>
                          <th>Fecha</th>
                          <th>Tipo</th>
                          <th className="fleet-exp-table__num">Monto</th>
                          <th className="fleet-exp-table__num">Viajes</th>
                          <th>Notas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expenseRows.map((ex) => (
                          <tr key={ex.id}>
                            <td>{formatShortDate(ex.expenseDate)}</td>
                            <td>{expenseTypeLabel(ex.expenseType)}</td>
                            <td className="fleet-exp-table__num">${formatMoney(ex.amount)}</td>
                            <td className="fleet-exp-table__num">
                              {ex.expenseType === 'gasolina' && ex.tripCount != null ? ex.tripCount : '—'}
                            </td>
                            <td className="fleet-exp-table__notes">{ex.notes?.trim() ? ex.notes : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              <div className="fleet-glass-panel fleet-panel-card">
                <h2 className="fleet-section-title">Uso de tarjeta (pedidos)</h2>
                <p className="fleet-form-card-desc">Cantidad de facturas por mes (sincronizadas desde corporativo).</p>
                <div className="fleet-histogram">
                  {panelLoading ? (
                    <FleetHistogramSkeleton />
                  ) : !hist.length ? (
                    <p className="fleet-page-sub">Sin pedidos asociados a esta unidad.</p>
                  ) : (
                    <div className="fleet-histogram-bars" role="img" aria-label="Histograma de pedidos por mes">
                      {hist.map((h) => (
                        <div key={h.monthKey} className="fleet-hist-col">
                          <div className="fleet-hist-bar-wrap">
                            <div
                              className="fleet-hist-bar"
                              style={{ height: `${(h.count / histMax) * 100}%` }}
                              title={`${h.count} pedidos`}
                            />
                          </div>
                          <span className="fleet-hist-count">{h.count}</span>
                          <span className="fleet-hist-label">{capitalizeEs(h.monthLabel)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="fleet-panel-grid__col fleet-panel-grid__col--right">
              <div className="fleet-glass-panel fleet-panel-card fleet-panel-card--orders">
                <h2 className="fleet-section-title">Pedidos / facturas</h2>
                <p className="fleet-form-card-desc">Datos sincronizados (SAFACT / SAITEMFAC). Pulse una fila para ver ítems.</p>
                <div className="fleet-panel-scroll fleet-panel-scroll--orders">
                  {panelLoading ? (
                    <FleetOrdersListSkeleton count={3} />
                  ) : !panel?.orders?.length ? (
                    <p className="fleet-page-sub">Sin pedidos para esta unidad (comprueba que el código de vendedor coincida con el código de la unidad).</p>
                  ) : (
                    <div className="fleet-order-list fleet-order-list--wide-cards">
                      {panel.orders.map((o) => {
                        const st = Number(o.status)
                        const vid = o.vehicleId != null ? Number(o.vehicleId) : null
                        const showTake =
                          isDriver &&
                          shiftVehicleId != null &&
                          st === 0 &&
                          vid == null &&
                          !driverHasTripInProgressOnPanel
                        const showComplete =
                          st === 1 &&
                          (isAdmin || (isDriver && shiftVehicleId != null && vid === shiftVehicleId))
                        const busy = orderActionDoc === o.numeroDocumento ? orderAction : null
                        return (
                          <OrderWideCard
                            key={o.id}
                            order={o}
                            contextVehicle={panel.vehicle}
                            expanded={expandedOrderId === o.id}
                            onExpandedChange={(open) => setExpandedOrderId(open ? o.id : null)}
                            showTakeOrder={showTake}
                            showCompleteOrder={showComplete}
                            onTakeOrder={() => handleTakeOrder(o)}
                            onCompleteOrder={() => handleCompleteOrder(o)}
                            actionBusy={busy}
                            canAssignTransportReaction={assignTransportReaction}
                            canOpenObservationsModal={canOpenObservationsModal}
                            onTransportReactionSaved={applyTransportReactionToPanelOrder}
                            onOrderRefresh={() => {
                              if (selectedVehicleId != null) void loadPanel(selectedVehicleId)
                            }}
                            onOpenLiveMap={() =>
                              navigate(`/pedidos/${encodeURIComponent(String(o.numeroDocumento ?? ''))}/mapa`)
                            }
                          />
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
            </div>
          </section>
        ) : null}
          </>
        )}
      </div>
    </div>
  )
}
