import trackingOrderFeedbackService from '#services/tracking_order_feedback_service'
import trackingOrderLifecycleService from '#services/tracking_order_lifecycle_service'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Ciclo de vida del pedido: claim, entrega y feedback de traslado
 * (reacción/observaciones). Lógica en los servicios de dominio.
 */
export default class TrackingOrderLifecycleController {
  async claim(ctx: HttpContext) {
    return trackingOrderLifecycleService.claim(ctx)
  }

  async complete(ctx: HttpContext) {
    return trackingOrderLifecycleService.complete(ctx)
  }

  async updateTransportReaction(ctx: HttpContext) {
    return trackingOrderFeedbackService.updateTransportReaction(ctx)
  }

  async listTransportObservations(ctx: HttpContext) {
    return trackingOrderFeedbackService.listTransportObservations(ctx)
  }

  async storeTransportObservation(ctx: HttpContext) {
    return trackingOrderFeedbackService.storeTransportObservation(ctx)
  }

  async destroyTransportObservation(ctx: HttpContext) {
    return trackingOrderFeedbackService.destroyTransportObservation(ctx)
  }
}
