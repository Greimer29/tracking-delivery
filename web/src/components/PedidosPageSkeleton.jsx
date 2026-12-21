import OrderWideCardSkeleton from './OrderWideCardSkeleton.jsx'
import PedidosKpiSkeleton from './PedidosKpiSkeleton.jsx'
import '../pages/fleet.css'
import './skeleton.css'

const CARD_COUNT = 5

/** Silueta lista de pedidos (solo tarjetas). */
export function PedidosOrdersSkeleton() {
  return (
    <div className="fleet-pedidos-cards" aria-hidden="true">
      {Array.from({ length: CARD_COUNT }, (_, i) => (
        <OrderWideCardSkeleton key={i} withAssignee={i % 3 === 1} />
      ))}
    </div>
  )
}

/** Silueta completa Pedidos: KPI + tarjetas (p. ej. arranque repartidor). */
export default function PedidosPageSkeleton() {
  return (
    <>
      <PedidosKpiSkeleton />
      <PedidosOrdersSkeleton />
    </>
  )
}
