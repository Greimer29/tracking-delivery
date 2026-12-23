import TrackingOrder from '#models/tracking_order'
import User, { APPROVAL_STATUSES } from '#models/user'
import Vehicle from '#models/vehicle'
import manualTrackingOrderService, {
  ManualOrderError,
} from '#services/manual_tracking_order_service'
import trackingOrderQueryService from '#services/tracking_order_query_service'
import trackingOrderLookupService from '#services/tracking_order_lookup_service'
import { createManualTrackingOrderValidator } from '#validators/tracking_orders'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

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

  /** GET /tracking-orders/lookup?q= — ubicar pedido por código, cliente, token/hash o enlace /track/... */
  async lookup(ctx: HttpContext) {
    return trackingOrderLookupService.lookup(ctx)
  }

  async dashboard(ctx: HttpContext) {
    return trackingOrderQueryService.dashboard(ctx)
  }

  /** GET /admin/orders/assign-options — repartidores y vehículos para filtros/reasignación. */
  async assignOptions({ response }: HttpContext) {
    const [drivers, vehicles] = await Promise.all([
      User.query()
        .where('approvalStatus', APPROVAL_STATUSES.APPROVED)
        .orderBy('fullName', 'asc')
        .select(['id', 'fullName', 'email', 'role']),
      Vehicle.query()
        .orderBy('code', 'asc')
        .select(['id', 'code', 'name', 'operationalStatus']),
    ])

    return response.ok({
      data: {
        drivers: drivers.map((u) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          role: u.role,
        })),
        vehicles: vehicles.map((v) => ({
          id: v.id,
          code: v.code,
          name: v.name,
          operationalStatus: v.operationalStatus,
        })),
      },
    })
  }

  /** PATCH /admin/orders/:id/assign — asignar o reasignar repartidor/vehículo (admin/supervisor). */
  async assign({ params, request, response }: HttpContext) {
    const rawId = decodeURIComponent(String(params.id ?? '').trim())
    const numericId = Number(rawId)
    const order =
      Number.isInteger(numericId) && numericId > 0
        ? await TrackingOrder.find(numericId)
        : await TrackingOrder.query().where('numeroDocumento', rawId).first()

    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }

    const body = request.only(['driverId', 'vehicleId'])
    const hasDriver = Object.prototype.hasOwnProperty.call(body, 'driverId')
    const hasVehicle = Object.prototype.hasOwnProperty.call(body, 'vehicleId')

    if (!hasDriver && !hasVehicle) {
      return response.badRequest({ message: 'Debes indicar driverId o vehicleId para reasignar' })
    }

    if (hasDriver) {
      if (body.driverId === null || body.driverId === '' || body.driverId === undefined) {
        order.claimedByUserId = null
        if (Number(order.status) === 1) {
          order.status = 0
        }
      } else {
        const driverId = Number(body.driverId)
        if (!Number.isInteger(driverId) || driverId < 1) {
          return response.unprocessableEntity({ message: 'driverId inválido' })
        }
        const driver = await User.find(driverId)
        if (!driver) {
          return response.notFound({ message: 'Repartidor no encontrado' })
        }
        order.claimedByUserId = driver.id
        if (Number(order.status) === 0) {
          order.status = 1
          order.transportStartedAt = order.transportStartedAt ?? DateTime.now()
        }
      }
    }

    if (hasVehicle) {
      if (body.vehicleId === null || body.vehicleId === '' || body.vehicleId === undefined) {
        order.vehicleId = null
      } else {
        const vehicleId = Number(body.vehicleId)
        if (!Number.isInteger(vehicleId) || vehicleId < 1) {
          return response.unprocessableEntity({ message: 'vehicleId inválido' })
        }
        const vehicle = await Vehicle.find(vehicleId)
        if (!vehicle) {
          return response.notFound({ message: 'Vehículo no encontrado' })
        }
        order.vehicleId = vehicle.id
      }
    }

    await order.save()
    await order.load('vehicle')
    await order.load('claimedByUser')

    return response.ok({
      message: 'Asignación actualizada',
      data: {
        ...order.serialize(),
        claimedBy: order.claimedByUser
          ? {
              id: order.claimedByUser.id,
              fullName: order.claimedByUser.fullName,
              email: order.claimedByUser.email,
            }
          : null,
      },
    })
  }
}
