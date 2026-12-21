import env from '#start/env'

/**
 * RoutingService (Fase 5): ruta óptima por calles con proveedores
 * intercambiables y fallback degradado seguro.
 *
 * - ROUTING_PROVIDER=ors  -> OpenRouteService (driving-car), ORS_API_KEY
 *   SOLO en servidor; sin clave se degrada, nunca se rompe.
 * - ROUTING_PROVIDER=osrm -> OSRM (OSRM_BASE_URL), sin API key.
 * - Cualquier fallo/timeout/respuesta inválida -> línea directa
 *   origen->destino con degraded:true, distancia haversine x1.3 (factor
 *   de rodeo urbano, mismo criterio que FuelEstimator) y ETA a velocidad
 *   media configurable (ROUTING_FALLBACK_SPEED_KMH, default 25 km/h).
 *   Nunca lanza por culpa del proveedor: el mapa siempre dibuja algo.
 *
 * Caché en memoria por pedido + recálculo inteligente (protege la cuota
 * gratuita de ORS, 2.000 req/día): se reutiliza la ruta vigente si el
 * repartidor sigue a <=50 m de la polilínea; se recalcula si se desvía
 * >50 m, o si pasaron >=30 s y se movió >=25 m desde el origen de la
 * ruta cacheada. TTL de caché ROUTING_CACHE_TTL_MS (default 5 min).
 */
export interface Coord {
  latitude: number
  longitude: number
}

export interface RouteResult {
  geometry: { type: 'LineString'; coordinates: [number, number][] }
  distanceMeters: number
  durationSeconds: number
  provider: 'ors' | 'osrm' | 'degraded'
  degraded: boolean
  updatedAt: string
  origin: Coord
  destination: Coord
  cached: boolean
}

export type RoutingFetcher = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

export interface RoutingOptions {
  provider?: string
  orsApiKey?: string | null
  osrmBaseUrl?: string
  timeoutMs?: number
  cacheTtlMs?: number
  fallbackSpeedKmh?: number
  fetcher?: RoutingFetcher
  now?: () => number
}

export const DEVIATION_THRESHOLD_METERS = 50
export const RECALC_MIN_INTERVAL_MS = 30_000
export const RECALC_MIN_MOVEMENT_METERS = 25
const DETOUR_FACTOR = 1.3

const round1 = (n: number) => Math.round(n * 10) / 10

export function haversineMeters(a: Coord, b: Coord): number {
  const R = 6_371_000
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180
  const dLng = ((b.longitude - a.longitude) * Math.PI) / 180
  const lat1 = (a.latitude * Math.PI) / 180
  const lat2 = (b.latitude * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Distancia punto-segmento en metros (proyección local equirectangular). */
export function distanceToSegmentMeters(p: Coord, a: Coord, b: Coord): number {
  const kx = 111_320 * Math.cos((p.latitude * Math.PI) / 180)
  const ky = 110_540
  const px = p.longitude * kx
  const py = p.latitude * ky
  const ax = a.longitude * kx
  const ay = a.latitude * ky
  const bx = b.longitude * kx
  const by = b.latitude * ky
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  const cx = ax + t * dx
  const cy = ay + t * dy
  return Math.hypot(px - cx, py - cy)
}

export function distanceToPolylineMeters(p: Coord, coordinates: [number, number][]): number {
  if (!coordinates.length) return Number.POSITIVE_INFINITY
  const toCoord = (c: [number, number]): Coord => ({ longitude: c[0], latitude: c[1] })
  if (coordinates.length === 1) return haversineMeters(p, toCoord(coordinates[0]))
  let min = Number.POSITIVE_INFINITY
  for (let i = 0; i < coordinates.length - 1; i++) {
    min = Math.min(min, distanceToSegmentMeters(p, toCoord(coordinates[i]), toCoord(coordinates[i + 1])))
  }
  return min
}

interface CacheEntry {
  result: RouteResult
  origin: Coord
  destination: Coord
  computedAtMs: number
}

export class RoutingService {
  #cache = new Map<string, CacheEntry>()
  #options: RoutingOptions

  constructor(options: RoutingOptions = {}) {
    this.#options = options
  }

  #provider(): 'ors' | 'osrm' {
    const raw = (this.#options.provider ?? env.get('ROUTING_PROVIDER') ?? 'ors').toLowerCase()
    return raw === 'osrm' ? 'osrm' : 'ors'
  }

  #now(): number {
    return this.#options.now ? this.#options.now() : Date.now()
  }

  #fetcher(): RoutingFetcher {
    if (this.#options.fetcher) return this.#options.fetcher
    return (url, init) => fetch(url, init) as ReturnType<RoutingFetcher>
  }

  resetCache() {
    this.#cache.clear()
  }

  /** Ruta para un pedido, con caché y recálculo inteligente. */
  async routeForOrder(orderKey: string, origin: Coord, destination: Coord): Promise<RouteResult> {
    const now = this.#now()
    const ttl = this.#options.cacheTtlMs ?? env.get('ROUTING_CACHE_TTL_MS') ?? 300_000
    // Poda de entradas vencidas (el Map no crece sin límite).
    for (const [key, entry] of this.#cache) {
      if (now - entry.computedAtMs > ttl) this.#cache.delete(key)
    }

    const cached = this.#cache.get(orderKey)
    if (cached && haversineMeters(cached.destination, destination) < 1) {
      const ageMs = now - cached.computedAtMs
      const deviation = distanceToPolylineMeters(origin, cached.result.geometry.coordinates)
      const moved = haversineMeters(origin, cached.origin)
      const mustRecalc =
        deviation > DEVIATION_THRESHOLD_METERS ||
        (ageMs >= RECALC_MIN_INTERVAL_MS && moved >= RECALC_MIN_MOVEMENT_METERS)
      if (!mustRecalc) {
        return { ...cached.result, origin, cached: true }
      }
    }

    const result = await this.computeRoute(origin, destination)
    this.#cache.set(orderKey, { result, origin, destination, computedAtMs: now })
    return result
  }

  /** Calcula sin caché (proveedor externo o degradado). Nunca lanza. */
  async computeRoute(origin: Coord, destination: Coord): Promise<RouteResult> {
    try {
      const provider = this.#provider()
      if (provider === 'ors') {
        const apiKey = this.#options.orsApiKey ?? env.get('ORS_API_KEY')
        if (!apiKey) return this.#degraded(origin, destination)
        return await this.#ors(origin, destination, apiKey)
      }
      return await this.#osrm(origin, destination)
    } catch {
      return this.#degraded(origin, destination)
    }
  }

  #degraded(origin: Coord, destination: Coord): RouteResult {
    const straight = haversineMeters(origin, destination)
    const distanceMeters = round1(straight * DETOUR_FACTOR)
    const speedKmh =
      this.#options.fallbackSpeedKmh ?? env.get('ROUTING_FALLBACK_SPEED_KMH') ?? 25
    const speedMps = Math.max(1, speedKmh) / 3.6
    return {
      geometry: {
        type: 'LineString',
        coordinates: [
          [origin.longitude, origin.latitude],
          [destination.longitude, destination.latitude],
        ],
      },
      distanceMeters,
      durationSeconds: Math.round(distanceMeters / speedMps),
      provider: 'degraded',
      degraded: true,
      updatedAt: new Date(this.#now()).toISOString(),
      origin,
      destination,
      cached: false,
    }
  }

  async #fetchJson(
    url: string,
    init: { method: string; headers: Record<string, string>; body?: string }
  ): Promise<unknown> {
    const timeoutMs = this.#options.timeoutMs ?? env.get('ROUTING_TIMEOUT_MS') ?? 5_000
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await this.#fetcher()(url, { ...init, signal: controller.signal })
      if (!res.ok) throw new Error(`routing provider HTTP ${res.status}`)
      return await res.json()
    } finally {
      clearTimeout(timer)
    }
  }

  async #ors(origin: Coord, destination: Coord, apiKey: string): Promise<RouteResult> {
    const data = (await this.#fetchJson(
      'https://api.openrouteservice.org/v2/directions/driving-car/geojson',
      {
        method: 'POST',
        headers: { Authorization: apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          coordinates: [
            [origin.longitude, origin.latitude],
            [destination.longitude, destination.latitude],
          ],
        }),
      }
    )) as {
      features?: {
        geometry?: { type?: string; coordinates?: [number, number][] }
        properties?: { summary?: { distance?: number; duration?: number } }
      }[]
    }
    const feature = data.features?.[0]
    const coordinates = feature?.geometry?.coordinates
    const summary = feature?.properties?.summary
    if (!coordinates?.length || !Number.isFinite(summary?.distance)) {
      throw new Error('ORS response inválida')
    }
    return {
      geometry: { type: 'LineString', coordinates },
      distanceMeters: round1(Number(summary!.distance)),
      durationSeconds: Math.round(Number(summary!.duration ?? 0)),
      provider: 'ors',
      degraded: false,
      updatedAt: new Date(this.#now()).toISOString(),
      origin,
      destination,
      cached: false,
    }
  }

  async #osrm(origin: Coord, destination: Coord): Promise<RouteResult> {
    const base = (
      this.#options.osrmBaseUrl ??
      env.get('OSRM_BASE_URL') ??
      'https://router.project-osrm.org'
    ).replace(/\/$/, '')
    const coords = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`
    const data = (await this.#fetchJson(
      `${base}/route/v1/driving/${coords}?overview=full&geometries=geojson`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    )) as {
      code?: string
      routes?: {
        geometry?: { type?: string; coordinates?: [number, number][] }
        distance?: number
        duration?: number
      }[]
    }
    const route = data.routes?.[0]
    if (data.code !== 'Ok' || !route?.geometry?.coordinates?.length || !Number.isFinite(route.distance)) {
      throw new Error('OSRM response inválida')
    }
    return {
      geometry: { type: 'LineString', coordinates: route.geometry.coordinates },
      distanceMeters: round1(Number(route.distance)),
      durationSeconds: Math.round(Number(route.duration ?? 0)),
      provider: 'osrm',
      degraded: false,
      updatedAt: new Date(this.#now()).toISOString(),
      origin,
      destination,
      cached: false,
    }
  }
}

export default new RoutingService()
