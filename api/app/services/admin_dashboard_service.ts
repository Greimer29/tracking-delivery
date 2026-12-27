import DriverShift from '#models/driver_shift'
import TrackingOrder from '#models/tracking_order'
import TrackingOrderLocation from '#models/tracking_order_location'
import User, { APPROVAL_STATUSES } from '#models/user'
import Vehicle, { VEHICLE_STATUSES } from '#models/vehicle'
import { NEGATIVE_REACTIONS, POSITIVE_REACTIONS } from '#services/reports_service'
import { serializeVehicleFuel } from '#services/vehicle_fuel_service'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

export type DashboardPeriod = 'today' | '7d' | '30d'

export function parseDashboardPeriod(raw: unknown): DashboardPeriod {
  if (raw === 'today' || raw === '7d' || raw === '30d') return raw
  return '30d'
}

/** Zona horaria operativa del negocio (decisión del dueño): America/Caracas (UTC-4). */
export const DASHBOARD_TIMEZONE = 'America/Caracas'

/**
 * Las columnas datetime se guardan en UTC (MySQL con sesión UTC y SQLite de test).
 * Los drivers devuelven cadenas sin zona, así que se interpretan explícitamente como UTC
 * para no depender de la zona horaria del proceso.
 */
function parseSqlDate(val: unknown): DateTime | null {
  if (!val) return null
  if (val instanceof DateTime) return val.toUTC()
  if (val instanceof Date) return DateTime.fromJSDate(val, { zone: 'utc' })
  const s = String(val).trim()
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const withZone = DateTime.fromISO(s, { setZone: true })
    if (withZone.isValid) return withZone.toUTC()
  }
  const sql = DateTime.fromSQL(s, { zone: 'utc' })
  if (sql.isValid) return sql
  const iso = DateTime.fromISO(s, { zone: 'utc' })
  return iso.isValid ? iso : null
}

function toLocal(dt: DateTime | null): DateTime | null {
  return dt ? dt.setZone(DASHBOARD_TIMEZONE) : null
}

function deliveredAtFromRow(row: BoundedOrderRow): DateTime | null {
  return parseSqlDate(row.sadev_completed_pushed_at) ?? parseSqlDate(row.updated_at)
}

function effectiveAtFromRow(row: BoundedOrderRow): DateTime | null {
  if (Number(row.status) === 2) return deliveredAtFromRow(row)
  return (
    parseSqlDate(row.invoiced_at) ?? parseSqlDate(row.created_at) ?? parseSqlDate(row.updated_at)
  )
}

interface BoundedOrderRow {
  id: number
  status: number
  monto_total: number | string | null
  invoiced_at: unknown
  transport_started_at: unknown
  sadev_completed_pushed_at: unknown
  created_at: unknown
  updated_at: unknown
  claimed_by_user_id: number | null
  admin_reaction: string | null
}

const round2 = (n: number) => Math.round(n * 100) / 100
const round1 = (n: number) => Math.round(n * 10) / 10

const EFFECTIVE_AT_EXPR =
  'CASE WHEN status = 2 THEN COALESCE(sadev_completed_pushed_at, updated_at) ELSE COALESCE(invoiced_at, created_at, updated_at) END'

async function fetchItemTotalsForIds(orderIds: number[]): Promise<Map<number, number>> {
  const map = new Map<number, number>()
  if (!orderIds.length) return map
  const rows = (await db
    .from('tracking_order_items')
    .whereIn('tracking_order_id', orderIds)
    .select('tracking_order_id')
    .select(db.raw('SUM(COALESCE(cantidad, 0) * COALESCE(precio, 0)) as items_total'))
    .groupBy('tracking_order_id')) as Array<{
    tracking_order_id: number
    items_total: number | string | null
  }>
  for (const r of rows) {
    map.set(Number(r.tracking_order_id), Number(r.items_total ?? 0))
  }
  return map
}

class AdminDashboardService {
  async overview(period: DashboardPeriod) {
    const now = DateTime.now().setZone(DASHBOARD_TIMEZONE)
    const from =
      period === 'today'
        ? now.startOf('day')
        : period === '7d'
          ? now.minus({ days: 7 }).startOf('day')
          : now.minus({ days: 30 }).startOf('day')
    const to = now

    const seriesDays = period === '30d' ? 14 : 7
    const seriesStart = now.minus({ days: seriesDays - 1 }).startOf('day')
    const windowStart = from < seriesStart ? from : seriesStart
    // Margen de 1 día en la consulta SQL para cubrir diferencias de zona horaria;
    // el filtrado exacto por [from, to] y [seriesStart, to] se aplica sobre la ventana acotada.
    const sqlWindowStart = windowStart.minus({ days: 1 }).toUTC().toFormat('yyyy-MM-dd HH:mm:ss')
    const sqlWindowEnd = to.plus({ days: 1 }).toUTC().toFormat('yyyy-MM-dd HH:mm:ss')
    const expenseFromSql = windowStart.toUTC().toFormat('yyyy-MM-dd HH:mm:ss')
    const toSql = to.toUTC().toFormat('yyyy-MM-dd HH:mm:ss')

    const [
      boundedOrderRows,
      activeOrdersAll,
      vehicles,
      activeShiftsRaw,
      pendingUsersRow,
      expensesRaw,
      latestLocationsRaw,
    ] = await Promise.all([
      db
        .from('tracking_orders')
        .select([
          'id',
          'status',
          'monto_total',
          'invoiced_at',
          'transport_started_at',
          'sadev_completed_pushed_at',
          'created_at',
          'updated_at',
          'claimed_by_user_id',
          'admin_reaction',
        ])
        .whereRaw(`(${EFFECTIVE_AT_EXPR}) >= ?`, [sqlWindowStart])
        .whereRaw(`(${EFFECTIVE_AT_EXPR}) <= ?`, [sqlWindowEnd]) as Promise<BoundedOrderRow[]>,
      TrackingOrder.query()
        .whereIn('status', [0, 1])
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
      db
        .from('vehicle_expenses')
        .select(['amount', 'expense_date'])
        .where('expense_date', '>=', expenseFromSql)
        .where('expense_date', '<=', toSql)
        .orderBy('expense_date', 'asc') as Promise<
        Array<{ amount: number | string | null; expense_date: unknown }>
      >,
      TrackingOrderLocation.query().orderBy('recordedAt', 'desc').limit(300),
    ])

    // Consultar totales de ítems en SQL solo para los pedidos sin monto_total directo
    const zeroMontoIds = new Set<number>()
    for (const r of boundedOrderRows) {
      if (!(Number(r.monto_total ?? 0) > 0)) zeroMontoIds.add(Number(r.id))
    }
    for (const o of activeOrdersAll) {
      if (!(Number(o.montoTotal ?? 0) > 0)) zeroMontoIds.add(Number(o.id))
    }

    const activeShiftIds = activeShiftsRaw.map((s) => s.id)
    const leaderboardUserIds = Array.from(
      new Set(
        boundedOrderRows
          .map((r) => r.claimed_by_user_id)
          .filter((id): id is number => id !== null && Number.isFinite(Number(id)))
          .map(Number)
      )
    )

    const [itemTotalsMap, shiftCountRows, leaderboardUsers] = await Promise.all([
      fetchItemTotalsForIds(Array.from(zeroMontoIds)),
      activeShiftIds.length
        ? (db
            .from('tracking_orders')
            .whereIn('shift_id', activeShiftIds)
            .whereIn('status', [1, 2])
            .select('shift_id', 'status')
            .count('* as total')
            .groupBy('shift_id', 'status') as Promise<
            Array<{ shift_id: number; status: number; total: number | string }>
          >)
        : Promise.resolve([]),
      leaderboardUserIds.length
        ? User.query().whereIn('id', leaderboardUserIds).select(['id', 'fullName', 'email'])
        : Promise.resolve([]),
    ])

    const userById = new Map(leaderboardUsers.map((u) => [Number(u.id), u]))

    const rowMonetaryValue = (id: number, montoTotal: number | string | null) => {
      const direct = Number(montoTotal ?? 0)
      if (Number.isFinite(direct) && direct > 0) return direct
      return itemTotalsMap.get(Number(id)) ?? 0
    }

    // Orders inside selected KPI period
    const ordersInRange = boundedOrderRows.filter((r) => {
      const at = effectiveAtFromRow(r)
      return at !== null && at >= from && at <= to
    })

    const totalOrders = ordersInRange.length
    const pendingOrders = ordersInRange.filter((o) => Number(o.status) === 0).length
    const inProgressOrders = ordersInRange.filter((o) => Number(o.status) === 1).length
    const deliveredOrdersList = ordersInRange.filter((o) => Number(o.status) === 2)
    const deliveredOrders = deliveredOrdersList.length
    const cancelledOrders = ordersInRange.filter((o) => Number(o.status) === 3).length
    const completionRatePct = totalOrders > 0 ? round1((deliveredOrders / totalOrders) * 100) : 0

    const deliveryMinutes: number[] = []
    for (const o of deliveredOrdersList) {
      const end = deliveredAtFromRow(o)
      const start =
        parseSqlDate(o.invoiced_at) ??
        parseSqlDate(o.transport_started_at) ??
        parseSqlDate(o.created_at)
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
      ordersInRange.reduce((sum, o) => sum + rowMonetaryValue(o.id, o.monto_total), 0)
    )
    const expenses = expensesRaw
      .map((e) => ({ amount: Number(e.amount ?? 0), at: toLocal(parseSqlDate(e.expense_date)) }))
      .filter((e): e is { amount: number; at: DateTime } => e.at !== null)
    const expensesInRange = expenses.filter((e) => e.at >= from && e.at <= to)
    const totalExpenses = round2(expensesInRange.reduce((sum, e) => sum + e.amount, 0))
    const expenseRatioPct =
      totalOrderValue > 0 ? round1((totalExpenses / totalOrderValue) * 100) : 0
    const netEvaluation = round2(totalOrderValue - totalExpenses)

    const negativeReactionsCount = ordersInRange.filter(
      (o) => o.admin_reaction !== null && NEGATIVE_REACTIONS.includes(o.admin_reaction)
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
        montoTotal: round2(rowMonetaryValue(o.id, o.montoTotal)),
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

    // Active shifts with fuel & delivered count (agregado por SQL)
    const shiftDeliveredMap = new Map<number, number>()
    const shiftInProgressMap = new Map<number, number>()
    for (const r of shiftCountRows) {
      const sid = Number(r.shift_id)
      const cnt = Number(r.total ?? 0)
      if (Number(r.status) === 2) shiftDeliveredMap.set(sid, cnt)
      else if (Number(r.status) === 1) shiftInProgressMap.set(sid, cnt)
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

    for (const o of boundedOrderRows) {
      const at = toLocal(effectiveAtFromRow(o))
      if (!at || at < seriesStart || at > to) continue
      const bucket = seriesBuckets.get(at.toFormat('yyyy-MM-dd'))
      if (!bucket) continue
      bucket.ordersCount += 1
      if (Number(o.status) === 2) bucket.deliveredCount += 1
      bucket.orderValue = round2(bucket.orderValue + rowMonetaryValue(o.id, o.monto_total))
    }

    for (const e of expenses) {
      if (e.at < seriesStart || e.at > to) continue
      const bucket = seriesBuckets.get(e.at.toFormat('yyyy-MM-dd'))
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
      if (!o.claimed_by_user_id) continue
      const uid = Number(o.claimed_by_user_id)
      let row = driverAcc.get(uid)
      if (!row) {
        const u = userById.get(uid)
        row = {
          userId: uid,
          fullName: u?.fullName ?? u?.email ?? `Usuario #${uid}`,
          email: u?.email ?? '',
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
        const end = deliveredAtFromRow(o)
        const start =
          parseSqlDate(o.invoiced_at) ??
          parseSqlDate(o.transport_started_at) ??
          parseSqlDate(o.created_at)
        if (start && end && end >= start) {
          const diff = end.diff(start, 'minutes').minutes
          if (Number.isFinite(diff) && diff >= 0 && diff <= 10080) row.minutes.push(diff)
        }
      } else if (Number(o.status) === 1) {
        row.inProgressCount += 1
      }
      row.totalOrderValue = round2(row.totalOrderValue + rowMonetaryValue(o.id, o.monto_total))
      if (o.admin_reaction) {
        if (POSITIVE_REACTIONS.includes(o.admin_reaction)) row.positiveReactions += 1
        else if (NEGATIVE_REACTIONS.includes(o.admin_reaction)) row.negativeReactions += 1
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
      .sort(
        (a, b) => b.deliveriesCount - a.deliveriesCount || b.totalOrderValue - a.totalOrderValue
      )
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
