import { useCallback, useEffect, useState } from 'react'
import { apiFetch, unwrapSerializedBody } from '../lib/api'
import UserCreateModal from '../components/UserCreateModal.jsx'
import './fleet.css'

/** Lista de usuarios desde distintas formas de respuesta del API. */
function extractUsersRows(usersRes) {
  const body = unwrapSerializedBody(usersRes) ?? usersRes
  if (!body || typeof body !== 'object') return []
  if (Array.isArray(body)) return body
  if (Array.isArray(body.data)) return body.data
  const inner = body.data
  if (inner && typeof inner === 'object' && Array.isArray(inner.data)) return inner.data
  return []
}

function roleLabel(role) {
  if (role === 'admin') return 'Administrador'
  if (role === 'supervisor') return 'Supervisor'
  if (role === 'driver') return 'Repartidor'
  return role ?? '—'
}

function approvalPillClass(status) {
  if (status === 'approved') return 'fleet-status fleet-status--ok'
  if (status === 'rejected') return 'fleet-status fleet-status--off'
  return 'fleet-status fleet-status--trip'
}

function approvalLabel(status) {
  if (status === 'approved') return 'Aprobado'
  if (status === 'rejected') return 'Rechazado'
  if (status === 'pending') return 'Pendiente'
  return status ?? '—'
}

function vehicleStatusLabel(status) {
  if (status === 'active') return 'Activa'
  if (status === 'out_of_service') return 'Fuera de servicio'
  if (status === 'en_viaje') return 'En viaje'
  return status ?? '—'
}

function vehicleStatusPillClass(status) {
  if (status === 'out_of_service') return approvalPillClass('rejected')
  if (status === 'en_viaje') return approvalPillClass('pending')
  return approvalPillClass('approved')
}

export default function AdminUsersPage() {
  const [rows, setRows] = useState([])
  const [activeShifts, setActiveShifts] = useState([])
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [rowBusyId, setRowBusyId] = useState(null)
  const [createModalOpen, setCreateModalOpen] = useState(false)

  const load = useCallback(async () => {
    setError('')
    setLoading(true)
    try {
      const [usersRes, statsRes, activeShiftsRes] = await Promise.all([
        apiFetch('/api/v1/admin/users'),
        apiFetch('/api/v1/admin/stats/users'),
        apiFetch('/api/v1/fleet/shifts/active'),
      ])
      setRows(extractUsersRows(usersRes))
      setStats(unwrapSerializedBody(statsRes) ?? statsRes ?? null)
      setActiveShifts(Array.isArray(activeShiftsRes?.shifts) ? activeShiftsRes.shifts : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar usuarios')
      setActiveShifts([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function approve(id) {
    setRowBusyId(id)
    setError('')
    try {
      await apiFetch(`/api/v1/admin/users/${id}/approve`, { method: 'POST' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo aprobar')
    } finally {
      setRowBusyId(null)
    }
  }

  async function reject(id) {
    setRowBusyId(id)
    setError('')
    try {
      await apiFetch(`/api/v1/admin/users/${id}/reject`, { method: 'POST' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo rechazar')
    } finally {
      setRowBusyId(null)
    }
  }

  const su = stats?.users

  return (
    <div className="fleet-shell fleet-admin-users-page">
      <UserCreateModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreated={load}
      />
      <div className="fleet-shell-inner fleet-shell-inner--wide">
        <header className="fleet-page-head">
          <div>
            <h1 className="fleet-page-title">
              Usuarios<span className="fleet-page-title-dot">.</span>
            </h1>
            <p className="fleet-page-sub">Alta de cuentas, roles y aprobación de acceso a la aplicación.</p>
          </div>
          <div className="fleet-head-actions">
            <button type="button" className="fleet-btn-refresh" onClick={() => void load()} disabled={loading}>
              {loading ? 'Actualizando…' : 'Actualizar'}
            </button>
            <button type="button" className="fleet-btn-new" onClick={() => setCreateModalOpen(true)}>
              Crear usuario
            </button>
          </div>
        </header>

        {error ? <div className="fleet-banner-error">{error}</div> : null}

        {loading ? (
          <p className="fleet-page-sub" style={{ marginBottom: '1.25rem' }}>
            Cargando datos…
          </p>
        ) : (
          <div className="fleet-kpi-row" aria-label="Resumen de usuarios">
            <span className="fleet-kpi-chip">
              <strong>{su?.total ?? 0}</strong>
              total
            </span>
            <span className="fleet-kpi-chip">
              <strong>{su?.pendingApproval ?? 0}</strong>
              en cola de aprobación
            </span>
            <span className="fleet-kpi-chip">
              <strong>{su?.admins ?? 0}</strong>
              administradores
            </span>
            <span className="fleet-kpi-chip">
              <strong>{su?.supervisors ?? 0}</strong>
              supervisores
            </span>
            <span className="fleet-kpi-chip">
              <strong>{su?.drivers ?? 0}</strong>
              repartidores
            </span>
          </div>
        )}
      </div>

      <div className="fleet-shell-inner fleet-shell-inner--wide">
        <section className="fleet-glass-panel fleet-panel-card fleet-admin-users-table-wrap" aria-label="Turnos activos">
          <div className="fleet-table-head">
            <h2 className="fleet-section-title">Repartidores en turno activo</h2>
            <p className="muted">Visibilidad operativa de conductor, unidad y estado de la motocarrucha.</p>
          </div>
          <div className="fleet-table-wrap fleet-admin-users-scroll">
            <table className="fleet-data-table fleet-admin-users-table">
              <thead>
                <tr>
                  <th>Repartidor</th>
                  <th>Correo</th>
                  <th>Unidad</th>
                  <th>Estado unidad</th>
                  <th>Inicio de turno</th>
                </tr>
              </thead>
              <tbody>
                {activeShifts.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <p className="fleet-page-sub" style={{ margin: '1rem 0' }}>
                        No hay repartidores con turno abierto en este momento.
                      </p>
                    </td>
                  </tr>
                ) : (
                  activeShifts.map((shift) => (
                    <tr key={shift.id}>
                      <td>
                        {shift?.user?.fullName?.trim()
                          ? shift.user.fullName
                          : `Usuario #${shift?.user?.id ?? '—'}`}
                      </td>
                      <td>{shift?.user?.email ?? '—'}</td>
                      <td>
                        {shift?.vehicle
                          ? `${shift.vehicle.code}${shift.vehicle.name?.trim() ? ` · ${shift.vehicle.name}` : ''}`
                          : 'Sin unidad'}
                      </td>
                      <td>
                        <span className={vehicleStatusPillClass(shift?.vehicle?.operationalStatus)}>
                          {vehicleStatusLabel(shift?.vehicle?.operationalStatus)}
                        </span>
                      </td>
                      <td>{shift?.startedAt ? new Date(shift.startedAt).toLocaleString('es-VE') : '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="fleet-shell-inner fleet-shell-inner--wide">
        <section className="fleet-glass-panel fleet-panel-card fleet-admin-users-table-wrap" aria-label="Listado de usuarios">
          <div className="fleet-table-head">
            <h2 className="fleet-section-title">Cuentas registradas</h2>
            <p className="muted">Aprobación, roles y acciones sobre solicitudes pendientes.</p>
          </div>
          <div className="fleet-table-wrap fleet-admin-users-scroll">
            <table className="fleet-data-table fleet-admin-users-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  <th>Aprobación</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <p className="fleet-page-sub" style={{ margin: '1rem 0' }}>
                        No hay usuarios registrados.
                      </p>
                    </td>
                  </tr>
                ) : (
                  rows.map((u) => {
                    const busy = rowBusyId === u.id
                    const canModerate = u.approvalStatus === 'pending'
                    return (
                      <tr key={u.id}>
                        <td className="fleet-col-num">{u.id}</td>
                        <td>{u.fullName?.trim() ? u.fullName : '—'}</td>
                        <td>{u.email}</td>
                        <td>{roleLabel(u.role)}</td>
                        <td>
                          <span className={approvalPillClass(u.approvalStatus)}>{approvalLabel(u.approvalStatus)}</span>
                        </td>
                        <td>
                          <div className="fleet-admin-user-actions">
                            <button
                              type="button"
                              className="fleet-admin-user-btn fleet-admin-user-btn--approve"
                              disabled={!canModerate || busy}
                              onClick={() => void approve(u.id)}
                            >
                              {busy ? '…' : 'Aprobar'}
                            </button>
                            <button
                              type="button"
                              className="fleet-admin-user-btn fleet-admin-user-btn--reject"
                              disabled={!canModerate || busy}
                              onClick={() => void reject(u.id)}
                            >
                              {busy ? '…' : 'Rechazar'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
