import { useEffect, useId, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'

const INITIAL_FORM = {
  fullName: '',
  email: '',
  password: '',
  passwordConfirmation: '',
  role: 'driver',
}

export default function UserCreateModal({ open, onClose, onCreated }) {
  const titleId = useId()
  const closeRef = useRef(null)
  const [form, setForm] = useState(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setForm(INITIAL_FORM)
    setSaving(false)
    setError('')
    const t = window.setTimeout(() => closeRef.current?.focus(), 50)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await apiFetch('/api/v1/admin/users', {
        method: 'POST',
        body: JSON.stringify(form),
      })
      await onCreated?.()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear usuario')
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
            Crear usuario<span className="fleet-modal-title-dot">.</span>
          </h2>
          <button ref={closeRef} type="button" className="fleet-modal-close" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>
        <p className="fleet-modal-sub">Completa los datos de acceso y el rol para registrar la nueva cuenta.</p>

        <form className="fleet-modal-form" onSubmit={handleSubmit}>
          <label className="fleet-modal-field">
            <span>Nombre completo</span>
            <input
              value={form.fullName}
              onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
              autoComplete="name"
            />
          </label>
          <label className="fleet-modal-field">
            <span>Correo</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              required
              autoComplete="email"
            />
          </label>
          <label className="fleet-modal-field">
            <span>Contraseña</span>
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
              required
              autoComplete="new-password"
            />
          </label>
          <label className="fleet-modal-field">
            <span>Confirmar contraseña</span>
            <input
              type="password"
              value={form.passwordConfirmation}
              onChange={(e) => setForm((prev) => ({ ...prev, passwordConfirmation: e.target.value }))}
              required
              autoComplete="new-password"
            />
          </label>
          <label className="fleet-modal-field">
            <span>Rol</span>
            <select
              value={form.role}
              onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value }))}
            >
              <option value="driver">Repartidor</option>
              <option value="supervisor">Supervisor</option>
              <option value="admin">Administrador</option>
            </select>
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
            <button type="submit" className="fleet-modal-btn fleet-modal-btn--primary" disabled={saving}>
              {saving ? 'Creando…' : 'Crear usuario'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
