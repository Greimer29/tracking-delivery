/**
 * FuelEstimator (Fase 3): motor puro de cálculo de combustible.
 * Sin acceso a BD: toda la aritmética vive aquí para testearla aislada.
 *
 * Convenciones:
 * - El nivel siempre se mantiene en [0, capacidad].
 * - fuel_percent es null si la capacidad no está configurada (0).
 * - Nivel bajo: fuel_percent <= umbral (default 20%, env
 *   FUEL_LOW_THRESHOLD_PERCENT).
 * - Distancia GPS: haversine entre puntos ordenados, descartando
 *   duplicados (<5 m), precisión peor que 100 m y saltos imposibles
 *   (velocidad implícita > 160 km/h entre puntos consecutivos).
 * - Fallback sin GPS suficiente: haversine origen->destino x 1.3
 *   (factor de rodeo urbano documentado; es estimación, no medición).
 */
export const ROUTE_DETOUR_FACTOR = 1.3
export const DEFAULT_LOW_FUEL_THRESHOLD_PERCENT = 20

export interface GpsPoint {
  latitude: number
  longitude: number
  recordedAt?: Date | string | number | null
  accuracyMeters?: number | null
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

export class FuelEstimator {
  clampFuel(liters: number, capacity: number): number {
    if (!Number.isFinite(liters)) return 0
    const cap = Number.isFinite(capacity) && capacity > 0 ? capacity : 0
    return round3(Math.min(cap, Math.max(0, liters)))
  }

  fuelPercent(current: number, capacity: number): number | null {
    if (!capacity || capacity <= 0) return null
    return Math.round((this.clampFuel(current, capacity) / capacity) * 100)
  }

  isLowFuel(
    current: number,
    capacity: number,
    thresholdPercent = DEFAULT_LOW_FUEL_THRESHOLD_PERCENT
  ): boolean {
    const percent = this.fuelPercent(current, capacity)
    return percent !== null && percent <= thresholdPercent
  }

  litersFromAmount(amount: number, pricePerLiter: number): number {
    if (!amount || !pricePerLiter || pricePerLiter <= 0) return 0
    return round3(amount / pricePerLiter)
  }

  refill(input: {
    current: number
    capacity: number
    litersAdded?: number | null
    amount?: number | null
    pricePerLiter?: number | null
    fullTankReset?: boolean
  }): { before: number; after: number; litersAdded: number; effectiveDelta: number } {
    const capacity = Math.max(0, input.capacity || 0)
    const before = this.clampFuel(input.current, capacity)
    let litersAdded = input.litersAdded ?? null
    if ((litersAdded === null || litersAdded === undefined) && input.amount && input.pricePerLiter) {
      litersAdded = this.litersFromAmount(input.amount, input.pricePerLiter)
    }
    litersAdded = Math.max(0, litersAdded ?? 0)
    const after = input.fullTankReset
      ? capacity
      : this.clampFuel(before + litersAdded, capacity)
    return {
      before,
      after: round3(after),
      litersAdded: round3(litersAdded),
      effectiveDelta: round3(after - before),
    }
  }

  consumption(input: {
    current: number
    capacity: number
    distanceKm: number
    avgConsumptionKmPerLiter?: number | null
  }): { before: number; after: number; litersConsumed: number; effectiveDelta: number } {
    const capacity = Math.max(0, input.capacity || 0)
    const before = this.clampFuel(input.current, capacity)
    const avg = input.avgConsumptionKmPerLiter ?? 0
    const litersConsumed =
      avg > 0 && input.distanceKm > 0 ? round3(input.distanceKm / avg) : 0
    const after = this.clampFuel(before - litersConsumed, capacity)
    return {
      before,
      after,
      litersConsumed,
      effectiveDelta: round3(after - before),
    }
  }

  haversineKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
    const R = 6371
    const dLat = ((b.latitude - a.latitude) * Math.PI) / 180
    const dLng = ((b.longitude - a.longitude) * Math.PI) / 180
    const lat1 = (a.latitude * Math.PI) / 180
    const lat2 = (b.latitude * Math.PI) / 180
    const h =
      Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
    return round3(2 * R * Math.asin(Math.min(1, Math.sqrt(h))))
  }

  gpsDistanceKm(points: GpsPoint[]): { distanceKm: number; pointsUsed: number } {
    const valid = points
      .filter(
        (p) =>
          Number.isFinite(p.latitude) &&
          Number.isFinite(p.longitude) &&
          Math.abs(p.latitude) <= 90 &&
          Math.abs(p.longitude) <= 180 &&
          (p.accuracyMeters === null ||
            p.accuracyMeters === undefined ||
            p.accuracyMeters <= 100)
      )
      .map((p) => ({
        ...p,
        ts: p.recordedAt ? new Date(p.recordedAt as never).getTime() : 0,
      }))
      .sort((a, b) => a.ts - b.ts)

    let distance = 0
    let used = 0
    let prev: (typeof valid)[number] | null = null
    for (const point of valid) {
      if (!prev) {
        prev = point
        used++
        continue
      }
      const segment = this.haversineKm(prev, point)
      if (segment < 0.005) continue // duplicado / jitter
      const dtHours = prev.ts && point.ts ? (point.ts - prev.ts) / 3_600_000 : 0
      if (dtHours > 0 && segment / dtHours > 160) continue // salto imposible
      distance += segment
      prev = point
      used++
    }
    return { distanceKm: round3(distance), pointsUsed: used }
  }

  estimateRouteKm(
    origin: { latitude: number; longitude: number } | null,
    destination: { latitude: number; longitude: number } | null
  ): number {
    if (!origin || !destination) return 0
    return round3(this.haversineKm(origin, destination) * ROUTE_DETOUR_FACTOR)
  }

  /** Distancia del delivery: GPS filtrado si alcanza, si no estimación. */
  deliveryDistanceKm(input: {
    points: GpsPoint[]
    origin: { latitude: number; longitude: number } | null
    destination: { latitude: number; longitude: number } | null
  }): { distanceKm: number; source: 'gps' | 'estimate' | 'none' } {
    const gps = this.gpsDistanceKm(input.points)
    if (gps.distanceKm >= 0.1) return { distanceKm: gps.distanceKm, source: 'gps' }
    const estimate = this.estimateRouteKm(input.origin, input.destination)
    if (estimate > 0) return { distanceKm: estimate, source: 'estimate' }
    return { distanceKm: 0, source: 'none' }
  }
}

export default new FuelEstimator()
