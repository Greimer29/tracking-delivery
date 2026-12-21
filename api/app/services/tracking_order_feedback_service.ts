import TrackingOrder from '#models/tracking_order'
import TrackingOrderObservation from '#models/tracking_order_observation'
import type User from '#models/user'
import {
  storeTransportObservationValidator,
  updateTransportReactionValidator,
} from '#validators/tracking_orders'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

async function emitOrderSyncedFullSnapshot(_n: string, _m?: Record<string, unknown>) { return }

class TrackingOrderFeedbackService {
  /**
   * PATCH: solo administrador — reacción al traslado (o null para quitarla).
   */
  async updateTransportReaction(ctx: HttpContext) {
    const { auth, request, response } = ctx
    const user = auth.getUserOrFail() as User
    if (!user.canAssignTransportReaction) {
      return response.forbidden({
        message: 'Solo un administrador puede asignar o quitar reacciones al traslado',
      })
    }

    const payload = await request.validateUsing(updateTransportReactionValidator)
    const numero = payload.numeroDocumento.trim()

    const order = await TrackingOrder.query().where('numeroDocumento', numero).first()
    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }

    order.adminReaction = payload.reaction
    order.adminFeedbackAt = DateTime.now()
    await order.save()

    await emitOrderSyncedFullSnapshot(order.numeroDocumento, {
      channel: 'admin:update-transport-reaction',
      triggeredByUserId: user.id,
    })

    return response.ok({
      message: 'Reacción actualizada',
      numeroDocumento: order.numeroDocumento,
      adminReaction: order.adminReaction,
      adminFeedbackAt: order.adminFeedbackAt?.toISO() ?? null,
    })
  }

  /**
   * GET: observaciones del traslado (admin / supervisor).
   */
  async listTransportObservations(ctx: HttpContext) {
    const { auth, params, response } = ctx
    const user = auth.getUserOrFail() as User
    if (!user.canManageTransportFeedback) {
      return response.forbidden({
        message: 'Solo administradores o supervisores pueden ver las observaciones del traslado',
      })
    }

    const numero = decodeURIComponent(String(params.numeroDocumento ?? '').trim())
    const order = await TrackingOrder.query().where('numeroDocumento', numero).first()
    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }

    const rows = await TrackingOrderObservation.query()
      .where('trackingOrderId', order.id)
      .preload('user')
      .orderBy('createdAt', 'desc')

    return response.ok({
      numeroDocumento: order.numeroDocumento,
      observations: rows.map((o) => ({
        id: o.id,
        body: o.body,
        createdAt: o.createdAt.toISO(),
        author: o.user
          ? {
              fullName: o.user.fullName,
              email: o.user.email,
              initials: o.user.initials,
            }
          : null,
      })),
    })
  }

  /**
   * POST: nueva observación de traslado (admin / supervisor).
   */
  async storeTransportObservation(ctx: HttpContext) {
    const { auth, request, params, response } = ctx
    const user = auth.getUserOrFail() as User
    if (!user.canManageTransportFeedback) {
      return response.forbidden({
        message: 'Solo administradores o supervisores pueden añadir observaciones del traslado',
      })
    }

    const numero = decodeURIComponent(String(params.numeroDocumento ?? '').trim())
    const order = await TrackingOrder.query().where('numeroDocumento', numero).first()
    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }

    const payload = await request.validateUsing(storeTransportObservationValidator)
    const created = await TrackingOrderObservation.create({
      trackingOrderId: order.id,
      userId: user.id,
      body: payload.body,
    })
    await created.load('user')

    await emitOrderSyncedFullSnapshot(order.numeroDocumento, {
      channel: 'admin:store-transport-observation',
      triggeredByUserId: user.id,
      observationId: created.id,
    })

    return response.created({
      observation: {
        id: created.id,
        body: created.body,
        createdAt: created.createdAt.toISO(),
        author: created.user
          ? {
              fullName: created.user.fullName,
              email: created.user.email,
              initials: created.user.initials,
            }
          : null,
      },
    })
  }

  /**
   * DELETE: observación por id (admin / supervisor).
   */
  async destroyTransportObservation(ctx: HttpContext) {
    const { auth, params, response } = ctx
    const user = auth.getUserOrFail() as User
    if (!user.canManageTransportFeedback) {
      return response.forbidden({
        message: 'Solo administradores o supervisores pueden eliminar observaciones del traslado',
      })
    }

    const id = Number(params.id)
    if (!Number.isFinite(id) || id <= 0) {
      return response.badRequest({ message: 'Identificador de observación inválido' })
    }

    const obs = await TrackingOrderObservation.find(id)
    if (!obs) {
      return response.notFound({ message: 'Observación no encontrada' })
    }

    const parentOrder = await TrackingOrder.find(obs.trackingOrderId)
    await obs.delete()

    if (parentOrder) {
      await emitOrderSyncedFullSnapshot(parentOrder.numeroDocumento, {
        channel: 'admin:destroy-transport-observation',
        triggeredByUserId: user.id,
        observationId: id,
      })
    }
    return response.ok({ message: 'Observación eliminada', id })
  }

}

export default new TrackingOrderFeedbackService()
