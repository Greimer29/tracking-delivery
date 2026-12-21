import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiFetch } from '../lib/api'
import { broadcastTransportReaction } from '../lib/ordersLiveSync.js'
import {
  NEUTRAL_REACTION_FACE,
  REACTION_DISPLAY_EMOJI,
  REACTION_PICKER_IDS,
  normalizeReactionId,
  reactionEmoji,
} from '../lib/transportFeedback.js'
import './order-reaction-bar.css'

/**
 * Reacción al traslado: una cara (neutra o la activa); al tocar la neutra se abre badge con 5 emojis (solo admin).
 * @param {{ order: object, canAssign: boolean, onReactionSaved?: (patch: { numeroDocumento: string, adminReaction: string|null, adminFeedbackAt: string|null }) => void }} props
 */
export default function OrderReactionBar({ order, canAssign = false, onReactionSaved }) {
  const doc = order?.numeroDocumento ?? ''
  const current = normalizeReactionId(order?.adminReaction)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 })
  const triggerRef = useRef(null)
  const popoverRef = useRef(null)

  const patch = useCallback(
    async (reaction) => {
      if (!doc || !canAssign) return
      setSaving(true)
      setError('')
      try {
        const data = await apiFetch('/api/v1/tracking/pedidos/transport-reaction', {
          method: 'PATCH',
          body: JSON.stringify({ numeroDocumento: doc, reaction }),
        })
        setPopoverOpen(false)
        const patch = {
          numeroDocumento: data?.numeroDocumento ?? doc,
          adminReaction: data?.adminReaction ?? null,
          adminFeedbackAt: data?.adminFeedbackAt ?? null,
        }
        onReactionSaved?.(patch)
        broadcastTransportReaction(patch)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo guardar la reacción')
      } finally {
        setSaving(false)
      }
    },
    [canAssign, doc, onReactionSaved]
  )

  const updatePopoverPosition = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPopoverPos({ top: r.bottom + 8, left: r.left + r.width / 2 })
  }, [])

  useLayoutEffect(() => {
    if (!popoverOpen) return
    updatePopoverPosition()
  }, [popoverOpen, current, updatePopoverPosition])

  useEffect(() => {
    if (!popoverOpen) return
    const onScrollResize = () => {
      setPopoverOpen(false)
    }
    window.addEventListener('scroll', onScrollResize, true)
    window.addEventListener('resize', onScrollResize)
    return () => {
      window.removeEventListener('scroll', onScrollResize, true)
      window.removeEventListener('resize', onScrollResize)
    }
  }, [popoverOpen])

  useEffect(() => {
    if (!popoverOpen) return
    const onDoc = (e) => {
      const t = e.target
      if (triggerRef.current?.contains(t)) return
      if (popoverRef.current?.contains(t)) return
      setPopoverOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [popoverOpen])

  const onTriggerClick = useCallback(() => {
    if (!canAssign || saving) return
    if (current) {
      void patch(null)
      return
    }
    setPopoverOpen((v) => {
      const next = !v
      if (next) queueMicrotask(() => updatePopoverPosition())
      return next
    })
  }, [canAssign, current, patch, saving, updatePopoverPosition])

  const displayFace = current ? reactionEmoji(current) : NEUTRAL_REACTION_FACE

  const popover =
    popoverOpen && canAssign && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            className="orb-popover"
            style={{ top: popoverPos.top, left: popoverPos.left }}
            role="listbox"
            aria-label="Reacciones"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="orb-popover__inner">
              {REACTION_PICKER_IDS.map((rid) => (
                <button
                  key={rid}
                  type="button"
                  className={`orb-popover__pick${current === rid ? ' orb-popover__pick--active' : ''}`}
                  disabled={saving}
                  onClick={() => void patch(rid)}
                >
                  <span className="orb-popover__emoji" aria-hidden>
                    {REACTION_DISPLAY_EMOJI[rid]}
                  </span>
                </button>
              ))}
            </div>
          </div>,
          document.body
        )
      : null

  return (
    <div className="orb" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <div className="orb__row">
        {canAssign ? (
          <button
            ref={triggerRef}
            type="button"
            className={`orb__trigger${saving ? ' orb__trigger--busy' : ''}`}
            disabled={saving}
            onClick={(e) => {
              e.stopPropagation()
              onTriggerClick()
            }}
            aria-label={current ? 'Quitar reacción al traslado' : 'Elegir reacción al traslado'}
          >
            <span className="orb__trigger-face" aria-hidden>
              {displayFace}
            </span>
          </button>
        ) : (
          <span ref={triggerRef} className="orb__trigger orb__trigger--readonly" aria-hidden>
            <span className="orb__trigger-face">{displayFace}</span>
          </span>
        )}
      </div>
      {popover}
      {error ? <p className="orb__error">{error}</p> : null}
    </div>
  )
}
