/**
 * Rate limiter de ventana fija en memoria.
 *
 * Pensado para una sola instancia de API (estado actual de LoboGo).
 * Si la API escala a varias instancias, mover el store a Redis o
 * equivalente: con memoria local cada instancia contaría por separado.
 */
export type RateLimitResult = {
  allowed: boolean
  limit: number
  remaining: number
  resetAtMs: number
  retryAfterSeconds: number
}

type Bucket = { count: number; resetAtMs: number }

export class RateLimiterService {
  #buckets = new Map<string, Bucket>()

  hit(key: string, limit: number, windowMs: number, nowMs: number = Date.now()): RateLimitResult {
    const safeLimit = Math.max(1, Math.floor(limit))
    const safeWindow = Math.max(1_000, Math.floor(windowMs))
    let bucket = this.#buckets.get(key)
    if (!bucket || bucket.resetAtMs <= nowMs) {
      bucket = { count: 0, resetAtMs: nowMs + safeWindow }
      this.#buckets.set(key, bucket)
    }
    bucket.count += 1
    const allowed = bucket.count <= safeLimit
    return {
      allowed,
      limit: safeLimit,
      remaining: Math.max(0, safeLimit - bucket.count),
      resetAtMs: bucket.resetAtMs,
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((bucket.resetAtMs - nowMs) / 1000)),
    }
  }

  /** Limpia buckets vencidos (evita crecimiento sin límite del Map). */
  prune(nowMs: number = Date.now()) {
    for (const [key, bucket] of this.#buckets) {
      if (bucket.resetAtMs <= nowMs) this.#buckets.delete(key)
    }
  }

  reset() {
    this.#buckets.clear()
  }
}

export default new RateLimiterService()
