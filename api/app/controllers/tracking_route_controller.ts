import DriverShift from '#models/driver_shift'
import TrackingOrder from '#models/tracking_order'
import TrackingOrderLocation from '#models/tracking_order_location'
import type User from '#models/user'
import routingService, { type Coord, type RouteResult } from '#services/routing_service'
import type { HttpContext } from '@adonisjs/core/http'

function coord(lat: unknown, lng: unknown): Coord | null {
  const latitude = Number(lat)
  const longitude = Number(lng)
  if (lat === null || lat === undefined || lng === null || lng === undefined) return null
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { latitude, longitude }
}

/**
 * Ruta del pedido: origen = última ubicación GPS del repartidor; si aún
 * no hay GPS, el origen/almacén del pedido. Destino = coords del pedido.
 * Sin coordenadas suficientes devuelve null (el caller responde 422
 * claro; el frontend muestra el mapa sin ruta, no se rompe).
 */
export async function routeForOrder(order: TrackingOrder): Promise<RouteResult | null> {
  const destination = coord(order.destinationLat, order.destinationLng)
  if (!destination) return null
  const location = await TrackingOrderLocation.query()
    .where('orderDocument', order.numeroDocumento)
    .first()
  const origin =
    (location ? coord(location.latitude, location.longitude) : null) ??
    coord(order.originLat, order.originLng)
  if (!origin) return null
  return routingService.routeForOrder(`order:${order.id}`, origin, destination)
}

export const ROUTE_NO_COORDS_MESSAGE =
  'El pedido aún no tiene coordenadas suficientes para calcular la ruta'

export default class TrackingRouteController {
  /** GET /api/v1/tracking/pedidos/:id/route (id o numeroDocumento). */
  async show({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail() as User
    const key = String(params.id ?? '').trim()
    const order = /^\d+$/.test(key)
      ? ((await TrackingOrder.find(Number(key))) ??
        (await TrackingOrder.query().where('numeroDocumento', key).first()))
      : await TrackingOrder.query().where('numeroDocumento', key).first()
    if (!order) return response.notFound({ message: 'Pedido no encontrado' })

    const isManager = user.isAdmin || user.role === 'supervisor'
    let allowed = isManager || Number(order.claimedByUserId) === user.id
    if (!allowed && user.isDriver && order.vehicleId) {
      const shift = await DriverShift.query()
        .where('userId', user.id)
        .whereNull('endedAt')
        .first()
      allowed = !!shift && Number(shift.vehicleId) === Number(order.vehicleId)
    }
    if (!allowed) {
      return response.forbidden({ message: 'No tienes permiso sobre este pedido' })
    }

    const route = await routeForOrder(order)
    if (!route) return response.unprocessableEntity({ message: ROUTE_NO_COORDS_MESSAGE })
    return response.ok(route)
  }
}
