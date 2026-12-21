import { FleetExpensesTableSkeleton, FleetHistogramSkeleton, FleetOrdersListSkeleton } from './FleetPanelSkeletons.jsx'
import '../pages/fleet.css'
import './skeleton.css'

function VehicleCardSkeleton({ variant = 0 }) {
  return (
    <div className={`fleet-vcard fleet-vcard--skeleton fleet-vcard--${variant % 4}`} aria-hidden="true">
      <span className="sk sk-line fleet-sk-vcard-pill" />
      <div className="fleet-vcard-image">
        <span className="sk sk-line fleet-sk-vcard-img" />
      </div>
      <div className="fleet-vcard-body">
        <span className="sk sk-line fleet-sk-vcard-line--code" />
        <span className="sk sk-line fleet-sk-vcard-line--name" />
      </div>
    </div>
  )
}

export function FleetLoadingStats() {
  return (
    <div className="fleet-kpi-row" aria-hidden="true">
      <span className="fleet-kpi-chip fleet-kpi-chip--skeleton">
        <span className="sk sk-line" style={{ width: 'clamp(7rem, 22vw, 10rem)', height: '0.85rem' }} />
      </span>
      <span className="fleet-kpi-chip fleet-kpi-chip--skeleton">
        <span className="sk sk-line" style={{ width: 'clamp(8rem, 24vw, 11rem)', height: '0.85rem' }} />
      </span>
      <span className="fleet-kpi-chip fleet-kpi-chip--skeleton">
        <span className="sk sk-line" style={{ width: 'clamp(9rem, 26vw, 12rem)', height: '0.85rem' }} />
      </span>
    </div>
  )
}

/** Solo la tira de tarjetas (va dentro de `fleet-carousel-rail` > `section`). */
export function FleetVehicleStripSkeleton() {
  return (
    <div className="fleet-vehicle-strip" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <VehicleCardSkeleton key={i} variant={i} />
      ))}
    </div>
  )
}

export function FleetLoadingStrip() {
  return (
    <div className="fleet-carousel-rail">
      <section aria-label="Cargando unidades">
        <FleetVehicleStripSkeleton />
      </section>
    </div>
  )
}

export function FleetLoadingPanels() {
  return (
    <div className="fleet-shell-inner fleet-shell-inner--wide">
      <section className="fleet-panel-grid" aria-hidden="true">
        <div className="fleet-panel-grid__col fleet-panel-grid__col--left">
          <div className="fleet-glass-panel fleet-panel-card fleet-panel-card--expenses">
            <div className="fleet-exp-card-head">
              <h2 className="fleet-section-title fleet-exp-card-head__title">Historial de gastos</h2>
              <span className="sk sk-line" style={{ width: '7.5rem', height: '2.25rem', borderRadius: '10px' }} />
            </div>
            <div className="fleet-exp-vehicle-summary">
              <div className="fleet-exp-vehicle-summary__head">
                <span className="sk sk-line sk-w-30" style={{ height: '0.75rem' }} />
                <span className="sk sk-line sk-w-55" style={{ height: '0.72rem' }} />
                <span className="sk sk-pill--sm" />
              </div>
              <span className="sk sk-line sk-w-85" style={{ height: '2.75rem', marginTop: '0.5rem', borderRadius: '12px' }} />
            </div>
            <p className="fleet-form-card-desc">Todos los registros de gasto de esta unidad (más recientes primero).</p>
            <div className="fleet-exp-table-scroll">
              <FleetExpensesTableSkeleton rows={5} />
            </div>
          </div>

          <div className="fleet-glass-panel fleet-panel-card">
            <h2 className="fleet-section-title">Uso de tarjeta (pedidos)</h2>
            <p className="fleet-form-card-desc">Cantidad de facturas por mes (sincronizadas desde corporativo).</p>
            <FleetHistogramSkeleton />
          </div>
        </div>

        <div className="fleet-panel-grid__col fleet-panel-grid__col--right">
          <div className="fleet-glass-panel fleet-panel-card fleet-panel-card--orders">
            <h2 className="fleet-section-title">Pedidos / facturas</h2>
            <p className="fleet-form-card-desc">Datos sincronizados (SAFACT / SAITEMFAC). Pulse una fila para ver ítems.</p>
            <div className="fleet-panel-scroll fleet-panel-scroll--orders">
              <FleetOrdersListSkeleton count={2} />
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

/** Vehículos: stats + carrusel + panel (misma jerarquía que la página cargada). */
export default function FleetLoadSkeleton() {
  return (
    <>
      <div className="fleet-shell-inner fleet-shell-inner--wide">
        <FleetLoadingStats />
      </div>
      <FleetLoadingStrip />
      <FleetLoadingPanels />
    </>
  )
}

