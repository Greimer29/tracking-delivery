import erpConfigService, { ErpConfigError } from '#services/erp_config_service'
import { updateErpConfigValidator } from '#validators/tracking_orders'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Configurar ERP (Fase 2): solo admin (auth + role en rutas).
 * GET nunca devuelve contraseña direct ni hash de clave bridge.
 */
export default class AdminErpConfigController {
  async show({ response }: HttpContext) {
    return response.ok({ data: await erpConfigService.serialize() })
  }

  async update({ request, response }: HttpContext) {
    const payload = await request.validateUsing(updateErpConfigValidator)
    try {
      await erpConfigService.update(payload)
    } catch (error) {
      if (error instanceof ErpConfigError) {
        return response.unprocessableEntity({ message: error.message })
      }
      throw error
    }
    return response.ok({
      message: 'Configuración ERP actualizada',
      data: await erpConfigService.serialize(),
    })
  }

  async rotateBridgeKey({ response }: HttpContext) {
    const result = await erpConfigService.rotateBridgeKey()
    return response.ok({
      message:
        'Clave bridge rotada. Guárdala ahora: no se vuelve a mostrar y la anterior ya no sirve.',
      bridgeKey: result.bridgeKey,
      rotatedAt: result.rotatedAt,
      data: await erpConfigService.serialize(),
    })
  }

  async testConnection({ response }: HttpContext) {
    const result = await erpConfigService.testConnection()
    return response.ok({ data: result })
  }
}
