import TrackingOrder from '#models/tracking_order'
import TrackingOrderLocation from '#models/tracking_order_location'
import TrackingPublicEvent, { TRACKING_PUBLIC_EVENT_STATUS } from '#models/tracking_public_event'
import publicTokenService, { PublicTokenError } from '#services/public_token_service'
import trackingRealtimeMetricsService from '#services/tracking_realtime_metrics_service'
import { routeForOrder, ROUTE_NO_COORDS_MESSAGE } from '#controllers/tracking_route_controller'
import type { HttpContext } from '@adonisjs/core/http'

const STATUS_LABELS: Record<number, string> = {
  0: 'pendiente',
  1: 'en_camino',
  2: 'entregado',
}

/**
 * DTO seguro para el cliente final: estado, origen/destino (coords),
 * ubicación en vivo y vehículo (código/nombre). Nunca precios, costos,
 * vendedor, notas internas ni datos del repartidor.
 */
async function safeOrderDto(order: TrackingOrder) {
  const location = await TrackingOrderLocation.query()
    .where('orderDocument', order.numeroDocumento)
    .first()
  await order.load('vehicle')
  return {
    status: order.status,
    statusLabel: STATUS_LABELS[order.status] ?? 'desconocido',
    transportStartedAt: order.transportStartedAt?.toISO() ?? null,
    origin: {
      name: order.originName,
      latitude: order.originLat !== null ? Number(order.originLat) : null,
      longitude: order.originLng !== null ? Number(order.originLng) : null,
    },
    destination: {
      latitude: order.destinationLat !== null ? Number(order.destinationLat) : null,
      longitude: order.destinationLng !== null ? Number(order.destinationLng) : null,
    },
    vehicle: order.vehicle
      ? { code: order.vehicle.code, name: order.vehicle.name }
      : null,
    location: location
      ? {
          latitude: Number(location.latitude),
          longitude: Number(location.longitude),
          accuracyMeters: location.accuracyMeters,
          speedMps: location.speedMps,
          recordedAt: location.recordedAt.toISO(),
        }
      : null,
  }
}

function genericNotFound(response: HttpContext['response']) {
  // Genérico a propósito: no filtra si el pedido existe ni por qué falló
  // el token (inválido, expirado, revocado o manipulado).
  return response.notFound({ message: 'Enlace de seguimiento no válido o expirado' })
}

export default class PublicTrackingController {
  /** GET /api/v1/public/track/:token */
  async track({ params, response }: HttpContext) {
    try {
      const { order, record } = await publicTokenService.verify(String(params.token ?? ''))
      return response.ok({
        ...(await safeOrderDto(order)),
        expiresAt: record.expiresAt.toISO(),
      })
    } catch (error) {
      if (error instanceof PublicTokenError) return genericNotFound(response)
      throw error
    }
  }

  /** GET /api/v1/public/track/:token/location */
  async location({ params, response }: HttpContext) {
    try {
      const { order } = await publicTokenService.verify(String(params.token ?? ''))
      const dto = await safeOrderDto(order)
      return response.ok({
        status: dto.status,
        statusLabel: dto.statusLabel,
        location: dto.location,
      })
    } catch (error) {
      if (error instanceof PublicTokenError) return genericNotFound(response)
      throw error
    }
  }

  /** GET /api/v1/public/track/:token/route — ruta por calles (Fase 5).
   * Solo geometría/distancia/ETA: sin PII ni API keys. Rate limit del grupo. */
  async route({ params, response }: HttpContext) {
    try {
      const { order } = await publicTokenService.verify(String(params.token ?? ''))
      const route = await routeForOrder(order)
      if (!route) return response.unprocessableEntity({ message: ROUTE_NO_COORDS_MESSAGE })
      return response.ok(route)
    } catch (error) {
      if (error instanceof PublicTokenError) return genericNotFound(response)
      throw error
    }
  }

  /** GET /api/v1/public/track/:token/timeline — solo puntos seguros. */
  async timeline({ params, request, response }: HttpContext) {
    try {
      const { order } = await publicTokenService.verify(String(params.token ?? ''))
      const limit = Number(request.input('limit', 80))
      const rows = await TrackingPublicEvent.query()
        .where('orderDocument', order.numeroDocumento)
        .where('direction', 'inbound')
        .orderBy('createdAt', 'desc')
        .limit(Math.max(1, Math.min(Number.isFinite(limit) ? limit : 80, 200)))
      const events = rows
        .map((row) => {
          try {
            const payload = JSON.parse(row.payload)
            const loc = payload?.location
            if (!loc || !Number.isFinite(Number(loc.latitude))) return null
            return {
              type: 'location',
              latitude: Number(loc.latitude),
              longitude: Number(loc.longitude),
              recordedAt: loc.recordedAt ?? payload?.emittedAt ?? row.createdAt.toISO(),
            }
          } catch {
            return null
          }
        })
        .filter(Boolean)
      return response.ok({ events })
    } catch (error) {
      if (error instanceof PublicTokenError) return genericNotFound(response)
      throw error
    }
  }

  /**
   * Timeline interno por documento (autenticado): lo usa el panel web.
   * Reemplaza el viejo endpoint público por numeroDocumento.
   */
  async timelineByDocument({ params, request, response }: HttpContext) {
    const limit = Number(request.input('limit', 40))
    const data = await TrackingPublicEvent.query()
      .where('orderDocument', String(params.numeroDocumento ?? ''))
      .where('direction', 'inbound')
      .orderBy('createdAt', 'desc')
      .limit(Math.max(1, Math.min(Number.isFinite(limit) ? limit : 40, 200)))
    return response.ok({
      numeroDocumento: String(params.numeroDocumento ?? ''),
      events: data.map((row) => {
        try {
          return JSON.parse(row.payload)
        } catch {
          return row.payload
        }
      }),
    })
  }

  /** Métricas internas: solo admin (ruta bajo /admin). */
  async metrics({ response }: HttpContext) {
    return response.ok({
      events: {
        inboundProcessed: Number(
          (
            await TrackingPublicEvent.query()
              .where('direction', 'inbound')
              .where('status', TRACKING_PUBLIC_EVENT_STATUS.PROCESSED)
              .count('* as total')
              .first()
          )?.$extras.total ?? 0
        ),
      },
      realtime: trackingRealtimeMetricsService.snapshot(),
    })
  }
}
