import manualTrackingOrderService, {
  ManualOrderError,
} from '#services/manual_tracking_order_service'
import trackingOrderQueryService from '#services/tracking_order_query_service'
import { createManualTrackingOrderValidator } from '#validators/tracking_orders'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Gestión/consulta de pedidos (Fase 2: controlador delgado,
 * la lógica vive en tracking_order_query_service).
 */
export default class TrackingOrdersController {
  async index(ctx: HttpContext) {
    return trackingOrderQueryService.index(ctx)
  }

  /** POST /tracking/pedidos — creación manual standalone (admin/supervisor). */
  async store({ request, response }: HttpContext) {
    const payload = await request.validateUsing(createManualTrackingOrderValidator)
    try {
      const order = await manualTrackingOrderService.create(payload)
      return response.created({
        message: 'Pedido manual creado',
        data: order.serialize(),
      })
    } catch (error) {
      if (error instanceof ManualOrderError) {
        return error.code === 'conflict'
          ? response.conflict({ message: error.message })
          : response.badRequest({ message: error.message })
      }
      throw error
    }
  }

  async dashboard(ctx: HttpContext) {
    return trackingOrderQueryService.dashboard(ctx)
  }
}
