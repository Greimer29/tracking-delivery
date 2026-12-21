import DriverShift from '#models/driver_shift'
import TrackingOrder from '#models/tracking_order'
import Vehicle from '#models/vehicle'
import VehicleExpense from '#models/vehicle_expense'
import VehicleFuelLog, { FUEL_LOG_TYPES } from '#models/vehicle_fuel_log'
import { serializeVehicleFuel } from '#services/vehicle_fuel_service'
import { DateTime } from 'luxon'

/**
 * Reportes Fase 3 (admin/supervisor).
 * - Solo pedidos entregados (status=2) cuentan en desempeño.
 * - Fecha de entrega: sadev_completed_pushed_at ?? updated_at (no hay
 *   delivered_at; mismo criterio que la gracia del token público).
 * - Rango por defecto: últimos 30 días hasta ahora.
 * - Score de desempeño auditable:
 *     score = clamp(100 + 2*positivas - 10*negativas, 0, 100)
 *   Reacciones positivas: like/love/care. Negativas: sad/angry.
 *   Neutras (haha/wow) se cuentan pero no puntúan. La respuesta incluye
 *   los componentes para auditar el cálculo.
 */
export const POSITIVE_REACTIONS = ['like', 'love', 'care']
export const NEGATIVE_REACTIONS = ['sad', 'angry']

export interface ReportFilters {
  from: DateTime
  to: DateTime
  employeeId?: number | null
  vehicleId?: number | null
}

export function parseReportFilters(query: Record<string, unknown>): ReportFilters | { error: string } {
  const now = DateTime.now()
  const fromRaw = typeof query.from === 'string' && query.from ? query.from : null
  const toRaw = typeof query.to === 'string' && query.to ? query.to : null
  const from = fromRaw ? DateTime.fromISO(fromRaw) : now.minus({ days: 30 })
  const to = toRaw ? DateTime.fromISO(toRaw) : now
  if (!from.isValid || !to.isValid) return { error: 'Fechas from/to inválidas (usa ISO 8601)' }
  if (from > to) return { error: 'El rango es inválido: from debe ser anterior a to' }
  const employeeId = query.employee_id ? Number(query.employee_id) : null
  const vehicleId = query.vehicle_id ? Number(query.vehicle_id) : null
  if (employeeId !== null && (!Number.isFinite(employeeId) || employeeId < 1))
    return { error: 'employee_id inválido' }
  if (vehicleId !== null && (!Number.isFinite(vehicleId) || vehicleId < 1))
    return { error: 'vehicle_id inválido' }
  return { from, to, employeeId, vehicleId }
}

function deliveredAt(order: TrackingOrder): DateTime | null {
  return order.sadevCompletedPushedAt ?? order.updatedAt ?? null
}

function avgMinutes(values: number[]): number | null {
  if (!values.length) return null
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
}

const round2 = (n: number) => Math.round(n * 100) / 100

class ReportsService {
  private async deliveredOrders(filters: ReportFilters) {
    const orders = await TrackingOrder.query()
      .where('status', 2)
      .preload('items')
      .preload('vehicle')
      .preload('claimedByUser')
      .orderBy('updatedAt', 'desc')
    return orders.filter((o) => {
      const at = deliveredAt(o)
      if (!at || at < filters.from || at > filters.to) return false
      if (filters.employeeId && Number(o.claimedByUserId) !== filters.employeeId) return false
      if (filters.vehicleId && Number(o.vehicleId) !== filters.vehicleId) return false
      return true
    })
  }

  async employees(filters: ReportFilters) {
    const orders = await this.deliveredOrders(filters)
    const byEmployee = new Map<number | null, TrackingOrder[]>()
    for (const o of orders) {
      const key = o.claimedByUserId ?? null
      if (!byEmployee.has(key)) byEmployee.set(key, [])
      byEmployee.get(key)!.push(o)
    }
    const employees = [...byEmployee.entries()].map(([employeeId, list]) => {
      const user = list[0]?.claimedByUser
      const invoiceTimes: number[] = []
      const claimTimes: number[] = []
      const materials = new Map<
        string,
        { category: string; orders: Set<number>; items: number; quantity: number }
      >()
      let positive = 0
      let negative = 0
      let neutral = 0
      for (const o of list) {
        const at = deliveredAt(o)!
        if (o.invoicedAt) invoiceTimes.push(at.diff(o.invoicedAt, 'minutes').minutes)
        if (o.transportStartedAt)
          claimTimes.push(at.diff(o.transportStartedAt, 'minutes').minutes)
        if (o.adminReaction) {
          if (POSITIVE_REACTIONS.includes(o.adminReaction)) positive++
          else if (NEGATIVE_REACTIONS.includes(o.adminReaction)) negative++
          else neutral++
        }
        for (const item of o.items) {
          const category = item.materialCategory?.trim() || 'sin_categoria'
          if (!materials.has(category))
            materials.set(category, { category, orders: new Set(), items: 0, quantity: 0 })
          const m = materials.get(category)!
          m.orders.add(o.id)
          m.items++
          m.quantity += Number(item.cantidad ?? 0)
        }
      }
      const score = Math.max(0, Math.min(100, 100 + 2 * positive - 10 * negative))
      return {
        employeeId,
        employee: user ? { id: user.id, fullName: user.fullName, email: user.email } : null,
        deliveredOrders: list.length,
        avgInvoiceToDeliveryMinutes: avgMinutes(invoiceTimes),
        avgClaimToDeliveryMinutes: avgMinutes(claimTimes),
        vehiclesUsed: [
          ...new Map(
            list
              .filter((o) => o.vehicle)
              .map((o) => [o.vehicle!.id, { id: o.vehicle!.id, code: o.vehicle!.code, name: o.vehicle!.name }])
          ).values(),
        ],
        materials: [...materials.values()].map((m) => ({
          category: m.category,
          orders: m.orders.size,
          items: m.items,
          quantity: round2(m.quantity),
        })),
        reactions: { positive, negative, neutral },
        performanceScore: score,
        performanceScoreComponents: {
          base: 100,
          positiveBonus: 2 * positive,
          negativePenalty: -10 * negative,
          formula: 'clamp(100 + 2*positivas - 10*negativas, 0, 100)',
        },
      }
    })
    employees.sort((a, b) => b.deliveredOrders - a.deliveredOrders)
    return { from: filters.from.toISO(), to: filters.to.toISO(), employees }
  }

  async vehicles(filters: ReportFilters) {
    const orders = await this.deliveredOrders(filters)
    const vehicles = await Vehicle.query().orderBy('code', 'asc')
    const logs = await VehicleFuelLog.query()
      .where('createdAt', '>=', filters.from.toUTC().toFormat('yyyy-MM-dd HH:mm:ss'))
      .where('createdAt', '<=', filters.to.toUTC().toFormat('yyyy-MM-dd HH:mm:ss'))
    const expenses = await VehicleExpense.query()
      .where('expenseDate', '>=', filters.from.toUTC().toFormat('yyyy-MM-dd HH:mm:ss'))
      .where('expenseDate', '<=', filters.to.toUTC().toFormat('yyyy-MM-dd HH:mm:ss'))
    const rows = vehicles
      .filter((v) => !filters.vehicleId || v.id === filters.vehicleId)
      .map((v) => {
        const vOrders = orders.filter((o) => Number(o.vehicleId) === v.id)
        const vLogs = logs.filter((l) => Number(l.vehicleId) === v.id)
        const vExpenses = expenses.filter((e) => Number(e.vehicleId) === v.id)
        const distance = vLogs
          .filter((l) => l.type === FUEL_LOG_TYPES.CONSUMPTION)
          .reduce((sum, l) => sum + Number(l.distanceKm ?? 0), 0)
        const consumed = vLogs
          .filter((l) => l.type === FUEL_LOG_TYPES.CONSUMPTION)
          .reduce((sum, l) => sum + Math.abs(Number(l.litersDelta ?? 0)), 0)
        const refilled = vLogs
          .filter((l) => l.type === FUEL_LOG_TYPES.REFILL)
          .reduce((sum, l) => sum + Math.max(0, Number(l.litersDelta ?? 0)), 0)
        const byType: Record<string, number> = {}
        for (const e of vExpenses)
          byType[e.expenseType] = round2((byType[e.expenseType] ?? 0) + Number(e.amount ?? 0))
        return {
          vehicleId: v.id,
          code: v.code,
          name: v.name,
          deliveredOrders: vOrders.length,
          estimatedDistanceKm: round2(distance),
          fuelConsumedLiters: round2(consumed),
          fuelRefilledLiters: round2(refilled),
          ...serializeVehicleFuel(v),
          expensesByType: byType,
          expensesTotal: round2(Object.values(byType).reduce((a, b) => a + b, 0)),
        }
      })
    return { from: filters.from.toISO(), to: filters.to.toISO(), vehicles: rows }
  }

  async shifts(filters: ReportFilters) {
    const shiftsQuery = DriverShift.query()
      .preload('user')
      .preload('vehicle')
      .where('startedAt', '<=', filters.to.toUTC().toFormat('yyyy-MM-dd HH:mm:ss'))
      .where((q) => {
        q.whereNull('endedAt').orWhere('endedAt', '>=', filters.from.toUTC().toFormat('yyyy-MM-dd HH:mm:ss'))
      })
      .orderBy('startedAt', 'desc')
    if (filters.employeeId) shiftsQuery.where('userId', filters.employeeId)
    if (filters.vehicleId) shiftsQuery.where('vehicleId', filters.vehicleId)
    const shifts = await shiftsQuery
    const orders = await this.deliveredOrders({ ...filters, employeeId: null, vehicleId: null })
    const rows = shifts.map((shift) => {
      const list = orders.filter((o) => Number(o.shiftId) === shift.id)
      const invoiceTimes: number[] = []
      const claimTimes: number[] = []
      let negative = 0
      for (const o of list) {
        const at = deliveredAt(o)!
        if (o.invoicedAt) invoiceTimes.push(at.diff(o.invoicedAt, 'minutes').minutes)
        if (o.transportStartedAt)
          claimTimes.push(at.diff(o.transportStartedAt, 'minutes').minutes)
        if (o.adminReaction && NEGATIVE_REACTIONS.includes(o.adminReaction)) negative++
      }
      const fuel = shift.vehicle ? serializeVehicleFuel(shift.vehicle) : null
      const alerts: string[] = []
      if (negative > 0) alerts.push(`${negative} reacción(es) negativa(s) del gerente`)
      if (fuel?.lowFuel) alerts.push(`Combustible bajo (${fuel.fuelPercent}%)`)
      return {
        shiftId: shift.id,
        employee: shift.user
          ? { id: shift.user.id, fullName: shift.user.fullName, email: shift.user.email }
          : { id: shift.userId },
        vehicle: shift.vehicle
          ? { id: shift.vehicle.id, code: shift.vehicle.code, name: shift.vehicle.name, ...fuel }
          : { id: shift.vehicleId },
        startedAt: shift.startedAt.toISO(),
        endedAt: shift.endedAt?.toISO() ?? null,
        deliveredOrders: list.length,
        avgInvoiceToDeliveryMinutes: avgMinutes(invoiceTimes),
        avgClaimToDeliveryMinutes: avgMinutes(claimTimes),
        negativeReactions: negative,
        alerts,
      }
    })
    return { from: filters.from.toISO(), to: filters.to.toISO(), shifts: rows }
  }
}

export default new ReportsService()
