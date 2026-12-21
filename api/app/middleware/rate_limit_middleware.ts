import rateLimiterService from '#services/rate_limiter_service'
import env from '#start/env'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * Rate limiting por IP para endpoints públicos.
 * Configurable por env:
 *   PUBLIC_RATE_LIMIT_MAX        (default 60)
 *   PUBLIC_RATE_LIMIT_WINDOW_MS  (default 60000)
 * Responde 429 con Retry-After y headers X-RateLimit-*.
 */
export default class RateLimitMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const limit = env.get('PUBLIC_RATE_LIMIT_MAX') ?? 60
    const windowMs = env.get('PUBLIC_RATE_LIMIT_WINDOW_MS') ?? 60_000
    const ip = ctx.request.ip()
    const routeKey = ctx.route?.pattern ?? ctx.request.url()
    const result = rateLimiterService.hit(`${routeKey}:${ip}`, limit, windowMs)

    ctx.response.header('X-RateLimit-Limit', String(result.limit))
    ctx.response.header('X-RateLimit-Remaining', String(result.remaining))
    ctx.response.header('X-RateLimit-Reset', String(Math.ceil(result.resetAtMs / 1000)))

    if (!result.allowed) {
      ctx.response.header('Retry-After', String(result.retryAfterSeconds))
      return ctx.response.status(429).send({
        message: 'Demasiadas solicitudes, intenta de nuevo en unos segundos',
      })
    }
    return next()
  }
}
