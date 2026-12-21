import OrderWideCardSkeleton from './OrderWideCardSkeleton.jsx'
import './skeleton.css'

const HIST_HEIGHTS = ['42%', '68%', '55%', '88%', '36%', '72%', '50%']

export function FleetExpensesTableSkeleton({ rows = 6 }) {
  return (
    <table className="fleet-exp-table fleet-sk-table" aria-hidden="true">
      <thead>
        <tr>
          <th>Fecha</th>
          <th>Tipo</th>
          <th className="fleet-exp-table__num">Monto</th>
          <th className="fleet-exp-table__num">Viajes</th>
          <th>Notas</th>
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, i) => (
          <tr key={i}>
            <td>
              <span className="sk sk-line sk-w-70" />
            </td>
            <td>
              <span className="sk sk-line sk-w-55" />
            </td>
            <td className="fleet-exp-table__num">
              <span className="sk sk-line sk-w-40" style={{ marginLeft: 'auto', display: 'block', maxWidth: '5rem' }} />
            </td>
            <td className="fleet-exp-table__num">
              <span className="sk sk-line sk-w-30" style={{ marginLeft: 'auto', display: 'block', maxWidth: '3rem' }} />
            </td>
            <td>
              <span className="sk sk-line sk-w-85" />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function FleetHistogramSkeleton() {
  return (
    <div className="fleet-histogram fleet-sk-histogram" aria-hidden="true">
      {HIST_HEIGHTS.map((h, i) => (
        <div key={i} className="fleet-sk-hist-col">
          <span className="sk sk-line fleet-sk-hist-bar" style={{ height: h }} />
          <span className="sk sk-line fleet-sk-hist-foot" />
        </div>
      ))}
    </div>
  )
}

export function FleetOrdersListSkeleton({ count = 3 }) {
  return (
    <div className="fleet-order-list fleet-order-list--wide-cards" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <OrderWideCardSkeleton key={i} withAssignee={i === 0} />
      ))}
    </div>
  )
}
