import DriverShift from '#models/driver_shift'
import TrackingOrder from '#models/tracking_order'
import TrackingOrderLocation from '#models/tracking_order_location'
import TrackingOrderLocationPoint from '#models/tracking_order_location_point'
import type User from '#models/user'
import trackingPublicRealtimeHubService from '#services/tracking_public_realtime_hub_service'
import trackingRealtimeMetricsService from '#services/tracking_realtime_metrics_service'
import { enrichOrderListRows } from '#services/tracking_order_transport_meta_service'
import {
  geocodeAddress,
} from '#services/google_geocoding_service'
import {
  bestDestinationForMapsLink,
  coordsDifferMeaningfully,
  normalizeInvalidForeignKeys,
} from '#services/tracking_order_destination_service'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

class TrackingOrderLocationService {
  async publishLocation(ctx: HttpContext) {
    const { auth, params, request, response } = ctx
    const user = auth.getUserOrFail() as User
    if (!user.isDriver && !user.isAdmin) {
      return response.forbidden({ message: 'Solo repartidor o admin puede publicar ubicación' })
    }

    const numeroDocumento = String(params.numeroDocumento ?? '').trim()
    if (!numeroDocumento) {
      trackingRealtimeMetricsService.markLocationRejected()
      return response.badRequest({ message: 'numeroDocumento requerido' })
    }

    const latitude = Number(request.input('latitude'))
    const longitude = Number(request.input('longitude'))
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      trackingRealtimeMetricsService.markLocationRejected()
      return response.badRequest({ message: 'latitude/longitude inválidos' })
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      trackingRealtimeMetricsService.markLocationRejected()
      return response.badRequest({ message: 'latitude/longitude fuera de rango' })
    }

    const order = await TrackingOrder.query().where('numeroDocumento', numeroDocumento).first()
    if (!order) {
      trackingRealtimeMetricsService.markLocationRejected()
      return response.notFound({ message: 'Pedido no encontrado' })
    }
    if (user.isDriver) {
      const shift = await DriverShift.query().where('userId', user.id).whereNull('endedAt').first()
      if (!shift || Number(order.vehicleId) !== Number(shift.vehicleId)) {
        trackingRealtimeMetricsService.markLocationRejected()
        return response.forbidden({
          message: 'Solo puedes publicar ubicación de pedidos de tu unidad en turno activo',
        })
      }
    }

    const nowMs = Date.now()
    const recordedAtRaw = String(request.input('recordedAt') ?? '').trim()
    const recordedAtMs = recordedAtRaw ? Date.parse(recordedAtRaw) : Number.NaN
    if (recordedAtRaw && !Number.isFinite(recordedAtMs)) {
      trackingRealtimeMetricsService.markLocationRejected()
      return response.badRequest({ message: 'recordedAt inválido' })
    }
    if (Number.isFinite(recordedAtMs)) {
      const maxPastMs = 12 * 60 * 60 * 1000
      const maxFutureMs = 5 * 60 * 1000
      if (recordedAtMs < nowMs - maxPastMs || recordedAtMs > nowMs + maxFutureMs) {
        trackingRealtimeMetricsService.markLocationRejected()
        return response.badRequest({ message: 'recordedAt fuera de ventana permitida' })
      }
    }

    const accuracyMetersRaw = request.input('accuracyMeters')
    const speedMpsRaw = request.input('speedMps')
    const accuracyMeters =
      accuracyMetersRaw === undefined || accuracyMetersRaw === null ? null : Number(accuracyMetersRaw)
    const speedMps = speedMpsRaw === undefined || speedMpsRaw === null ? null : Number(speedMpsRaw)
    if (accuracyMeters !== null && (!Number.isFinite(accuracyMeters) || accuracyMeters < 0)) {
      trackingRealtimeMetricsService.markLocationRejected()
      return response.badRequest({ message: 'accuracyMeters inválido' })
    }
    if (speedMps !== null && (!Number.isFinite(speedMps) || speedMps < 0 || speedMps > 90)) {
      trackingRealtimeMetricsService.markLocationRejected()
      return response.badRequest({ message: 'speedMps inválido' })
    }

    const providerRaw = String(request.input('provider') ?? 'mobile').trim()
    const provider = providerRaw.slice(0, 64) || 'mobile'

    const recordedAtIso =
      recordedAtRaw ||
      DateTime.fromMillis(nowMs).toISO() ||
      DateTime.now().toISO()
    const recordedAt = DateTime.fromISO(recordedAtIso)
    const existingLocation = await TrackingOrderLocation.query()
      .where('orderDocument', order.numeroDocumento)
      .first()
    if (existingLocation) {
      existingLocation.latitude = latitude
      existingLocation.longitude = longitude
      existingLocation.accuracyMeters = accuracyMeters
      existingLocation.speedMps = speedMps
      existingLocation.provider = provider
      existingLocation.recordedAt = recordedAt.isValid ? recordedAt : DateTime.now()
      existingLocation.trackingOrderId = order.id
      existingLocation.vehicleId = order.vehicleId
      await existingLocation.save()
    } else {
      await TrackingOrderLocation.create({
        orderDocument: order.numeroDocumento,
        trackingOrderId: order.id,
        vehicleId: order.vehicleId,
        latitude,
        longitude,
        accuracyMeters,
        speedMps,
        provider,
        recordedAt: recordedAt.isValid ? recordedAt : DateTime.now(),
      })
    }
    // Fase 3: historial de puntos para distancia/combustible.
    try {
      await TrackingOrderLocationPoint.create({
        trackingOrderId: order.id,
        vehicleId: order.vehicleId,
        latitude,
        longitude,
        accuracyMeters,
        speedMps,
        recordedAt: recordedAt.isValid ? recordedAt : DateTime.now(),
      } as never)
    } catch {
      // El historial nunca bloquea la publicación de ubicación.
    }
    trackingPublicRealtimeHubService.publishOrderUpdate(order.numeroDocumento, {
      source: 'mobile',
      emittedAt: recordedAtIso,
      order: {
        numeroDocumento: order.numeroDocumento,
        status: order.status,
        vehicleId: order.vehicleId,
      },
      location: {
        latitude,
        longitude,
        accuracyMeters,
        speedMps,
        provider,
        recordedAt: recordedAtIso,
      },
      metadata: { userId: user.id },
    })
    trackingRealtimeMetricsService.markLocationPublished()

    return response.ok({
      message: 'Ubicación publicada',
      numeroDocumento: order.numeroDocumento,
      eventId: `loc-${Date.now()}`,
    })
  }

  async liveLocation(ctx: HttpContext) {
    const { auth, params, response } = ctx
    auth.getUserOrFail()
    const numeroDocumento = String(params.numeroDocumento ?? '').trim()
    const order = await TrackingOrder.query()
      .where('numeroDocumento', numeroDocumento)
      .preload('vehicle')
      .preload('claimedByUser')
      .first()
    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }

    let linkResolvedCoords: { lat: number; lng: number } | null = null
    const link = String(order.destinationMapsLink ?? '').trim()
    if (link) {
      const alreadyGeocodedPlace =
        order.destinationSource === 'admin_link_place_geocoded' &&
        order.destinationLat != null &&
        order.destinationLng != null
      if (alreadyGeocodedPlace) {
        linkResolvedCoords = {
          lat: Number(order.destinationLat),
          lng: Number(order.destinationLng),
        }
      } else {
        const fromMaps = await bestDestinationForMapsLink(link)
        linkResolvedCoords = fromMaps.linkParsedCoords
        if (fromMaps.point) {
          const storedLat = order.destinationLat
          const storedLng = order.destinationLng
          const hasStored =
            storedLat != null &&
            storedLng != null &&
            Number.isFinite(Number(storedLat)) &&
            Number.isFinite(Number(storedLng))
          const stored = hasStored
            ? { lat: Number(storedLat), lng: Number(storedLng) }
            : null
          const shouldSave =
            !stored || coordsDifferMeaningfully(stored, fromMaps.point)
          if (shouldSave) {
            order.destinationLat = fromMaps.point.lat
            order.destinationLng = fromMaps.point.lng
            order.destinationSource = fromMaps.source ?? 'admin_link'
            normalizeInvalidForeignKeys(order)
            await order.save()
          }
        }
      }
    }
    if ((order.destinationLat == null || order.destinationLng == null) && order.destinationAddress) {
      const geocoded = await geocodeAddress(order.destinationAddress, 'admin_address_geocoded')
      if (geocoded) {
        order.destinationLat = geocoded.lat
        order.destinationLng = geocoded.lng
        order.destinationSource = geocoded.source ?? 'admin_address'
        normalizeInvalidForeignKeys(order)
        await order.save()
      }
    }

    const location = await TrackingOrderLocation.query()
      .where('orderDocument', numeroDocumento)
      .first()

    const rowForEnrich: Record<string, unknown> = {
      vehicleId: order.vehicleId,
      transportStartedAt: order.transportStartedAt?.toISO() ?? null,
      status: order.status,
      claimedByUser: order.claimedByUser
        ? {
            id: order.claimedByUser.id,
            fullName: order.claimedByUser.fullName,
            email: order.claimedByUser.email,
          }
        : null,
    }
    const [enriched] = await enrichOrderListRows([rowForEnrich])

    const vehicleIdLive = location ? location.vehicleId : order.vehicleId
    const locationPayload = location
      ? {
          latitude: Number(location.latitude),
          longitude: Number(location.longitude),
          accuracyMeters: location.accuracyMeters,
          speedMps: location.speedMps,
          provider: location.provider,
          recordedAt: location.recordedAt.toISO(),
        }
      : null

    return response.ok({
      serverTime: DateTime.utc().toISO()!,
      numeroDocumento,
      vehicleId: vehicleIdLive,
      vehicle: order.vehicle
        ? {
            id: order.vehicle.id,
            code: order.vehicle.code,
            name: order.vehicle.name,
            imageUrl: order.vehicle.imageUrl,
          }
        : null,
      claimedBy: enriched.claimedBy ?? null,
      vehicleDriversOnTransportDay: enriched.vehicleDriversOnTransportDay ?? [],
      origin: {
        depotCode: order.originDepotCode,
        name: order.originName,
        address: order.originAddress,
        latitude: order.originLat,
        longitude: order.originLng,
      },
      destination: {
        address: order.destinationAddress,
        latitude:
          order.destinationLat != null && Number.isFinite(Number(order.destinationLat))
            ? Number(order.destinationLat)
            : (linkResolvedCoords?.lat ?? null),
        longitude:
          order.destinationLng != null && Number.isFinite(Number(order.destinationLng))
            ? Number(order.destinationLng)
            : (linkResolvedCoords?.lng ?? null),
        source: order.destinationSource,
        mapsLink: order.destinationMapsLink,
      },
      location: locationPayload,
    })
  }

}

export default new TrackingOrderLocationService()
