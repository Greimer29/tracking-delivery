import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { deleteWarehouse, listWarehouses } from '../lib/warehousesApi.js'
import './fleet.css'
import './WarehousesPage.css'

function isAuthError(err) {
  const m = String(err?.message ?? '').toLowerCase()
  return m.includes('401') || m.includes('unauthorized') || m.includes('no autorizado') || m.includes('token')
}

function statusPillClass(active) {
  return active ? 'fleet-status fleet-status--ok' : 'fleet-status fleet-status--off'
}

export default function WarehousesPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const flashSuccess = typeof location.state?.warehouseSuccess === 'string' ? location.state.warehouseSuccess : ''

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    setError('')
    setLoading(true)
    try {
      const list = await listWarehouses()
      setRows(Array.isArray(list) ? list : [])
    } catch (err) {
      if (isAuthError(err)) {
        navigate('/login', { replace: true })
        return
      }
      setError(err instanceof Error ? err.message : 'Error al cargar depósitos')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [navigate])

  useEffect(() => {
    void load()
  }, [load])

  async function onDeactivate(row) {
    const label = row.code ? `depósito ${row.code}` : 'este depósito'
    if (!window.confirm(`¿Desactivar ${label}? Podrás reactivarlo editándolo más adelante.`)) return
    setBusyId(row.id)
    setError('')
    try {
      await deleteWarehouse(row.id)
      await load()
    } catch (err) {
      if (isAuthError(err)) {
        navigate('/login', { replace: true })
        return
      }
      setError(err instanceof Error ? err.message : 'No se pudo desactivar')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="fleet-shell fleet-warehouses-page">
      <div className="fleet-shell-inner fleet-shell-inner--wide">
        <header className="fleet-page-head">
          <div>
            <h1 className="fleet-page-title">
              Depósitos<span className="fleet-page-title-dot">.</span>
            </h1>
            <p className="fleet-page-sub">Origen de pedidos: código corporativo (CodUbic), nombre y coordenadas para el mapa.</p>
          </div>
          <div className="fleet-head-actions">
            <button type="button" className="fleet-btn-refresh" onClick={() => void load()} disabled={loading}>
              {loading ? 'Actualizando…' : 'Actualizar'}
            </button>
            <Link to="/admin/warehouses/new" className="fleet-btn-new fleet-warehouses-new-link">
              + Nuevo depósito
            </Link>
          </div>
        </header>

        {flashSuccess ? (
          <div className="fleet-banner-success" role="status">
            {flashSuccess}
          </div>
        ) : null}
        {error ? <div className="fleet-banner-error">{error}</div> : null}

        {loading ? (
          <p className="fleet-page-sub" style={{ marginBottom: '1.25rem' }}>
            Cargando depósitos…
          </p>
        ) : null}
      </div>

      <div className="fleet-shell-inner fleet-shell-inner--wide">
        <section className="fleet-glass-panel fleet-panel-card fleet-warehouses-table-wrap" aria-label="Listado de depósitos">
          <div className="fleet-table-head">
            <h2 className="fleet-section-title">Depósitos registrados</h2>
            <p className="muted">Códigos alineados al sistema corporativo; borrado lógico al desactivar.</p>
          </div>
          <div className="fleet-table-wrap fleet-admin-users-scroll">
            <table className="fleet-data-table fleet-admin-users-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Nombre</th>
                  <th>Dirección</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {!loading && rows.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <p className="fleet-page-sub" style={{ margin: '1rem 0' }}>
                        No hay depósitos.{' '}
                        <Link to="/admin/warehouses/new" className="fleet-warehouses-inline-link">
                          Crear el primero
                        </Link>
                        .
                      </p>
                    </td>
                  </tr>
                ) : null}
                {rows.map((w) => {
                  const busy = busyId === w.id
                  return (
                    <tr key={w.id}>
                      <td>
                        <strong>{w.code ?? '—'}</strong>
                      </td>
                      <td>{w.name?.trim() ? w.name : '—'}</td>
                      <td>{w.address?.trim() ? w.address : '—'}</td>
                      <td>
                        <span className={statusPillClass(Boolean(w.isActive))}>{w.isActive ? 'Activo' : 'Inactivo'}</span>
                      </td>
                      <td>
                        <div className="fleet-admin-user-actions">
                          <Link
                            to={`/admin/warehouses/${w.id}/edit`}
                            className="fleet-admin-user-btn fleet-admin-user-btn--approve"
                            aria-busy={busy}
                          >
                            Editar
                          </Link>
                          <button
                            type="button"
                            className="fleet-admin-user-btn fleet-admin-user-btn--reject"
                            disabled={busy || !w.isActive}
                            onClick={() => void onDeactivate(w)}
                          >
                            {busy ? '…' : 'Desactivar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
