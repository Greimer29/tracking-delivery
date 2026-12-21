import trackingOrderErpIngestionService from '#services/tracking_order_erp_ingestion_service'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Ingesta ERP: sincronización manual desde corporativo (SQL Server).
 * En modo standalone no se usa; ver Configurar ERP (Fase 2).
 */
export default class TrackingOrderErpController {
  async sync(ctx: HttpContext) {
    return trackingOrderErpIngestionService.sync(ctx)
  }
}
