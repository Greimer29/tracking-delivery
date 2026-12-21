import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiFetch } from '../lib/api'
import './transport-observations-modal.css'

function formatWhen(iso) {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return iso
  }
}

/**
 * Modal CRUD de observaciones de traslado (admin / supervisor).
 * @param {{ open: boolean, onClose: () => void, doc: string, onChanged?: () => void }} props
 */
export default function TransportObservationsModal({ open, onClose, doc, onChanged }) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [items, setItems] = useState([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const d = String(doc ?? '').trim()
    if (!d) return
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch(
        `/api/v1/tracking/pedidos/${encodeURIComponent(d)}/transport-observations`
      )
      setItems(Array.isArray(res?.observations) ? res.observations : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las observaciones')
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [doc])

  useEffect(() => {
    if (!open) return
    setDraft('')
    void load()
  }, [open, load])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  const add = useCallback(async () => {
    const d = String(doc ?? '').trim()
    const body = draft.trim()
    if (!d || !body) return
    setSaving(true)
    setError('')
    try {
      await apiFetch(`/api/v1/tracking/pedidos/${encodeURIComponent(d)}/transport-observations`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      })
      setDraft('')
      await load()
      onChanged?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }, [doc, draft, load, onChanged])

  const remove = useCallback(
    async (id) => {
      setSaving(true)
      setError('')
      try {
        await apiFetch(`/api/v1/tracking/pedidos/transport-observations/${id}`, {
          method: 'DELETE',
        })
        await load()
        onChanged?.()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo eliminar')
      } finally {
        setSaving(false)
      }
    },
    [load, onChanged]
  )

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="tom-backdrop" role="presentation" onClick={onClose}>
      <div
        className="tom-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tom-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="tom-head">
          <div>
            <h2 id="tom-title" className="tom-title">
              Observaciones del traslado
            </h2>
            <p className="tom-sub">Documento {doc}</p>
          </div>
          <button type="button" className="tom-close" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </header>

        {error ? <p className="tom-error">{error}</p> : null}

        <div className="tom-list-wrap">
          {loading ? (
            <p className="tom-muted">Cargando…</p>
          ) : items.length === 0 ? (
            <p className="tom-muted">Aún no hay observaciones para este pedido.</p>
          ) : (
            <ul className="tom-list">
              {items.map((row, index) => (
                <li
                  key={row.id}
                  className="tom-item"
                  style={{ animationDelay: `${Math.min(index * 40, 320)}ms` }}
                >
                  <div className="tom-item-main">
                    <p className="tom-item-body">{row.body}</p>
                    <p className="tom-item-meta">
                      {row.author?.fullName?.trim() || row.author?.email || 'Usuario'}{' '}
                      <span className="tom-item-when">· {formatWhen(row.createdAt)}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    className="tom-del"
                    disabled={saving}
                    onClick={() => void remove(row.id)}
                    aria-label="Eliminar observación"
                  >
                    Eliminar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="tom-foot">
          <label className="tom-label" htmlFor="tom-draft">
            Nueva observación
          </label>
          <textarea
            id="tom-draft"
            className="tom-textarea"
            rows={3}
            maxLength={2000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Retrasos, incidencias, ayuda de otra unidad…"
          />
          <div className="tom-actions">
            <button type="button" className="tom-btn tom-btn--ghost" onClick={onClose}>
              Cerrar
            </button>
            <button
              type="button"
              className="tom-btn tom-btn--primary"
              disabled={saving || !draft.trim()}
              onClick={() => void add()}
            >
              {saving ? 'Guardando…' : 'Añadir'}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  )
}
