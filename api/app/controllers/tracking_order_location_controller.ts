import trackingOrderDestinationService from '#services/tracking_order_destination_service'
import trackingOrderLocationService from '#services/tracking_order_location_service'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Tracking/ubicación/timeline y destino del pedido.
 * Lógica en tracking_order_location_service y
 * tracking_order_destination_service.
 */
export default class TrackingOrderLocationController {
  async publishLocation(ctx: HttpContext) {
    return trackingOrderLocationService.publishLocation(ctx)
  }

  async liveLocation(ctx: HttpContext) {
    return trackingOrderLocationService.liveLocation(ctx)
  }

  async previewDestination(ctx: HttpContext) {
    return trackingOrderDestinationService.previewDestination(ctx)
  }

  async updateDestination(ctx: HttpContext) {
    return trackingOrderDestinationService.updateDestination(ctx)
  }
}
