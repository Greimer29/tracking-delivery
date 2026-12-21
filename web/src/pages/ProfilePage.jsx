import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'

export default function ProfilePage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    async function run() {
      try {
        const res = await apiFetch('/api/v1/account/profile')
        setData(res?.data ?? res)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al cargar perfil')
      }
    }
    run()
  }, [])

  if (error) {
    return (
      <div className="page-state">
        <p className="error banner">{error}</p>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="page-state">
        <p className="muted">Cargando perfil...</p>
      </div>
    )
  }

  return (
    <div className="panel">
      <h1>Mi perfil</h1>
      <p className="muted">Datos personales y métricas de pedidos.</p>
      <section className="cards-grid">
        <article className="card">
          <h3>Nombre</h3>
          <p>{data.user?.fullName ?? '—'}</p>
        </article>
        <article className="card">
          <h3>Email</h3>
          <p>{data.user?.email ?? '—'}</p>
        </article>
        <article className="card">
          <h3>Rol</h3>
          <p>{data.user?.role ?? '—'}</p>
        </article>
        <article className="card">
          <h3>Aprobación</h3>
          <p>{data.user?.approvalStatus ?? '—'}</p>
        </article>
      </section>
      <section className="cards-grid">
        <article className="card">
          <h3>Pendientes</h3>
          <p>{data.metrics?.pendingOrders ?? 0}</p>
        </article>
        <article className="card">
          <h3>En proceso</h3>
          <p>{data.metrics?.inProgressOrders ?? 0}</p>
        </article>
        <article className="card">
          <h3>Completados</h3>
          <p>{data.metrics?.completedOrders ?? 0}</p>
        </article>
      </section>
    </div>
  )
}
