import trackingOrderQueryService from '#services/tracking_order_query_service'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Gestión/consulta de pedidos (Fase 2: controlador delgado,
 * la lógica vive en tracking_order_query_service).
 */
export default class TrackingOrdersController {
  async index(ctx: HttpContext) {
    return trackingOrderQueryService.index(ctx)
  }

  async dashboard(ctx: HttpContext) {
    return trackingOrderQueryService.dashboard(ctx)
  }
}
