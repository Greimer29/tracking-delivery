import { useEffect, useId, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'

export default function FleetExpenseModal({ open, onClose, vehicleId, vehicleLabel, onSaved }) {
  const titleId = useId()
  const closeRef = useRef(null)
  const [expenseType, setExpenseType] = useState('gasolina')
  const [amount, setAmount] = useState('')
  const [notes, setNotes] = useState('')
  const [tripCount, setTripCount] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setExpenseType('gasolina')
    setAmount('')
    setNotes('')
    setTripCount('')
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

  async function handleSubmit(e) {
    e.preventDefault()
    if (vehicleId == null) return
    setError('')
    setSaving(true)
    try {
      await apiFetch('/api/v1/fleet/expenses', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId,
          expenseType,
          amount: Number(amount),
          notes: notes.trim() || undefined,
          tripCount: tripCount ? Number(tripCount) : undefined,
        }),
      })
      await onSaved?.()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el gasto')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div className="fleet-modal-root" role="presentation">
      <button type="button" className="fleet-modal-backdrop" aria-label="Cerrar" onClick={onClose} />
      <div className="fleet-modal-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="fleet-modal-header">
          <h2 id={titleId} className="fleet-modal-title">
            Registrar gasto<span className="fleet-modal-title-dot">.</span>
          </h2>
          <button ref={closeRef} type="button" className="fleet-modal-close" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>
        <p className="fleet-modal-sub">
          {vehicleLabel ? (
            <>
              Unidad: <strong>{vehicleLabel}</strong>
            </>
          ) : (
            'Asocia un gasto a la unidad seleccionada.'
          )}
        </p>

        <form className="fleet-modal-form" onSubmit={handleSubmit}>
          <label className="fleet-modal-field">
            <span>Tipo de gasto</span>
            <select value={expenseType} onChange={(e) => setExpenseType(e.target.value)}>
              <option value="gasolina">Gasolina</option>
              <option value="pieza">Pieza</option>
              <option value="averia">Avería</option>
            </select>
          </label>
          <label className="fleet-modal-field">
            <span>Monto</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
          <label className="fleet-modal-field">
            <span>Viajes (solo gasolina)</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="Opcional"
              value={tripCount}
              onChange={(e) => setTripCount(e.target.value)}
              disabled={expenseType !== 'gasolina'}
            />
          </label>
          <label className="fleet-modal-field">
            <span>Notas</span>
            <input
              type="text"
              placeholder="Referencia, taller, factura…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
            />
          </label>

          {error ? (
            <p className="fleet-modal-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="fleet-modal-actions">
            <button type="button" className="fleet-modal-btn fleet-modal-btn--ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="fleet-modal-btn fleet-modal-btn--primary" disabled={saving || vehicleId == null}>
              {saving ? 'Guardando…' : 'Guardar gasto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
