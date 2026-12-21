import type User from '#models/user'
import trackingOrderSyncService from '#services/tracking_order_sync_service'
import { parseCorporateStatusesCsv } from '#services/sadev_service'
import type { HttpContext } from '@adonisjs/core/http'

class TrackingOrderErpIngestionService {
  // (guard standalone en sync)
  /**
   * POST: sincroniza desde SQL Server hacia MySQL tracking.
   */
  async sync(ctx: HttpContext) {
    const { auth, request, response } = ctx
    const user = auth.getUserOrFail() as User
    if (!user.isAdmin) {
      return response.forbidden({
        message: 'Solo administradores pueden sincronizar desde corporativo',
      })
    }

    const { default: erpConfigService } = await import('#services/erp_config_service')
    if ((await erpConfigService.mode()) === 'standalone') {
      return response.conflict({
        message:
          'Modo standalone: no hay ERP configurado. Crea pedidos manuales o configura el ERP en Configurar ERP.',
      })
    }

    const limitParam = Number(request.input('limit', 100))
    const limit = Number.isNaN(limitParam) ? 100 : Math.max(1, Math.min(limitParam, 500))

    const rawStatuses = request.input('corporateStatuses')
    let corporateStatuses = parseCorporateStatusesCsv(
      typeof rawStatuses === 'string' ? rawStatuses : undefined
    )
    /** Sin parámetro: solo pendientes corporativos (LOBO Status 0), para no re-leer pedidos ya handoff. */
    if (corporateStatuses === undefined) {
      corporateStatuses = [0]
    }

    const result = await trackingOrderSyncService.syncFromCorporate({
      numeroD: request.input('numeroD'),
      codEsta: request.input('codEsta'),
      tipofac: request.input('tipofac'),
      limit,
      corporateStatuses,
    })

    const { synced, unchanged, sourceCount } = result
    const allUpToDate = sourceCount > 0 && synced === 0 && unchanged === sourceCount

    let message: string
    if (sourceCount === 0) {
      message =
        'No hay pedidos en corporativo (SaDev) con el límite y filtros actuales; nada que sincronizar.'
    } else if (allUpToDate) {
      message = 'Todo está al día: MySQL ya coincide con SQL Server para estos pedidos.'
    } else if (synced > 0 && unchanged > 0) {
      message = `Sincronizado: ${synced} pedido(s) actualizado(s), ${unchanged} sin cambios.`
    } else if (synced > 0) {
      message = `Sincronizado: ${synced} pedido(s) guardados o actualizados en MySQL.`
    } else {
      message = 'Sincronización completada.'
    }

    return response.ok({
      message,
      synced,
      unchanged,
      sourceCount,
      allUpToDate,
    })
  }

}

export default new TrackingOrderErpIngestionService()
