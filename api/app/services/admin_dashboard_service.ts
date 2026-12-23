import DriverShift from '#models/driver_shift'
import TrackingOrder from '#models/tracking_order'
import TrackingOrderLocation from '#models/tracking_order_location'
import User, { APPROVAL_STATUSES } from '#models/user'
import Vehicle, { VEHICLE_STATUSES } from '#models/vehicle'
import VehicleExpense from '#models/vehicle_expense'
import { NEGATIVE_REACTIONS, POSITIVE_REACTIONS } from '#services/reports_service'
import { serializeVehicleFuel } from '#services/vehicle_fuel_service'
import { DateTime } from 'luxon'

export type DashboardPeriod = 'today' | '7d' | '30d'

export function parseDashboardPeriod(raw: unknown): DashboardPeriod {
  if (raw === 'today' || raw === '7d' || raw === '30d') return raw
  return '30d'
}

function deliveredAt(order: TrackingOrder): DateTime | null {
  return order.sadevCompletedPushedAt ?? order.updatedAt ?? null
}

function orderEffectiveAt(order: TrackingOrder): DateTime | null {
  if (Number(order.status) === 2) return deliveredAt(order)
  return order.invoicedAt ?? order.createdAt ?? order.updatedAt ?? null
}

function orderMonetaryValue(order: TrackingOrder): number {
  const direct = Number(order.montoTotal ?? 0)
  if (Number.isFinite(direct) && direct > 0) return direct
  if (order.items?.length) {
    return order.items.reduce(
      (sum, item) => sum + Number(item.cantidad ?? 0) * Number(item.precio ?? 0),
      0
    )
  }
  return 0
}

const round2 = (n: number) => Math.round(n * 100) / 100
const round1 = (n: number) => Math.round(n * 10) / 10

class AdminDashboardService {
  async overview(period: DashboardPeriod) {
    const now = DateTime.now()
    const from =
      period === 'today'
        ? now.startOf('day')
        : period === '7d'
          ? now.minus({ days: 7 }).startOf('day')
          : now.minus({ days: 30 }).startOf('day')
    const to = now

    const seriesDays = period === '30d' ? 14 : 7
    const seriesStart = now.minus({ days: seriesDays - 1 }).startOf('day')
    const expenseWindowStart = from < seriesStart ? from : seriesStart
    const expenseFromSql = expenseWindowStart.toUTC().toFormat('yyyy-MM-dd HH:mm:ss')
    const toSql = to.toUTC().toFormat('yyyy-MM-dd HH:mm:ss')

    const [
      allOrders,
      vehicles,
      activeShiftsRaw,
      pendingUsersRow,
      expensesRaw,
      latestLocationsRaw,
    ] = await Promise.all([
      TrackingOrder.query()
        .preload('items')
        .preload('vehicle')
        .preload('claimedByUser')
        .orderBy('updatedAt', 'desc'),
      Vehicle.query().orderBy('code', 'asc'),
      DriverShift.query()
        .whereNull('endedAt')
        .preload('user')
        .preload('vehicle')
        .orderBy('startedAt', 'asc'),
      User.query().where('approvalStatus', APPROVAL_STATUSES.PENDING).count('* as total').first(),
      VehicleExpense.query()
        .where('expenseDate', '>=', expenseFromSql)
        .where('expenseDate', '<=', toSql)
        .orderBy('expenseDate', 'asc'),
      TrackingOrderLocation.query().orderBy('recordedAt', 'desc').limit(300),
    ])

    // Orders inside selected KPI period
    const ordersInRange = allOrders.filter((o) => {
      const at = orderEffectiveAt(o)
      return at !== null && at >= from && at <= to
    })

    const totalOrders = ordersInRange.length
    const pendingOrders = ordersInRange.filter((o) => Number(o.status) === 0).length
    const inProgressOrders = ordersInRange.filter((o) => Number(o.status) === 1).length
    const deliveredOrdersList = ordersInRange.filter((o) => Number(o.status) === 2)
    const deliveredOrders = deliveredOrdersList.length
    const cancelledOrders = ordersInRange.filter((o) => Number(o.status) === 3).length
    const completionRatePct =
      totalOrders > 0 ? round1((deliveredOrders / totalOrders) * 100) : 0

    const deliveryMinutes: number[] = []
    for (const o of deliveredOrdersList) {
      const end = deliveredAt(o)
      const start = o.invoicedAt ?? o.transportStartedAt ?? o.createdAt
      if (start && end && end >= start) {
        const diff = end.diff(start, 'minutes').minutes
        if (Number.isFinite(diff) && diff >= 0 && diff <= 10080) {
          deliveryMinutes.push(diff)
        }
      }
    }
    const avgDeliveryMinutes =
      deliveryMinutes.length > 0
        ? round1(deliveryMinutes.reduce((a, b) => a + b, 0) / deliveryMinutes.length)
        : null

    const totalOrderValue = round2(
      ordersInRange.reduce((sum, o) => sum + orderMonetaryValue(o), 0)
    )
    const expensesInRange = expensesRaw.filter((e) => e.expenseDate >= from && e.expenseDate <= to)
    const totalExpenses = round2(
      expensesInRange.reduce((sum, e) => sum + Number(e.amount ?? 0), 0)
    )
    const expenseRatioPct =
      totalOrderValue > 0 ? round1((totalExpenses / totalOrderValue) * 100) : 0
    const netEvaluation = round2(totalOrderValue - totalExpenses)

    const negativeReactionsCount = ordersInRange.filter(
      (o) => o.adminReaction !== null && NEGATIVE_REACTIONS.includes(o.adminReaction)
    ).length

    const activeDriverIds = new Set(activeShiftsRaw.map((s) => s.userId))
    const activeDriversCount = activeDriverIds.size
    const activeVehiclesCount = vehicles.filter(
      (v) => v.operationalStatus !== VEHICLE_STATUSES.OUT_OF_SERVICE
    ).length
    const pendingUsersCount = Number(
      (pendingUsersRow as unknown as { $extras?: { total?: string | number } })?.$extras?.total ?? 0
    )

    const vehicleFuelList = vehicles.map((v) => ({
      vehicle: v,
      fuel: serializeVehicleFuel(v),
    }))
    const lowFuelVehicles = vehicleFuelList.filter((item) => item.fuel.lowFuel)
    const lowFuelVehiclesCount = lowFuelVehicles.length

    // Map latest GPS location per order id & document
    const locByOrderId = new Map<number, TrackingOrderLocation>()
    const locByDoc = new Map<string, TrackingOrderLocation>()
    for (const loc of latestLocationsRaw) {
      if (loc.trackingOrderId && !locByOrderId.has(loc.trackingOrderId)) {
        locByOrderId.set(loc.trackingOrderId, loc)
      }
      if (loc.orderDocument && !locByDoc.has(loc.orderDocument)) {
        locByDoc.set(loc.orderDocument, loc)
      }
    }

    // Active orders for the live fleet map (status 0 or 1, regardless of period)
    const activeOrdersAll = allOrders.filter((o) => Number(o.status) === 0 || Number(o.status) === 1)
    const liveMapItems = activeOrdersAll.map((o) => {
      const loc = locByOrderId.get(o.id) ?? locByDoc.get(o.numeroDocumento) ?? null
      const start = o.invoicedAt ?? o.createdAt
      const elapsedMinutes = start
        ? Math.max(0, Math.floor(now.diff(start, 'minutes').minutes))
        : null
      return {
        id: o.id,
        numeroDocumento: o.numeroDocumento,
        status: Number(o.status),
        customerName: o.customerName,
        montoTotal: round2(orderMonetaryValue(o)),
        destinationAddress: o.destinationAddress,
        destinationLat: o.destinationLat !== null ? Number(o.destinationLat) : null,
        destinationLng: o.destinationLng !== null ? Number(o.destinationLng) : null,
        originLat: o.originLat !== null ? Number(o.originLat) : null,
        originLng: o.originLng !== null ? Number(o.originLng) : null,
        driverId: o.claimedByUserId,
        driverName: o.claimedByUser?.fullName ?? o.claimedByUser?.email ?? null,
        vehicleId: o.vehicleId,
        vehicleCode: o.vehicle?.code ?? null,
        vehicleName: o.vehicle?.name ?? null,
        driverLat: loc ? Number(loc.latitude) : null,
        driverLng: loc ? Number(loc.longitude) : null,
        driverLocationAt: loc?.recordedAt?.toISO() ?? null,
        elapsedMinutes,
      }
    })

    // Active shifts with fuel & delivered count
    const shiftDeliveredMap = new Map<number, number>()
    const shiftInProgressMap = new Map<number, number>()
    for (const o of allOrders) {
      if (!o.shiftId) continue
      if (Number(o.status) === 2) {
        shiftDeliveredMap.set(o.shiftId, (shiftDeliveredMap.get(o.shiftId) ?? 0) + 1)
      } else if (Number(o.status) === 1) {
        shiftInProgressMap.set(o.shiftId, (shiftInProgressMap.get(o.shiftId) ?? 0) + 1)
      }
    }

    const activeShifts = activeShiftsRaw.map((s) => {
      const fuel = s.vehicle ? serializeVehicleFuel(s.vehicle) : null
      const durationMinutes = Math.max(0, Math.floor(now.diff(s.startedAt, 'minutes').minutes))
      return {
        id: s.id,
        userId: s.userId,
        driverName: s.user?.fullName ?? s.user?.email ?? `Usuario #${s.userId}`,
        driverEmail: s.user?.email ?? '',
        vehicleId: s.vehicleId,
        vehicleCode: s.vehicle?.code ?? `#${s.vehicleId}`,
        vehicleName: s.vehicle?.name ?? 'Vehículo',
        startedAt: s.startedAt.toISO(),
        durationMinutes,
        deliveredCount: shiftDeliveredMap.get(s.id) ?? 0,
        inProgressCount: shiftInProgressMap.get(s.id) ?? 0,
        fuelPercent: fuel?.fuelPercent ?? null,
        currentFuelLiters: fuel?.currentFuelLiters ?? null,
        tankCapacityLiters: fuel?.tankCapacityLiters ?? null,
        lowFuel: fuel?.lowFuel ?? false,
      }
    })

    // Operational alerts
    const delayedPending = activeOrdersAll.filter((o) => {
      if (Number(o.status) !== 0) return false
      const start = o.invoicedAt ?? o.createdAt
      if (!start) return false
      return now.diff(start, 'minutes').minutes > 30
    })

    const alerts: {
      id: string
      severity: 'critical' | 'warning' | 'info'
      title: string
      description: string
      count: number
      route: string
    }[] = []

    if (delayedPending.length > 0) {
      alerts.push({
        id: 'delayed-pending',
        severity: 'critical',
        title: `${delayedPending.length} pedido(s) sin asignar (> 30 min)`,
        description: 'Pedidos pendientes esperando repartidor por más de 30 minutos.',
        count: delayedPending.length,
        route: '/pedidos',
      })
    }
    if (lowFuelVehiclesCount > 0) {
      const codes = lowFuelVehicles
        .slice(0, 3)
        .map((x) => x.vehicle.code)
        .join(', ')
      alerts.push({
        id: 'low-fuel',
        severity: 'warning',
        title: `${lowFuelVehiclesCount} vehículo(s) con combustible <= 20%`,
        description: `Unidades: ${codes}${lowFuelVehiclesCount > 3 ? '…' : ''}`,
        count: lowFuelVehiclesCount,
        route: '/vehiculos',
      })
    }
    if (pendingUsersCount > 0) {
      alerts.push({
        id: 'pending-users',
        severity: 'info',
        title: `${pendingUsersCount} usuario(s) pendiente(s) de aprobación`,
        description: 'Nuevas cuentas esperando autorización administrativa.',
        count: pendingUsersCount,
        route: '/usuarios',
      })
    }
    if (negativeReactionsCount > 0) {
      alerts.push({
        id: 'negative-reactions',
        severity: 'warning',
        title: `${negativeReactionsCount} evaluación(es) negativa(s) en el período`,
        description: 'Pedidos marcados con reacción negativa por gerencia.',
        count: negativeReactionsCount,
        route: '/pedidos',
      })
    }

    // Daily series (7d or 14d)
    const seriesBuckets = new Map<
      string,
      {
        date: string
        label: string
        ordersCount: number
        deliveredCount: number
        orderValue: number
        expenses: number
      }
    >()
    for (let i = 0; i < seriesDays; i++) {
      const day = seriesStart.plus({ days: i })
      const key = day.toFormat('yyyy-MM-dd')
      seriesBuckets.set(key, {
        date: key,
        label: day.toFormat('dd/MM'),
        ordersCount: 0,
        deliveredCount: 0,
        orderValue: 0,
        expenses: 0,
      })
    }

    for (const o of allOrders) {
      const at = orderEffectiveAt(o)
      if (!at || at < seriesStart || at > to) continue
      const bucket = seriesBuckets.get(at.toFormat('yyyy-MM-dd'))
      if (!bucket) continue
      bucket.ordersCount += 1
      if (Number(o.status) === 2) bucket.deliveredCount += 1
      bucket.orderValue = round2(bucket.orderValue + orderMonetaryValue(o))
    }

    for (const e of expensesRaw) {
      if (e.expenseDate < seriesStart || e.expenseDate > to) continue
      const bucket = seriesBuckets.get(e.expenseDate.toFormat('yyyy-MM-dd'))
      if (!bucket) continue
      bucket.expenses = round2(bucket.expenses + Number(e.amount ?? 0))
    }

    const dailySeries = Array.from(seriesBuckets.values())

    // Driver leaderboard (from orders in selected period)
    const driverAcc = new Map<
      number,
      {
        userId: number
        fullName: string
        email: string
        deliveriesCount: number
        inProgressCount: number
        totalOrderValue: number
        minutes: number[]
        positiveReactions: number
        negativeReactions: number
      }
    >()

    for (const o of ordersInRange) {
      if (!o.claimedByUserId) continue
      const uid = Number(o.claimedByUserId)
      let row = driverAcc.get(uid)
      if (!row) {
        row = {
          userId: uid,
          fullName: o.claimedByUser?.fullName ?? o.claimedByUser?.email ?? `Usuario #${uid}`,
          email: o.claimedByUser?.email ?? '',
          deliveriesCount: 0,
          inProgressCount: 0,
          totalOrderValue: 0,
          minutes: [],
          positiveReactions: 0,
          negativeReactions: 0,
        }
        driverAcc.set(uid, row)
      }
      if (Number(o.status) === 2) {
        row.deliveriesCount += 1
        const end = deliveredAt(o)
        const start = o.invoicedAt ?? o.transportStartedAt ?? o.createdAt
        if (start && end && end >= start) {
          const diff = end.diff(start, 'minutes').minutes
          if (Number.isFinite(diff) && diff >= 0 && diff <= 10080) row.minutes.push(diff)
        }
      } else if (Number(o.status) === 1) {
        row.inProgressCount += 1
      }
      row.totalOrderValue = round2(row.totalOrderValue + orderMonetaryValue(o))
      if (o.adminReaction) {
        if (POSITIVE_REACTIONS.includes(o.adminReaction)) row.positiveReactions += 1
        else if (NEGATIVE_REACTIONS.includes(o.adminReaction)) row.negativeReactions += 1
      }
    }

    const driverLeaderboard = Array.from(driverAcc.values())
      .map((d) => ({
        userId: d.userId,
        fullName: d.fullName,
        email: d.email,
        deliveriesCount: d.deliveriesCount,
        inProgressCount: d.inProgressCount,
        totalOrderValue: d.totalOrderValue,
        avgDeliveryMinutes:
          d.minutes.length > 0
            ? round1(d.minutes.reduce((a, b) => a + b, 0) / d.minutes.length)
            : null,
        positiveReactions: d.positiveReactions,
        negativeReactions: d.negativeReactions,
      }))
      .sort((a, b) => b.deliveriesCount - a.deliveriesCount || b.totalOrderValue - a.totalOrderValue)
      .slice(0, 8)

    return {
      period,
      range: { from: from.toISO(), to: to.toISO() },
      kpis: {
        totalOrders,
        pendingOrders,
        inProgressOrders,
        deliveredOrders,
        cancelledOrders,
        completionRatePct,
        avgDeliveryMinutes,
        totalOrderValue,
        totalExpenses,
        expenseRatioPct,
        netEvaluation,
        activeDriversCount,
        activeVehiclesCount,
        pendingUsersCount,
        negativeReactionsCount,
        lowFuelVehiclesCount,
      },
      liveMapItems,
      activeShifts,
      alerts,
      dailySeries,
      driverLeaderboard,
    }
  }
}

export default new AdminDashboardService()
