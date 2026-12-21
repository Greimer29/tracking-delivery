import './skeleton.css'

function KpiCardSkeleton() {
  return (
    <div className="fleet-pedidos-kpi-card fleet-pedidos-kpi-card--skeleton" aria-hidden="true">
      <div className="fleet-pedidos-kpi-card__main">
        <div className="fleet-pedidos-kpi-card__copy">
          <span className="sk sk-line sk-w-40" />
          <span className="sk sk-line sk-line--lg sk-w-30" style={{ marginTop: '0.15rem' }} />
          <span className="sk sk-line sk-line--sm sk-w-85" style={{ marginTop: '0.35rem' }} />
        </div>
        <div className="fleet-pedidos-kpi-card__ring">
          <span className="sk sk-donut" />
        </div>
      </div>
    </div>
  )
}

/** Cuatro tarjetas KPI con la misma rejilla que el resumen real. */
export default function PedidosKpiSkeleton() {
  return (
    <div className="fleet-kpi-row fleet-pedidos-kpi-grid" aria-hidden="true">
      <KpiCardSkeleton />
      <KpiCardSkeleton />
      <KpiCardSkeleton />
      <KpiCardSkeleton />
    </div>
  )
}
