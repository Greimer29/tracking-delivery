import TrackingOrder from '#models/tracking_order'
import publicTokenService, { PublicTokenError } from '#services/public_token_service'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Gestión del enlace público de un pedido (Fase 1).
 * Solo admin/supervisor (middleware de rol en rutas): son quienes operan
 * el panel y comparten el enlace con el cliente final.
 * Emitir uno nuevo revoca el anterior: un solo enlace vigente por pedido.
 */
export default class PublicTokensController {
  async store({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const numero = decodeURIComponent(String(params.numeroDocumento ?? '').trim())
    const order = await TrackingOrder.query().where('numeroDocumento', numero).first()
    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }
    try {
      const { token, record } = await publicTokenService.issue(order, user.id)
      return response.created({
        message: 'Enlace público emitido (el anterior, si existía, quedó revocado)',
        token,
        path: `/api/v1/public/track/${token}`,
        expiresAt: record.expiresAt.toISO(),
        tokenVersion: record.tokenVersion,
      })
    } catch (error) {
      if (error instanceof PublicTokenError) {
        return response.unprocessableEntity({ message: error.message })
      }
      throw error
    }
  }

  /** Metadatos del token activo. Nunca re-expone el token completo. */
  async show({ params, response }: HttpContext) {
    const numero = decodeURIComponent(String(params.numeroDocumento ?? '').trim())
    const order = await TrackingOrder.query().where('numeroDocumento', numero).first()
    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }
    const active = await publicTokenService.activeForOrder(order.id)
    if (!active) {
      return response.ok({ active: false, token: null })
    }
    return response.ok({
      active: true,
      token: {
        id: active.id,
        tokenVersion: active.tokenVersion,
        expiresAt: active.expiresAt.toISO(),
        createdAt: active.createdAt.toISO(),
        createdByUserId: active.createdByUserId,
      },
    })
  }

  async destroy({ params, response }: HttpContext) {
    const numero = decodeURIComponent(String(params.numeroDocumento ?? '').trim())
    const order = await TrackingOrder.query().where('numeroDocumento', numero).first()
    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }
    const revoked = await publicTokenService.revokeForOrder(order.id)
    return response.ok({ message: 'Enlace público revocado', revoked })
  }
}
