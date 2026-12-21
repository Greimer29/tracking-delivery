const EARTH_RADIUS_METERS = 6371000

function toRad(deg) {
  return (deg * Math.PI) / 180
}

function toFiniteNumber(value, fallback = null) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function toPoint(point) {
  if (!point || typeof point !== 'object') return null
  const lat = toFiniteNumber(point.lat, null)
  const lng = toFiniteNumber(point.lng, null)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat, lng }
}

function resolvePointTimestampMs(point, fallbackMs) {
  if (!point || typeof point !== 'object') return fallbackMs
  const directTs = toFiniteNumber(point.timestampMs, null)
  if (Number.isFinite(directTs)) return directTs
  const parsed =
    Date.parse(String(point.recordedAt ?? '')) ||
    Date.parse(String(point.timestamp ?? '')) ||
    Date.parse(String(point.time ?? ''))
  if (Number.isFinite(parsed) && parsed > 0) return parsed
  return fallbackMs
}

export function distanceMeters(a, b) {
  const p1 = toPoint(a)
  const p2 = toPoint(b)
  if (!p1 || !p2) return Infinity
  const dLat = toRad(p2.lat - p1.lat)
  const dLng = toRad(p2.lng - p1.lng)
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(p1.lat)) * Math.cos(toRad(p2.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return EARTH_RADIUS_METERS * (2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s)))
}

export function haversineKm(a, b) {
  return distanceMeters(a, b) / 1000
}

export function shouldAcceptGpsPoint(previousPoint, nextPoint, options = {}) {
  const nowMs = Date.now()
  const prev = previousPoint
  const next = nextPoint
  if (!next) return false
  if (!prev) return true

  const maxAccuracyMeters = Math.max(10, Number(options.maxAccuracyMeters ?? 40))
  const baseMinDistanceMeters = Math.max(4, Number(options.baseMinDistanceMeters ?? 12))
  const movingMinDistanceMeters = Math.max(4, Number(options.movingMinDistanceMeters ?? 10))
  const stationaryMinDistanceMeters = Math.max(8, Number(options.stationaryMinDistanceMeters ?? 20))
  const movingMinIntervalMs = Math.max(1000, Number(options.movingMinIntervalMs ?? 5000))
  const stationaryMinIntervalMs = Math.max(5000, Number(options.stationaryMinIntervalMs ?? 15000))
  const stationarySpeedMps = Math.max(0.1, Number(options.stationarySpeedMps ?? 0.5))
  const accuracyDistanceFactor = Math.max(0.1, Number(options.accuracyDistanceFactor ?? 0.6))

  const accuracyMeters = toFiniteNumber(next.accuracyMeters ?? next.accuracy, null)
  if (accuracyMeters != null && accuracyMeters > maxAccuracyMeters) return false

  const distance = distanceMeters(prev, next)
  const prevTs = resolvePointTimestampMs(prev, nowMs - movingMinIntervalMs)
  const nextTs = resolvePointTimestampMs(next, nowMs)
  const elapsedMs = Math.max(0, nextTs - prevTs)
  const rawSpeed = next.speedMps ?? next.speed
  const speedMps = toFiniteNumber(rawSpeed, null)
  // Si el proveedor no reporta velocidad, no forzar modo "quieto".
  const isStationary = speedMps != null ? speedMps <= stationarySpeedMps : false
  const adaptiveDistance = Math.max(baseMinDistanceMeters, (accuracyMeters ?? 0) * accuracyDistanceFactor)

  if (isStationary) {
    const requiredDistance = Math.max(stationaryMinDistanceMeters, adaptiveDistance)
    return elapsedMs >= stationaryMinIntervalMs && distance >= requiredDistance
  }

  if (distance >= Math.max(movingMinDistanceMeters, adaptiveDistance)) return true
  if (elapsedMs < movingMinIntervalMs) return false
  return distance >= adaptiveDistance
}

export function filterTimelinePoints(points, options = {}) {
  if (!Array.isArray(points) || points.length === 0) return []
  const out = []
  for (const point of points) {
    if (!point) continue
    const last = out[out.length - 1]
    if (!last || shouldAcceptGpsPoint(last, point, options)) {
      out.push(point)
    }
  }
  return out
}

export function projectPointOnPolyline(points, point) {
  if (!Array.isArray(points) || points.length < 2 || !point) return null
  let totalKm = 0
  let bestDistanceSq = Number.POSITIVE_INFINITY
  let bestTravelledKm = 0
  let bestProjected = null
  let bestSegmentIndex = 0

  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]
    const b = points[i]
    const abx = b.lng - a.lng
    const aby = b.lat - a.lat
    const apx = point.lng - a.lng
    const apy = point.lat - a.lat
    const abLenSq = abx * abx + aby * aby
    const tRaw = abLenSq > 0 ? (apx * abx + apy * aby) / abLenSq : 0
    const t = Math.max(0, Math.min(1, tRaw))
    const projected = {
      lat: a.lat + aby * t,
      lng: a.lng + abx * t,
    }
    const distanceSq = (point.lat - projected.lat) ** 2 + (point.lng - projected.lng) ** 2
    const segmentKm = haversineKm(a, b)
    if (distanceSq < bestDistanceSq) {
      bestDistanceSq = distanceSq
      bestTravelledKm = totalKm + segmentKm * t
      bestProjected = projected
      bestSegmentIndex = i - 1
    }
    totalKm += segmentKm
  }

  if (!bestProjected || totalKm <= 0) return null
  const travelledKm = Math.max(0, Math.min(totalKm, bestTravelledKm))
  const remainingKm = Math.max(0, totalKm - travelledKm)
  const progressPct = Math.max(0, Math.min(100, (travelledKm / totalKm) * 100))

  return {
    projected: bestProjected,
    segmentIndex: bestSegmentIndex,
    travelledKm,
    remainingKm,
    totalKm,
    progressPct,
    distanceToPathMeters: distanceMeters(point, bestProjected),
  }
}

export function splitRouteByProgress(points, travelledKm) {
  if (!Array.isArray(points) || points.length < 2) {
    return { donePath: [], pendingPath: Array.isArray(points) ? points : [] }
  }
  let targetKm = Number.isFinite(Number(travelledKm)) ? Number(travelledKm) : 0
  targetKm = Math.max(0, targetKm)
  if (targetKm === 0) {
    return { donePath: [points[0]], pendingPath: points }
  }

  const donePath = [points[0]]
  let consumedKm = 0
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]
    const b = points[i]
    const segKm = haversineKm(a, b)
    const nextConsumedKm = consumedKm + segKm
    if (nextConsumedKm < targetKm) {
      donePath.push(b)
      consumedKm = nextConsumedKm
      continue
    }
    if (segKm <= 0) {
      donePath.push(b)
      const pendingPath = [b, ...points.slice(i + 1)]
      return { donePath, pendingPath }
    }
    const remainKm = Math.max(0, targetKm - consumedKm)
    const t = Math.max(0, Math.min(1, remainKm / segKm))
    const splitPoint = {
      lat: a.lat + (b.lat - a.lat) * t,
      lng: a.lng + (b.lng - a.lng) * t,
    }
    donePath.push(splitPoint)
    const pendingPath = [splitPoint, ...points.slice(i)]
    return { donePath, pendingPath }
  }
  return { donePath: points, pendingPath: [points[points.length - 1]] }
}
