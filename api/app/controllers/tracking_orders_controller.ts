import DriverShift from '#models/driver_shift'
import TrackingOrder from '#models/tracking_order'
import User, { APPROVAL_STATUSES, USER_ROLES } from '#models/user'
import Vehicle, { VEHICLE_STATUSES } from '#models/vehicle'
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

  /** POST /tracking-orders/lookup — ubicar pedido por código, cliente o enlace /track/... */
  async lookup(ctx: HttpContext) {
    return trackingOrderLookupService.lookup(ctx)
  }

  async dashboard(ctx: HttpContext) {
    return trackingOrderQueryService.dashboard(ctx)
  }

  /** GET /admin/orders/assign-options — repartidores aprobados y vehículos para filtros/reasignación. */
  async assignOptions({ response }: HttpContext) {
    const [drivers, vehicles] = await Promise.all([
      User.query()
        .where('approvalStatus', APPROVAL_STATUSES.APPROVED)
        .where('role', USER_ROLES.DRIVER)
        .orderBy('fullName', 'asc')
        .select(['id', 'fullName', 'email', 'role']),
      Vehicle.query()
        .whereNot('operationalStatus', VEHICLE_STATUSES.OUT_OF_SERVICE)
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

    if (Number(order.status) === 2 || Number(order.status) === 3) {
      return response.unprocessableEntity({
        message: 'No se puede reasignar un pedido entregado o cancelado',
      })
    }

    const body = request.only(['driverId', 'vehicleId'])
    const hasDriver = Object.prototype.hasOwnProperty.call(body, 'driverId')
    const hasVehicle = Object.prototype.hasOwnProperty.call(body, 'vehicleId')

    if (!hasDriver && !hasVehicle) {
      return response.badRequest({ message: 'Debes indicar driverId o vehicleId para reasignar' })
    }

    let nextDriverId: number | null = order.claimedByUserId
    let nextVehicleId: number | null = order.vehicleId

    if (hasDriver) {
      if (body.driverId === null || body.driverId === '' || body.driverId === undefined) {
        nextDriverId = null
      } else {
        const driverId = Number(body.driverId)
        if (!Number.isInteger(driverId) || driverId < 1) {
          return response.unprocessableEntity({ message: 'driverId inválido' })
        }
        const driver = await User.find(driverId)
        if (!driver) {
          return response.notFound({ message: 'Repartidor no encontrado' })
        }
        if (driver.approvalStatus !== APPROVAL_STATUSES.APPROVED) {
          return response.unprocessableEntity({ message: 'El repartidor no está aprobado' })
        }
        if (driver.role !== USER_ROLES.DRIVER) {
          return response.unprocessableEntity({
            message: 'El usuario seleccionado no tiene rol de repartidor',
          })
        }
        nextDriverId = driver.id
      }
    }

    if (hasVehicle) {
      if (body.vehicleId === null || body.vehicleId === '' || body.vehicleId === undefined) {
        nextVehicleId = null
      } else {
        const vehicleId = Number(body.vehicleId)
        if (!Number.isInteger(vehicleId) || vehicleId < 1) {
          return response.unprocessableEntity({ message: 'vehicleId inválido' })
        }
        const vehicle = await Vehicle.find(vehicleId)
        if (!vehicle) {
          return response.notFound({ message: 'Vehículo no encontrado' })
        }
        if (vehicle.operationalStatus === VEHICLE_STATUSES.OUT_OF_SERVICE) {
          return response.unprocessableEntity({ message: 'El vehículo está fuera de servicio' })
        }
        nextVehicleId = vehicle.id
      }
    }

    // Validar consistencia de turno y vehículo
    let nextShiftId: number | null = order.shiftId
    if (nextDriverId !== null) {
      const driverShift = await DriverShift.query()
        .where('userId', nextDriverId)
        .whereNull('endedAt')
        .first()

      if (driverShift) {
        if (hasVehicle) {
          if (nextVehicleId === null) {
            return response.unprocessableEntity({
              message: 'No puedes dejar sin vehículo a un repartidor con turno activo',
            })
          }
          if (Number(nextVehicleId) !== Number(driverShift.vehicleId)) {
            return response.unprocessableEntity({
              message:
                'El vehículo seleccionado no coincide con el vehículo del turno activo del repartidor',
            })
          }
        } else {
          nextVehicleId = driverShift.vehicleId
        }
        nextShiftId = driverShift.id
      } else {
        // Preasignación permitida a propósito (decisión del dueño): se puede asignar
        // un repartidor aprobado aunque no tenga un turno abierto; queda sin shiftId
        // y el vehículo indicado (si lo hay) no debe estar en el turno activo de otro.
        nextShiftId = null
        if (nextVehicleId !== null) {
          const vehicleShift = await DriverShift.query()
            .where('vehicleId', nextVehicleId)
            .whereNull('endedAt')
            .first()
          if (vehicleShift && Number(vehicleShift.userId) !== Number(nextDriverId)) {
            return response.unprocessableEntity({
              message: 'El vehículo está asignado al turno activo de otro repartidor',
            })
          }
        }
      }
    } else {
      nextShiftId = null
      if (hasVehicle && nextVehicleId !== null) {
        const vehicleShift = await DriverShift.query()
          .where('vehicleId', nextVehicleId)
          .whereNull('endedAt')
          .first()
        if (vehicleShift) {
          return response.unprocessableEntity({
            message: 'El vehículo está asignado al turno activo de otro repartidor',
          })
        }
      }
    }

    order.claimedByUserId = nextDriverId
    order.vehicleId = nextVehicleId
    order.shiftId = nextShiftId

    if (nextDriverId === null) {
      if (Number(order.status) === 1) {
        order.status = 0
      }
    } else if (Number(order.status) === 0) {
      order.status = 1
      order.transportStartedAt = order.transportStartedAt ?? DateTime.now()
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
