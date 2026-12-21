import TrackingOrder from '#models/tracking_order'
import type User from '#models/user'
import {
  geocodeAddress,
  isGeocodingConfigured,
} from '#services/google_geocoding_service'
import {
  extractLatLngFromGoogleMapsLink,
  extractPlaceNameFromGoogleMapsUrl,
  fetchGoogleMapsFinalUrl,
  haversineMeters,
  resolveLatLngFromGoogleMapsLink,
} from '#services/google_maps_link_coords'
import {
  updateDestinationValidator,
} from '#validators/tracking_orders'
import type { HttpContext } from '@adonisjs/core/http'

/** Diferencia aprox. en grados; ~0,0008° ≳ 80 m en el ecuador — evita re-guardar por ruido flotante. */
export function coordsDifferMeaningfully(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): boolean {
  return (
    Math.abs(a.lat - b.lat) > 0.0008 || Math.abs(a.lng - b.lng) > 0.0008
  )
}

/**
 * Título de /place/ en la URL (p. ej. trazado) → Geocoding; suele alinear con el pin rojo de la ficha.
 * Varias cadenas para el sureste (El Dorado / Guayana).
 */
async function geocodePlaceNameFromMapUrl(mapsLink: string): Promise<{ lat: number; lng: number } | null> {
  let nameUrl = String(mapsLink).trim()
  if (!nameUrl) return null
  if (!extractPlaceNameFromGoogleMapsUrl(nameUrl)) {
    const final = await fetchGoogleMapsFinalUrl(nameUrl)
    if (final) nameUrl = final
  }
  const placeName = extractPlaceNameFromGoogleMapsUrl(nameUrl)
  if (!placeName) return null
  for (const q of [
    `${placeName}, El Dorado, Bolívar, Venezuela`,
    `${placeName}, Ciudad Guayana, Bolívar, Venezuela`,
    `${placeName}, Venezuela`,
  ]) {
    const g = await geocodeAddress(q, 'geocoded')
    if (g) return { lat: g.lat, lng: g.lng }
  }
  return null
}

/** Metros: si el par !3d/@ dista de la ficha, preferimos geocodificación del nombre. */
const PLACE_URL_GEO_DISAGREE_METERS = 220

/**
 * Algunos registros legacy pueden traer FKs en 0 (inválidas para MySQL FK).
 * Antes de persistir cambios no relacionados (p. ej. destino), saneamos a null.
 */
export function normalizeInvalidForeignKeys(order: TrackingOrder) {
  const vehicleId = Number(order.vehicleId)
  if (!Number.isFinite(vehicleId) || vehicleId <= 0) {
    order.vehicleId = null
  }

  const claimedByUserId = Number(order.claimedByUserId)
  if (!Number.isFinite(claimedByUserId) || claimedByUserId <= 0) {
    order.claimedByUserId = null
  }
}

/**
 * Publica el estado actual de un pedido como `order_synced` de forma local (timeline y WS).
 */
export async function emitOrderSyncedFullSnapshot(
  _numeroDocumento: string,
  _metadata?: Record<string, unknown>
) {
  return
}

type LinkDest = {
  point: { lat: number; lng: number } | null
  source: string | null
  linkParsedCoords: { lat: number; lng: number } | null
}

/**
 * Resuelve enlace: coords en URL/redirect, y si el título /place/ geocodifica lejos, preferimos título
 * (coherente con el pin de negocio en Google vs. a veces cámara o tramo de data=).
 */
export async function bestDestinationForMapsLink(mapsLink: string): Promise<LinkDest> {
  const link = String(mapsLink).trim()
  if (!link) {
    return { point: null, source: null, linkParsedCoords: null }
  }
  let fromLink = extractLatLngFromGoogleMapsLink(link)
  if (!fromLink) {
    fromLink = await resolveLatLngFromGoogleMapsLink(link)
  }
  const linkParsedCoords = fromLink
  const placePoint = await geocodePlaceNameFromMapUrl(link)

  if (fromLink && placePoint) {
    if (haversineMeters(fromLink, placePoint) > PLACE_URL_GEO_DISAGREE_METERS) {
      return {
        point: placePoint,
        source: 'admin_link_place_geocoded',
        linkParsedCoords,
      }
    }
    return { point: fromLink, source: 'admin_link', linkParsedCoords }
  }
  if (fromLink) {
    return { point: fromLink, source: 'admin_link', linkParsedCoords }
  }
  if (placePoint) {
    return { point: placePoint, source: 'admin_link_place_geocoded', linkParsedCoords: null }
  }
  return { point: null, source: null, linkParsedCoords: null }
}


class TrackingOrderDestinationService {
  /**
   * PATCH: administrador define destino del pedido.
   * Prioridad de resolución:
   * 1) coordenadas explícitas (mapa), 2) link de Google Maps, 3) geocoding de dirección.
   */
  async updateDestination(ctx: HttpContext) {
    const { auth, request, params, response } = ctx
    const user = auth.getUserOrFail() as User
    if (!user.isAdmin) {
      return response.forbidden({
        message: 'Solo administradores pueden definir destino del pedido',
      })
    }

    const payload = await request.validateUsing(updateDestinationValidator)
    const numeroFromParams = decodeURIComponent(String(params.numeroDocumento ?? '').trim())
    const numeroDocumento = numeroFromParams || payload.numeroDocumento.trim()

    const order = await TrackingOrder.query().where('numeroDocumento', numeroDocumento).first()
    if (!order) return response.notFound({ message: 'Pedido no encontrado' })

    const mapsLink = String(payload.googleMapsLink ?? '').trim()
    const addressFromBody = String(payload.destinationAddress ?? '').trim() || null
    const hasAddress = Boolean(addressFromBody)

    let destinationLat: number | null = null
    let destinationLng: number | null = null
    let destinationSource: string | null = null

    // PRIORIDAD 1: coords explícitas del frontend (mapa interactivo).
    if (payload.destinationLat != null && payload.destinationLng != null) {
      destinationLat = payload.destinationLat
      destinationLng = payload.destinationLng
      destinationSource = payload.destinationSource ?? 'admin_map'
    } else if (mapsLink) {
      // PRIORIDAD 2: parseo del link de Google Maps.
      const fromMaps = await bestDestinationForMapsLink(mapsLink)
      if (fromMaps.point) {
        destinationLat = fromMaps.point.lat
        destinationLng = fromMaps.point.lng
        destinationSource = payload.destinationSource ?? fromMaps.source
      } else if (hasAddress) {
        // PRIORIDAD 3: geocoding de dirección.
        const geocoded = await geocodeAddress(addressFromBody, 'admin_address_geocoded')
        destinationLat = geocoded?.lat ?? null
        destinationLng = geocoded?.lng ?? null
        destinationSource = geocoded?.source ?? 'admin_address'
      } else {
        destinationSource = 'admin_link_unresolved'
      }
    } else if (hasAddress) {
      // PRIORIDAD 4: solo dirección (sin link ni coords).
      const geocoded = await geocodeAddress(addressFromBody, 'admin_address_geocoded')
      destinationLat = geocoded?.lat ?? null
      destinationLng = geocoded?.lng ?? null
      destinationSource = geocoded?.source ?? 'admin_address'
    }

    order.destinationAddress = addressFromBody
    order.destinationLat = destinationLat
    order.destinationLng = destinationLng
    order.destinationSource = destinationSource
    order.destinationMapsLink = mapsLink || null
    order.destinationNote = payload.destinationNote?.trim() || null
    normalizeInvalidForeignKeys(order)
    await order.save()

    await emitOrderSyncedFullSnapshot(order.numeroDocumento, {
      channel: 'admin:update-destination',
      triggeredByUserId: user.id,
    })

    return response.ok({
      message: 'Destino del pedido actualizado',
      numeroDocumento: order.numeroDocumento,
      destination: {
        address: order.destinationAddress,
        latitude: order.destinationLat,
        longitude: order.destinationLng,
        source: order.destinationSource,
        mapsLink: order.destinationMapsLink,
        note: order.destinationNote,
      },
    })
  }

  /**
   * GET: resuelve coordenadas a partir del enlace guardado (misma lógica que al guardar / live-location).
   * Útil para depuración o clientes que necesiten el punto sin abrir el acortado en el navegador.
   */
  async previewDestination(ctx: HttpContext) {
    const { auth, params, response } = ctx
    auth.getUserOrFail()
    const numero = decodeURIComponent(String(params.numeroDocumento ?? '').trim())
    if (!numero) {
      return response.badRequest({ message: 'numeroDocumento requerido' })
    }
    const order = await TrackingOrder.query().where('numeroDocumento', numero).first()
    if (!order) {
      return response.notFound({ message: 'Pedido no encontrado' })
    }
    const link = String(order.destinationMapsLink ?? '').trim()
    if (!link) {
      return response.badRequest({ message: 'El pedido no tiene enlace de destino' })
    }
    const r = await bestDestinationForMapsLink(link)
    return response.ok({
      numeroDocumento: order.numeroDocumento,
      mapsLink: link,
      geocodingAvailable: isGeocodingConfigured(),
      resolved: r.point
        ? { latitude: r.point.lat, longitude: r.point.lng, source: r.source }
        : null,
      linkParsed: r.linkParsedCoords
        ? { latitude: r.linkParsedCoords.lat, longitude: r.linkParsedCoords.lng }
        : null,
      stored: {
        latitude: order.destinationLat,
        longitude: order.destinationLng,
        source: order.destinationSource,
      },
    })
  }

}

export default new TrackingOrderDestinationService()
