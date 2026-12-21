import TrackingOrder from '#models/tracking_order'
import TrackingOrderLocationPoint from '#models/tracking_order_location_point'
import Vehicle from '#models/vehicle'
import VehicleFuelLog, { FUEL_LOG_TYPES } from '#models/vehicle_fuel_log'
import fuelEstimator, { DEFAULT_LOW_FUEL_THRESHOLD_PERCENT } from '#services/fuel_estimator_service'
import env from '#start/env'

/** Serialización de combustible compartida por endpoints de flota/reportes. */
export function serializeVehicleFuel(vehicle: Vehicle) {
  const capacity = Number(vehicle.tankCapacityLiters ?? 0)
  const current = Number(vehicle.currentFuelLiters ?? 0)
  const threshold =
    env.get('FUEL_LOW_THRESHOLD_PERCENT') ?? DEFAULT_LOW_FUEL_THRESHOLD_PERCENT
  return {
    tankCapacityLiters: capacity,
    currentFuelLiters: current,
    avgConsumptionKmPerLiter:
      vehicle.avgConsumptionKmPerLiter === null ||
      vehicle.avgConsumptionKmPerLiter === undefined
        ? null
        : Number(vehicle.avgConsumptionKmPerLiter),
    fuelPercent: fuelEstimator.fuelPercent(current, capacity),
    lowFuel: fuelEstimator.isLowFuel(current, capacity, threshold),
  }
}

class VehicleFuelService {
  async recordInitial(vehicle: Vehicle, createdByUserId?: number | null) {
    const current = Number(vehicle.currentFuelLiters ?? 0)
    if (current <= 0) return null
    return VehicleFuelLog.create({
      vehicleId: vehicle.id,
      type: FUEL_LOG_TYPES.INITIAL,
      litersDelta: current,
      litersBefore: 0,
      litersAfter: current,
      note: 'Nivel inicial al registrar el vehículo',
      createdByUserId: createdByUserId ?? null,
    } as never)
  }

  async refill(
    vehicle: Vehicle,
    input: {
      litersAdded?: number | null
      amount?: number | null
      pricePerLiter?: number | null
      fullTankReset?: boolean
      expenseId?: number | null
      createdByUserId?: number | null
      note?: string | null
    }
  ) {
    const result = fuelEstimator.refill({
      current: Number(vehicle.currentFuelLiters ?? 0),
      capacity: Number(vehicle.tankCapacityLiters ?? 0),
      litersAdded: input.litersAdded,
      amount: input.amount,
      pricePerLiter: input.pricePerLiter,
      fullTankReset: input.fullTankReset,
    })
    vehicle.currentFuelLiters = result.after
    await vehicle.save()
    const log = await VehicleFuelLog.create({
      vehicleId: vehicle.id,
      type: FUEL_LOG_TYPES.REFILL,
      litersDelta: result.effectiveDelta,
      litersBefore: result.before,
      litersAfter: result.after,
      expenseId: input.expenseId ?? null,
      note:
        input.note ??
        (input.fullTankReset
          ? 'Recarga con tanque lleno (calibración al 100%)'
          : `Recarga de ${result.litersAdded} L`),
      createdByUserId: input.createdByUserId ?? null,
    } as never)
    return { ...result, log }
  }

  async calibrate(
    vehicle: Vehicle,
    targetLiters: number,
    createdByUserId?: number | null,
    note?: string | null
  ) {
    const capacity = Number(vehicle.tankCapacityLiters ?? 0)
    const before = fuelEstimator.clampFuel(Number(vehicle.currentFuelLiters ?? 0), capacity)
    const after = fuelEstimator.clampFuel(targetLiters, capacity)
    vehicle.currentFuelLiters = after
    await vehicle.save()
    const log = await VehicleFuelLog.create({
      vehicleId: vehicle.id,
      type: FUEL_LOG_TYPES.CALIBRATION,
      litersDelta: Math.round((after - before) * 1000) / 1000,
      litersBefore: before,
      litersAfter: after,
      note: note ?? 'Calibración manual de combustible',
      createdByUserId: createdByUserId ?? null,
    } as never)
    return { before, after, log }
  }

  /**
   * Descuenta combustible al completar un delivery. Idempotente por
   * pedido: si ya existe log de consumo para la orden, no repite.
   * Sin vehículo no hace nada; sin rendimiento registra distancia con
   * consumo 0 y nota (nunca bloquea la entrega).
   */
  async consumeForOrder(order: TrackingOrder, createdByUserId?: number | null) {
    if (!order.vehicleId) return null
    const existing = await VehicleFuelLog.query()
      .where('orderId', order.id)
      .where('type', FUEL_LOG_TYPES.CONSUMPTION)
      .first()
    if (existing) return existing

    const vehicle = await Vehicle.find(order.vehicleId)
    if (!vehicle) return null

    const locations = await TrackingOrderLocationPoint.query()
      .where('trackingOrderId', order.id)
      .orderBy('recordedAt', 'asc')
    const { distanceKm, source } = fuelEstimator.deliveryDistanceKm({
      points: locations.map((l) => ({
        latitude: Number(l.latitude),
        longitude: Number(l.longitude),
        recordedAt: l.recordedAt?.toJSDate() ?? null,
        accuracyMeters: l.accuracyMeters === null ? null : Number(l.accuracyMeters),
      })),
      origin:
        order.originLat !== null && order.originLng !== null
          ? { latitude: Number(order.originLat), longitude: Number(order.originLng) }
          : null,
      destination:
        order.destinationLat !== null && order.destinationLng !== null
          ? {
              latitude: Number(order.destinationLat),
              longitude: Number(order.destinationLng),
            }
          : null,
    })

    const avg =
      vehicle.avgConsumptionKmPerLiter === null ||
      vehicle.avgConsumptionKmPerLiter === undefined
        ? null
        : Number(vehicle.avgConsumptionKmPerLiter)
    const result = fuelEstimator.consumption({
      current: Number(vehicle.currentFuelLiters ?? 0),
      capacity: Number(vehicle.tankCapacityLiters ?? 0),
      distanceKm,
      avgConsumptionKmPerLiter: avg,
    })
    vehicle.currentFuelLiters = result.after
    await vehicle.save()

    return VehicleFuelLog.create({
      vehicleId: vehicle.id,
      type: FUEL_LOG_TYPES.CONSUMPTION,
      litersDelta: result.effectiveDelta,
      litersBefore: result.before,
      litersAfter: result.after,
      distanceKm,
      orderId: order.id,
      shiftId: order.shiftId ?? null,
      note:
        avg && avg > 0
          ? `Consumo delivery ${order.numeroDocumento}: ${distanceKm} km (${source}) / ${avg} km/L = ${result.litersConsumed} L`
          : `Delivery ${order.numeroDocumento}: ${distanceKm} km (${source}); sin rendimiento configurado, consumo 0`,
      createdByUserId: createdByUserId ?? null,
    } as never)
  }
}

export default new VehicleFuelService()
