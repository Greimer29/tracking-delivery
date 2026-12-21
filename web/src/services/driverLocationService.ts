import { Capacitor } from '@capacitor/core'
import { BackgroundGeolocation, type Location } from '@capgo/background-geolocation'
import { api, apiErrorMessage } from 'src/services/api'
import type { Coord } from 'src/types/api'

/**
 * GPS del repartidor (Fase 5).
 *
 * - Android nativo (Capacitor): @capgo/background-geolocation con
 *   notificación persistente (foreground service) mientras haya un
 *   pedido en reparto; sigue publicando con la app en segundo plano.
 * - Web: navigator.geolocation.watchPosition (solo con la pestaña
 *   abierta), con control claro iniciar/detener en la UI.
 *
 * Filtro de ruido: se descartan lecturas con precisión >100 m y se
 * publica como máximo cada 5 s o al moverse >=15 m. Un solo watcher a
 * la vez: iniciar para otro pedido detiene el anterior. Se detiene al
 * completar la entrega o cerrar turno (los flujos llaman a stop()).
 */
export interface DriverLocationState {
  active: boolean
  numeroDocumento: string | null
  native: boolean
  lastSentAt: string | null
  lastPosition: Coord | null
  error: string | null
}

const MAX_ACCURACY_METERS = 100
const MIN_SEND_INTERVAL_MS = 5_000
const MIN_SEND_DISTANCE_METERS = 15

type Listener = (state: DriverLocationState) => void

function haversineMeters(a: Coord, b: Coord): number {
  const R = 6_371_000
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180
  const dLng = ((b.longitude - a.longitude) * Math.PI) / 180
  const lat1 = (a.latitude * Math.PI) / 180
  const lat2 = (b.latitude * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

class DriverLocationService {
  state: DriverLocationState = {
    active: false,
    numeroDocumento: null,
    native: Capacitor.isNativePlatform(),
    lastSentAt: null,
    lastPosition: null,
    error: null,
  }

  #listeners = new Set<Listener>()
  #webWatchId: number | null = null
  #lastSentMs = 0
  #lastSentPosition: Coord | null = null

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener)
    listener({ ...this.state })
    return () => this.#listeners.delete(listener)
  }

  #emit() {
    const snapshot = { ...this.state }
    this.#listeners.forEach((l) => l(snapshot))
  }

  isActiveFor(numeroDocumento: string): boolean {
    return this.state.active && this.state.numeroDocumento === numeroDocumento
  }

  async start(numeroDocumento: string): Promise<void> {
    if (this.isActiveFor(numeroDocumento)) return
    await this.stop()
    this.state = {
      active: true,
      numeroDocumento,
      native: Capacitor.isNativePlatform(),
      lastSentAt: null,
      lastPosition: null,
      error: null,
    }
    this.#lastSentMs = 0
    this.#lastSentPosition = null
    this.#emit()

    if (this.state.native) {
      try {
        await BackgroundGeolocation.start(
          {
            backgroundTitle: 'LoboGo · Reparto en curso',
            backgroundMessage: `Compartiendo ubicación del pedido ${numeroDocumento}`,
            requestPermissions: true,
            stale: false,
            distanceFilter: MIN_SEND_DISTANCE_METERS,
          },
          (location?: Location, error?) => {
            if (error) {
              this.state.error =
                error.code === 'NOT_AUTHORIZED'
                  ? 'Permiso de ubicación denegado. Actívalo en Ajustes para compartir tu posición.'
                  : error.message
              this.#emit()
              return
            }
            if (location) {
              void this.#handle(numeroDocumento, {
                latitude: location.latitude,
                longitude: location.longitude,
                accuracyMeters: location.accuracy,
                speedMps: location.speed ?? undefined,
                recordedAt: location.time ? new Date(location.time).toISOString() : undefined,
                provider: 'background',
              })
            }
          },
        )
      } catch (e) {
        this.state.active = false
        this.state.error = e instanceof Error ? e.message : 'No se pudo iniciar el GPS'
        this.#emit()
        throw e
      }
      return
    }

    if (!('geolocation' in navigator)) {
      this.state.active = false
      this.state.error = 'Este navegador no soporta geolocalización'
      this.#emit()
      throw new Error(this.state.error)
    }
    this.#webWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        void this.#handle(numeroDocumento, {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy ?? undefined,
          speedMps: pos.coords.speed ?? undefined,
          recordedAt: new Date(pos.timestamp).toISOString(),
          provider: 'web',
        })
      },
      (err) => {
        this.state.error =
          err.code === err.PERMISSION_DENIED
            ? 'Permiso de ubicación denegado en el navegador.'
            : `Error de GPS: ${err.message}`
        this.#emit()
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    )
  }

  async stop(): Promise<void> {
    if (this.#webWatchId !== null) {
      navigator.geolocation.clearWatch(this.#webWatchId)
      this.#webWatchId = null
    }
    if (this.state.native && this.state.active) {
      try {
        await BackgroundGeolocation.stop()
      } catch {
        // Detener nunca debe romper el flujo de entrega/cierre de turno.
      }
    }
    if (this.state.active || this.state.numeroDocumento) {
      this.state = { ...this.state, active: false, numeroDocumento: null }
      this.#emit()
    }
  }

  async #handle(
    numeroDocumento: string,
    point: Coord & {
      accuracyMeters?: number | undefined
      speedMps?: number | undefined
      recordedAt?: string | undefined
      provider: string
    },
  ) {
    if (!this.isActiveFor(numeroDocumento)) return
    if (point.accuracyMeters != null && point.accuracyMeters > MAX_ACCURACY_METERS) return
    const now = Date.now()
    const moved = this.#lastSentPosition
      ? haversineMeters(this.#lastSentPosition, point)
      : Number.POSITIVE_INFINITY
    if (now - this.#lastSentMs < MIN_SEND_INTERVAL_MS && moved < MIN_SEND_DISTANCE_METERS) return
    this.#lastSentMs = now
    this.#lastSentPosition = { latitude: point.latitude, longitude: point.longitude }
    try {
      await api.post(`/tracking/pedidos/${encodeURIComponent(numeroDocumento)}/location`, {
        latitude: point.latitude,
        longitude: point.longitude,
        accuracyMeters: point.accuracyMeters,
        speedMps: point.speedMps,
        recordedAt: point.recordedAt,
        provider: point.provider,
      })
      this.state.lastSentAt = new Date().toISOString()
      this.state.lastPosition = { latitude: point.latitude, longitude: point.longitude }
      this.state.error = null
    } catch (e) {
      this.state.error = apiErrorMessage(e)
    }
    this.#emit()
  }
}

export const driverLocationService = new DriverLocationService()
