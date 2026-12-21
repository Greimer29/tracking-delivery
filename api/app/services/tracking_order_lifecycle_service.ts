import DriverShift from '#models/driver_shift'
import TrackingOrder from '#models/tracking_order'
import type User from '#models/user'
import Vehicle, { VEHICLE_STATUSES } from '#models/vehicle'
import trackingOrderCompletionService from '#services/tracking_order_completion_service'
import {
  claimTrackingOrderValidator,
} from '#validators/tracking_orders'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

async function emitOrderSyncedFullSnapshot(_n: string, _m?: Record<string, unknown>) { return }

class TrackingOrderLifecycleService {
  /**
   * POST: repartidor con turno activo toma un pedido pendiente sin unidad asignada.
   */
  async claim(ctx: HttpContext) {
    const { auth, request, response } = ctx
    const user = auth.getUserOrFail() as User
    if (!user.isDriver) {
      return response.forbidden({ message: 'Solo los repartidores pueden tomar pedidos' })
    }

    const payload = await request.validateUsing(claimTrackingOrderValidator)
    const numero = payload.numeroDocumento.trim()

    // Fase 3: turno abierto con vehículo es obligatorio para claim.
    // Solo el driver reclama (admin/supervisor no operan pedidos), así
    // que la regla aplica a todo claim sin abrir brecha de rol.
    const shift = await DriverShift.query().where('userId', user.id).whereNull('endedAt').first()
    if (!shift || !shift.vehicleId) {
      return response.conflict({
        message:
          'Necesitas un turno abierto con vehículo seleccionado para tomar pedidos. Abre tu turno primero.',
      })
    }

    const order = await TrackingOrder.query().where('numeroDocumento', numero).first()
    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }
    if (order.status !== 0) {
      return response.badRequest({ message: 'Solo se pueden tomar pedidos pendientes' })
    }
    if (order.vehicleId !== null && order.vehicleId !== undefined) {
      return response.conflict({ message: 'Este pedido ya está asignado a una unidad' })
    }

    const vehicle = await Vehicle.find(shift.vehicleId)
    if (!vehicle) {
      return response.badRequest({ message: 'La unidad del turno no existe' })
    }
    if (vehicle.operationalStatus === VEHICLE_STATUSES.OUT_OF_SERVICE) {
      return response.badRequest({ message: 'Tu unidad está fuera de servicio' })
    }

    const tripInProgress = await TrackingOrder.query()
      .where('vehicleId', shift.vehicleId)
      .where('status', 1)
      .first()
    if (tripInProgress) {
      return response.conflict({
        message:
          'Tu motocarrucha ya tiene un pedido en traslado. Completa la entrega antes de tomar otro.',
      })
    }

    order.vehicleId = shift.vehicleId
    order.shiftId = shift.id
    order.status = 1
    order.transportStartedAt = DateTime.now()
    order.claimedByUserId = user.id
    await order.save()

    vehicle.operationalStatus = VEHICLE_STATUSES.EN_ROUTE
    await vehicle.save()

    await emitOrderSyncedFullSnapshot(order.numeroDocumento, {
      channel: 'driver:claim',
      claimedByUserId: user.id,
    })

    return response.ok({
      message: 'Pedido asignado a tu unidad y marcado en proceso',
      numeroDocumento: order.numeroDocumento,
      vehicleId: order.vehicleId,
      shiftId: order.shiftId,
      status: order.status,
      /** Repartidor que queda como encargado (varios pueden usar la misma MC; solo uno por pedido). */
      claimedByUserId: user.id,
      claimedBy: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
      },
    })
  }

  /**
   * POST body: { numeroDocumento } — marca el pedido como completado en MySQL y, si está habilitado, actualiza SADEV.Status en SQL Server.
   */
  async complete(ctx: HttpContext) {
    const { auth, request, response } = ctx
    const user = auth.getUserOrFail() as User
    const numeroRaw = request.input('numeroDocumento')
    const trimmed = String(numeroRaw ?? '').trim()

    if (user.isDriver) {
      const shift = await DriverShift.query().where('userId', user.id).whereNull('endedAt').first()
      if (!shift) {
        return response.forbidden({ message: 'Debes tener un turno activo' })
      }
      const order = await TrackingOrder.query().where('numeroDocumento', trimmed).first()
      if (!order) {
        return response.notFound({ message: 'Pedido no encontrado' })
      }
      if (Number(order.vehicleId) !== Number(shift.vehicleId)) {
        return response.forbidden({ message: 'Este pedido no está asignado a tu unidad' })
      }
      if (order.status !== 1) {
        return response.badRequest({ message: 'Solo se puede completar un pedido en proceso' })
      }
    }

    const result = await trackingOrderCompletionService.completeByNumeroDocumento(numeroRaw)

    if (!result.success) {
      if (result.code === 'not_found') {
        return response.notFound({ message: result.message })
      }
      if (result.code === 'invalid') {
        return response.badRequest({ message: result.message })
      }
      if (result.code === 'corporate_no_row') {
        return response.unprocessableEntity({ message: result.message })
      }
      return response.badGateway({ message: result.message })
    }

    const message = result.alreadyCompleted
      ? 'El pedido ya estaba completado en tracking; SADEV se reintentó si aplica.'
      : 'Pedido completado en tracking y estado actualizado en SADEV cuando corresponde.'

    const order = await TrackingOrder.query().where('numeroDocumento', trimmed).first()
    if (order) {
      await emitOrderSyncedFullSnapshot(order.numeroDocumento, {
        channel: 'driver:complete',
        completedByUserId: user.id,
      })
    }

    return response.ok({
      message,
      alreadyCompleted: result.alreadyCompleted,
      corporateRowsAffected: result.corporateRowsAffected,
    })
  }

}

export default new TrackingOrderLifecycleService()
