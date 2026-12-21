import { useEffect, useMemo, useState } from 'react'
import { getSyncedNowMs } from '../lib/serverTime.js'
import { resolveSafeImageUrl } from '../lib/imageUrl.js'
import OrderReactionBar from './OrderReactionBar.jsx'
import TransportObservationsModal from './TransportObservationsModal.jsx'
import './order-wide-card.css'

const PLACEHOLDER_IMG = '/vehicle-placeholder.svg'

function formatMoney(value) {
  if (value == null) return '—'
  const n = Number(value)
  return Number.isFinite(n)
    ? n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : String(value)
}

function formatQty(value) {
  if (value == null) return '—'
  const n = Number(value)
  return Number.isFinite(n) ? n.toLocaleString('es-ES', { maximumFractionDigits: 4 }) : String(value)
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

/** HH:MM:SS (accesibilidad, tooltips). */
function formatElapsed(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '00:00:00'
  const totalSeconds = Math.floor(ms / 1000)
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`
}

const MS_TIMER_WARN = 25 * 60 * 1000
const MS_TIMER_DANGER = 60 * 60 * 1000

/**
 * Solo muestra unidades que ya “existen”: segundos → luego m:ss → luego h:mm:ss.
 */
function formatElapsedProgressive(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '0s'
  const totalSeconds = Math.floor(ms / 1000)
  if (totalSeconds < 60) {
    return `${totalSeconds}s`
  }
  if (totalSeconds < 3600) {
    const m = Math.floor(totalSeconds / 60)
    const s = totalSeconds % 60
    return `${m}:${pad2(s)}`
  }
  const h = Math.floor(totalSeconds / 3600)
  const rem = totalSeconds % 3600
  const m = Math.floor(rem / 60)
  const s = rem % 60
  return `${h}:${pad2(m)}:${pad2(s)}`
}

function elapsedToneClass(ms) {
  if (!Number.isFinite(ms) || ms < 0) return ''
  if (ms >= MS_TIMER_DANGER) return 'owc__timer-digit--danger'
  if (ms >= MS_TIMER_WARN) return 'owc__timer-digit--warn'
  return ''
}

function maxTimerToneModifier(...mss) {
  let max = 0
  for (const ms of mss) {
    if (Number.isFinite(ms) && ms > max) max = ms
  }
  if (max >= MS_TIMER_DANGER) return 'owc__timer--tone-danger'
  if (max >= MS_TIMER_WARN) return 'owc__timer--tone-warn'
  return ''
}

function computeTimer(order, nowMs) {
  const status = Number(order.status)
  const syncedAt = order.syncedAt ? new Date(order.syncedAt).getTime() : null
  const transportAt = order.transportStartedAt ? new Date(order.transportStartedAt).getTime() : null
  const updatedAt = order.updatedAt ? new Date(order.updatedAt).getTime() : null

  if (status === 0) {
    if (syncedAt == null) {
      return { label: 'Sincronización', sub: 'sin marca de tiempo', main: '—', mainMs: null }
    }
    const ms = nowMs - syncedAt
    return {
      label: 'En cola',
      sub: 'desde última sinc.',
      main: formatElapsedProgressive(ms),
      mainMs: ms,
    }
  }
  if (status === 1) {
    const start = transportAt ?? syncedAt ?? nowMs
    const ms = nowMs - start
    return {
      label: 'Traslado',
      sub: transportAt ? 'en ruta' : 'referencia sinc.',
      main: formatElapsedProgressive(ms),
      mainMs: ms,
    }
  }
  if (status === 2) {
    if (transportAt != null && updatedAt != null) {
      const ms = updatedAt - transportAt
      return {
        label: 'Traslado',
        sub: 'duración registrada',
        main: formatElapsedProgressive(ms),
        mainMs: ms,
      }
    }
    if (syncedAt != null) {
      const end = updatedAt ?? nowMs
      const ms = end - syncedAt
      return {
        label: 'Ciclo',
        sub: 'sinc. → cierre',
        main: formatElapsedProgressive(ms),
        mainMs: ms,
      }
    }
    return { label: 'Completado', sub: '', main: '—', mainMs: null }
  }
  return { label: '—', sub: '', main: '—', mainMs: null }
}

/**
 * Pedido completado: ms en pendiente (sinc. → inicio traslado), en proceso (inicio traslado → cierre)
 * y total (sinc. → cierre / entrega).
 */
function computeCompletedStageMs(order) {
  const status = Number(order.status)
  if (status !== 2) return null

  const syncedAt = order.syncedAt ? new Date(order.syncedAt).getTime() : null
  const transportAt = order.transportStartedAt ? new Date(order.transportStartedAt).getTime() : null
  const updatedAt = order.updatedAt ? new Date(order.updatedAt).getTime() : null

  if (syncedAt == null || updatedAt == null || Number.isNaN(syncedAt) || Number.isNaN(updatedAt)) {
    return null
  }

  if (transportAt != null && !Number.isNaN(transportAt)) {
    const pendingMs = Math.max(0, transportAt - syncedAt)
    const processMs = Math.max(0, updatedAt - transportAt)
    return { pendingMs, processMs, totalMs: pendingMs + processMs }
  }

  const pendingMs = Math.max(0, updatedAt - syncedAt)
  return { pendingMs, processMs: 0, totalMs: pendingMs }
}

function resolveAssignee(order, contextVehicle) {
  if (order.vehicle) return order.vehicle
  if (contextVehicle && order.codigoVendedor) {
    const a = String(order.codigoVendedor).trim()
    const b = String(contextVehicle.code).trim()
    if (a && a === b) return contextVehicle
  }
  return null
}

function orderStatusLabel(status) {
  const n = Number(status)
  if (n === 2) return 'Completado'
  if (n === 1) return 'En proceso'
  if (n === 0) return 'Pendiente'
  return `Estado ${status}`
}

/**
 * Tarjeta ancha de pedido (repartidor | descripción+documento | monto | cronómetro; ítems desplegables).
 *
 * @param {object} props
 * @param {object} props.order
 * @param {{ id: number, code: string, name: string, imageUrl?: string|null } | null} [props.contextVehicle]
 * @param {boolean} [props.expanded]
 * @param {(open: boolean) => void} [props.onExpandedChange]
 * @param {boolean} [props.showTakeOrder]
 * @param {boolean} [props.showCompleteOrder]
 * @param {() => void} [props.onTakeOrder]
 * @param {() => void} [props.onCompleteOrder]
 * @param {'take'|'complete'|null} [props.actionBusy]
 * @param {boolean} [props.canAssignTransportReaction] — solo admin: cambiar reacción.
 * @param {boolean} [props.canOpenObservationsModal] — admin/supervisor: botón + modal observaciones.
 * @param {(patch: { numeroDocumento: string, adminReaction: string|null, adminFeedbackAt: string|null }) => void} [props.onTransportReactionSaved] — actualizar solo este pedido (reacción).
 * @param {() => void} [props.onOrderRefresh] — tras cambios en observaciones (p. ej. recargar listado).
 * @param {() => void} [props.onOpenLiveMap] — abrir panel de ubicación en tiempo real.
 * @param {() => void} [props.onEditDestination] — admin: definir destino de entrega.
 * @param {boolean} [props.hasDestination] — indica si el pedido ya tiene destino registrado.
 */
export default function OrderWideCard({
  order,
  contextVehicle = null,
  expanded: expandedProp,
  onExpandedChange,
  showTakeOrder = false,
  showCompleteOrder = false,
  onTakeOrder,
  onCompleteOrder,
  actionBusy = null,
  canAssignTransportReaction = false,
  canOpenObservationsModal = false,
  onTransportReactionSaved,
  onOrderRefresh,
  onOpenLiveMap,
  onEditDestination,
  hasDestination = false,
}) {
  const [internalExpanded, setInternalExpanded] = useState(false)
  const [obsModalOpen, setObsModalOpen] = useState(false)
  const controlled = typeof expandedProp === 'boolean' && typeof onExpandedChange === 'function'
  const expanded = controlled ? expandedProp : internalExpanded

  function setExpanded(next) {
    if (controlled) onExpandedChange(next)
    else setInternalExpanded(next)
  }

  const [nowMs, setNowMs] = useState(() => getSyncedNowMs())
  const statusN = Number(order.status)
  useEffect(() => {
    if (statusN === 2) return undefined
    const id = setInterval(() => setNowMs(getSyncedNowMs()), 1000)
    return () => clearInterval(id)
  }, [statusN])

  const assignee = useMemo(() => resolveAssignee(order, contextVehicle), [order, contextVehicle])
  const encargadoDisplay = useMemo(() => {
    const cb = order.claimedBy
    if (cb) {
      if (cb.fullName?.trim()) return cb.fullName.trim()
      if (cb.email) return String(cb.email)
      if (cb.id != null) return `Usuario #${cb.id}`
    }
    return 'Sin registro'
  }, [order.claimedBy])
  const showEncargado = statusN >= 1
  const timer = useMemo(() => computeTimer(order, nowMs), [order, nowMs])
  const completedStages = useMemo(() => computeCompletedStageMs(order), [order])

  const timerToneModifier = useMemo(() => {
    if (completedStages) {
      return maxTimerToneModifier(
        completedStages.pendingMs,
        completedStages.processMs,
        completedStages.totalMs,
      )
    }
    if (timer.mainMs != null) return maxTimerToneModifier(timer.mainMs)
    return ''
  }, [completedStages, timer.mainMs])

  const items = order.items ?? []
  const desc = order.descripcionPedido?.trim() ? order.descripcionPedido : '—'
  const transportObsCount = Number(order.transportObservationsCount ?? 0)
  const hasTransportObservations = Number.isFinite(transportObsCount) && transportObsCount > 0

  const canOpenLiveMap = typeof onOpenLiveMap === 'function' && statusN === 1
  const canEditDestination = typeof onEditDestination === 'function'
  const hasHeaderActions = showTakeOrder || showCompleteOrder || canOpenLiveMap || canEditDestination
  const showActionRow = showEncargado || hasHeaderActions

  return (
    <article className={`owc ${assignee ? 'owc--has-assignee' : ''} ${expanded ? 'owc--expanded' : ''}`}>
      <div className="owc__header-row">
        <button
          type="button"
          className="owc__header"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Contraer' : 'Expandir'} líneas del pedido ${order.numeroDocumento}`}
        >
          <div className="owc__header-top">
            {assignee ? (
              <div className="owc__assignee owc__assignee--enter" key={assignee.id ?? assignee.code} aria-hidden>
                <div className="owc__assignee-ring">
                  <img
                    className="owc__assignee-img"
                    src={resolveSafeImageUrl(assignee.imageUrl, PLACEHOLDER_IMG)}
                    alt=""
                    loading="lazy"
                  />
                </div>
                <span
                  className="owc__assignee-code"
                  title={assignee.name?.trim() ? assignee.name : undefined}
                >
                  {assignee.code}
                </span>
              </div>
            ) : null}

            <div className="owc__center">
              <div className="owc__desc" title={desc}>
                {desc}
              </div>
              <div className="owc__center-foot">
                <span className="owc__doc" aria-label={`Documento ${order.numeroDocumento}`}>
                  <span className="owc__doc-v">{order.numeroDocumento}</span>
                </span>
                <span className="owc__amount" aria-label={`Monto ${formatMoney(order.montoTotal)}`}>
                  <span className="owc__amount-v">${formatMoney(order.montoTotal)}</span>
                </span>
              </div>
              <div className="owc__badges">
                <span className="owc__pill owc__pill--status">{orderStatusLabel(order.status)}</span>
                {order.isSync ? (
                  <span className="owc__pill owc__pill--sync">Sinc.</span>
                ) : (
                  <span className="owc__pill owc__pill--muted">Sin sync</span>
                )}
              </div>
            </div>
          </div>
          {showEncargado ? (
            <div
              className="owc__encargado-line owc__encargado--wide"
              aria-hidden="true"
            >
              <span className="owc__encargado-k">Encargado:</span>
              <span className="owc__encargado-n">{encargadoDisplay}</span>
            </div>
          ) : null}
        </button>

        <div className="owc__header-end">
          {showActionRow ? (
            <div
              className={[
                'owc__actions',
                'owc__actions--corner',
                hasHeaderActions && showEncargado ? 'owc__actions--enc-between' : '',
                showEncargado && !hasHeaderActions ? 'owc__actions--encargado-solo' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {showEncargado ? (
                <span
                  className="owc__encargado-line owc__encargado--narrow"
                  aria-label={`Encargado: ${encargadoDisplay}`}
                >
                  <span className="owc__encargado-k">Encargado:</span>
                  <span className="owc__encargado-n">{encargadoDisplay}</span>
                </span>
              ) : null}
              {hasHeaderActions ? (
                <div className="owc__action-btns">
                  {showTakeOrder ? (
                    <button
                      type="button"
                      className="owc__btn owc__btn--take owc__btn--corner"
                      title="Tomar pedido para su unidad"
                      disabled={!!actionBusy}
                      onClick={(e) => {
                        e.stopPropagation()
                        onTakeOrder?.()
                      }}
                    >
                      {actionBusy === 'take' ? 'Asign…' : 'Tomar'}
                    </button>
                  ) : null}
                  {showCompleteOrder ? (
                    <button
                      type="button"
                      className="owc__btn owc__btn--done owc__btn--corner"
                      title="Marcar pedido como entregado"
                      disabled={!!actionBusy}
                      onClick={(e) => {
                        e.stopPropagation()
                        onCompleteOrder?.()
                      }}
                    >
                      {actionBusy === 'complete' ? 'Guard…' : 'Entregado'}
                    </button>
                  ) : null}
                  {canOpenLiveMap ? (
                    <button
                      type="button"
                      className="owc__btn owc__btn--map owc__btn--corner"
                      title="Abrir mapa en vivo del pedido"
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpenLiveMap()
                      }}
                    >
                      Mapa
                    </button>
                  ) : null}
                  {canEditDestination ? (
                    <button
                      type="button"
                      className={`owc__btn owc__btn--route owc__btn--corner${hasDestination ? ' owc__btn--route-assigned' : ' owc__btn--route-missing'}`}
                      title={
                        hasDestination
                          ? 'Destino registrado (clic para editar)'
                          : 'Definir destino de entrega'
                      }
                      onClick={(e) => {
                        e.stopPropagation()
                        onEditDestination?.()
                      }}
                    >
                      Destino
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          <button
            type="button"
            className={`owc__timer${completedStages ? ' owc__timer--completed-stages' : ''}${timerToneModifier ? ` ${timerToneModifier}` : ''}`}
            onClick={() => setExpanded(!expanded)}
            aria-label={
              completedStages
                ? `${expanded ? 'Contraer' : 'Expandir'} pedido ${order.numeroDocumento}. Pendiente ${formatElapsed(completedStages.pendingMs)}, en proceso ${formatElapsed(completedStages.processMs)}. Total sincronización a entrega ${formatElapsed(completedStages.totalMs)}`
                : timer.mainMs != null
                  ? `${expanded ? 'Contraer' : 'Expandir'} pedido ${order.numeroDocumento}. Tiempo transcurrido ${formatElapsed(timer.mainMs)}`
                  : `${expanded ? 'Contraer' : 'Expandir'} líneas del pedido ${order.numeroDocumento} (cronómetro)`
            }
          >
            {completedStages ? (
              <>
                <div
                  className="owc__timer-stages"
                  title={`Pendiente: ${formatElapsed(completedStages.pendingMs)} · En proceso: ${formatElapsed(completedStages.processMs)} · Total (sinc. → entrega): ${formatElapsed(completedStages.totalMs)}`}
                >
                  <div className="owc__timer-stage owc__timer-stage--pending">
                    <span className="owc__timer-stage__lbl">En cola</span>
                    <span
                      className={`owc__timer-stage__n${elapsedToneClass(completedStages.pendingMs) ? ` ${elapsedToneClass(completedStages.pendingMs)}` : ''}`}
                    >
                      {formatElapsedProgressive(completedStages.pendingMs)}
                    </span>
                  </div>
                  <span className="owc__timer-sep" aria-hidden />
                  <div className="owc__timer-stage owc__timer-stage--process">
                    <span className="owc__timer-stage__lbl">En ruta</span>
                    <span
                      className={`owc__timer-stage__n${elapsedToneClass(completedStages.processMs) ? ` ${elapsedToneClass(completedStages.processMs)}` : ''}`}
                    >
                      {formatElapsedProgressive(completedStages.processMs)}
                    </span>
                  </div>
                </div>
                <span className="owc__timer-sep" aria-hidden />
                <div
                  className="owc__timer-total"
                  title={`Total (sincronización a entrega): ${formatElapsed(completedStages.totalMs)}`}
                >
                  <span className="owc__timer-total__k">Total</span>
                  <span
                    className={`owc__timer-total__n${elapsedToneClass(completedStages.totalMs) ? ` ${elapsedToneClass(completedStages.totalMs)}` : ''}`}
                  >
                    {formatElapsedProgressive(completedStages.totalMs)}
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="owc__timer-label">{timer.label}</span>
                <span
                  className={`owc__timer-digits${timer.mainMs != null && elapsedToneClass(timer.mainMs) ? ` ${elapsedToneClass(timer.mainMs)}` : ''}`}
                >
                  {timer.main}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="owc__transport">
        <div className="owc__transport-main">
          <OrderReactionBar
            order={order}
            canAssign={canAssignTransportReaction}
            onReactionSaved={onTransportReactionSaved}
          />
        </div>
        {canOpenObservationsModal ? (
          <div className="owc__transport-side">
            <button
              type="button"
              className={`owc__obs-eye-btn${hasTransportObservations ? ' owc__obs-eye-btn--alert' : ''}`}
              title="Observaciones del traslado"
              aria-label="Observaciones del traslado"
              onClick={(e) => {
                e.stopPropagation()
                setObsModalOpen(true)
              }}
            >
              <svg className="owc__obs-eye-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                <path
                  fill="currentColor"
                  d="M12 5c-4.42 0-7.27 2.95-9 6.95 1.73 4 4.58 7.05 9 7.05s7.27-3.05 9-7.05c-1.73-4-4.58-6.95-9-6.95zm0 12.5c-2.76 0-5-2.46-5-5.5S9.24 6.5 12 6.5s5 2.46 5 5.5-2.24 5.5-5 5.5zm0-9a3.5 3.5 0 100 7 3.5 3.5 0 000-7z"
                />
              </svg>
            </button>
          </div>
        ) : null}
      </div>

      <TransportObservationsModal
        open={obsModalOpen}
        onClose={() => setObsModalOpen(false)}
        doc={order.numeroDocumento}
        onChanged={onOrderRefresh}
      />

      <div className="owc__drawer-shell">
        <div className="owc__drawer">
          {items.length === 0 ? (
            <p className="owc__empty">No hay líneas de factura para este documento.</p>
          ) : (
            <div className="owc__items-head" aria-hidden>
              <span>Descripción</span>
              <span>Código</span>
              <span>Cant.</span>
              <span>Unidad</span>
              <span>Precio</span>
              <span>Total</span>
            </div>
          )}
          <ul className="owc__items">
            {items.map((it) => {
              const qty = Number(it.cantidad ?? 0)
              const price = Number(it.precio ?? 0)
              const lineTotal = qty * price
              const unit = it.codigoUnidadVenta?.trim() ? it.codigoUnidadVenta : '—'
              return (
                <li key={it.id ?? `${it.lineIndex}-${it.codigoItem}`} className="owc__item-row">
                  <span className="owc__cell owc__cell--desc" title={it.descripcionItem ?? ''}>
                    {it.descripcionItem?.trim() ? it.descripcionItem : '—'}
                  </span>
                  <span className="owc__cell owc__cell--code">{it.codigoItem ?? '—'}</span>
                  <div
                    className="owc__item-metrics"
                    aria-label={`${formatQty(it.cantidad)} ${unit}, precio ${formatMoney(it.precio)}, total ${formatMoney(lineTotal)}`}
                  >
                    <span className="owc__cell owc__cell--qty">{formatQty(it.cantidad)}</span>
                    <span className="owc__cell owc__cell--unit">{unit}</span>
                    <span className="owc__item-metrics__x" aria-hidden>
                      x
                    </span>
                    <span className="owc__cell owc__cell--price">${formatMoney(it.precio)}</span>
                    <span className="owc__item-metrics__pipe" aria-hidden>
                      |
                    </span>
                    <span className="owc__cell owc__cell--total">${formatMoney(lineTotal)}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </article>
  )
}
