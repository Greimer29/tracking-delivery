import { Capacitor, registerPlugin } from '@capacitor/core'
import { apiFetch } from './api.js'
import { shouldAcceptGpsPoint } from './mapTrackingGeo.js'

const BackgroundGeolocation = registerPlugin('BackgroundGeolocation')

const MIN_INTERVAL_MS = 5000
const MIN_DISTANCE_METERS = 10
const STATIONARY_MIN_INTERVAL_MS = 30_000
const STATIONARY_MIN_DISTANCE_METERS = 20
const STATIONARY_SPEED_MPS = 0.5
const MAX_ACCURACY_METERS = Math.max(10, Number(import.meta.env.VITE_GPS_MAX_ACCURACY_M ?? 40))

// Estado del módulo
let watcherId = null // id del watcher nativo (FASE B)
let webWatchId = null // id del watch web (fallback)
let currentOrder = null
let lastAcceptedPoint = null
let postChain = Promise.resolve()

// ============================================
// Helpers
// ============================================

function isNative() {
  return Capacitor?.isNativePlatform?.() ?? false
}

function dbg(msg) {
  console.log('[driverTracking]', msg)
}

function dbgWarn(msg) {
  console.warn('[driverTracking]', msg)
}

function dbgErr(msg, err) {
  if (err !== undefined) {
    console.error('[driverTracking]', msg, err)
  } else {
    console.error('[driverTracking]', msg)
  }
}

function speedMpsForApi(speed) {
  if (speed == null || !Number.isFinite(speed) || speed < 0 || speed > 90) return null
  return speed
}

// ============================================
// POST al backend (encolado)
// ============================================

async function postLocation(doc, payload) {
  postChain = postChain.then(async () => {
    try {
      if (currentOrder !== doc) {
        dbgWarn('doc cambió, omitiendo POST')
        return
      }
      const encoded = encodeURIComponent(doc)
      dbg(`POST → /api/v1/tracking/pedidos/${encoded}/location ${payload.latitude} ${payload.longitude}`)
      await apiFetch(`/api/v1/tracking/pedidos/${encoded}/location`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      dbg('POST OK')
    } catch (err) {
      dbgErr('POST falló:', err?.message || err)
    }
  })
  return postChain
}

// ============================================
// Procesar nueva ubicación (compartido nativo/web)
// ============================================

function handleLocation(doc, raw) {
  if (!raw) return

  const lat = raw.latitude
  const lng = raw.longitude
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

  const accuracyRaw = raw.accuracy
  const accuracyMeters =
    accuracyRaw != null && Number.isFinite(accuracyRaw) && accuracyRaw >= 0 ? accuracyRaw : null
  if (accuracyMeters != null && accuracyMeters > MAX_ACCURACY_METERS) {
    dbgWarn(`Position ignorada por accuracy alta (${accuracyMeters}m > ${MAX_ACCURACY_METERS}m)`)
    return
  }

  const now = Date.now()
  const ts = raw.time ?? raw.timestamp ?? now
  const pointTsMs = Number.isFinite(Number(ts)) ? Number(ts) : now
  const speedMps = speedMpsForApi(raw.speed)
  const nextPoint = {
    lat,
    lng,
    accuracyMeters,
    speedMps,
    timestampMs: pointTsMs,
  }
  const accepted = shouldAcceptGpsPoint(lastAcceptedPoint, nextPoint, {
    maxAccuracyMeters: MAX_ACCURACY_METERS,
    movingMinIntervalMs: MIN_INTERVAL_MS,
    movingMinDistanceMeters: MIN_DISTANCE_METERS,
    stationaryMinIntervalMs: STATIONARY_MIN_INTERVAL_MS,
    stationaryMinDistanceMeters: STATIONARY_MIN_DISTANCE_METERS,
    stationarySpeedMps: STATIONARY_SPEED_MPS,
  })
  if (!accepted) return

  const recordedAt = new Date(ts).toISOString()

  const payload = {
    latitude: lat,
    longitude: lng,
    recordedAt,
    accuracyMeters,
    speedMps,
    provider: isNative() ? 'capacitor_bg_geolocation' : 'browser_geolocation',
  }

  lastAcceptedPoint = nextPoint

  dbg(`Position aceptada → encolar POST ${lat} ${lng} doc=${doc}`)
  void postLocation(doc, payload)
}

// ============================================
// Nativo: @capacitor-community/background-geolocation
// ============================================

async function startNative(doc) {
  try {
    dbg('Iniciando BackgroundGeolocation.addWatcher (nativo)...')

    watcherId = await BackgroundGeolocation.addWatcher(
      {
        backgroundMessage: 'Reportando ubicación durante el viaje',
        backgroundTitle: 'Lobo.Go - Viaje activo',
        requestPermissions: true,
        stale: false,
        distanceFilter: MIN_DISTANCE_METERS,
      },
      (location, error) => {
        if (error) {
          if (error.code === 'NOT_AUTHORIZED') {
            dbgErr('Usuario denegó permiso de ubicación', error)
            return
          }
          dbgErr('Error en watcher nativo:', error)
          return
        }
        if (!location) return
        if (currentOrder !== doc) return
        dbg(`Position recibida (nativo bg): ${location.latitude} ${location.longitude}`)
        handleLocation(doc, location)
      }
    )

    dbg(`Watcher nativo creado: ${watcherId}`)
    return true
  } catch (err) {
    dbgErr('Error iniciando watcher nativo:', err?.message || err)
    watcherId = null
    return false
  }
}

async function stopNative() {
  if (watcherId == null) return
  const id = watcherId
  watcherId = null
  try {
    await BackgroundGeolocation.removeWatcher({ id })
    dbg(`Watcher nativo detenido: ${id}`)
  } catch (err) {
    dbgErr('Error deteniendo watcher nativo:', err?.message || err)
  }
}

// ============================================
// Web: fallback con navigator.geolocation
// ============================================

function startWebFallback(doc) {
  if (!navigator?.geolocation) {
    dbgErr('navigator.geolocation no disponible')
    return false
  }

  dbg('Iniciando navigator.geolocation.watchPosition (web)...')

  webWatchId = navigator.geolocation.watchPosition(
    (position) => {
      if (currentOrder !== doc) return
      const raw = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        speed: position.coords.speed,
        time: position.timestamp,
      }
      dbg(`Position recibida (web): ${raw.latitude} ${raw.longitude}`)
      handleLocation(doc, raw)
    },
    (err) => {
      dbgErr('Browser geolocation error:', err?.message)
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 5000,
    }
  )

  dbg(`Watch web creado: ${webWatchId}`)
  return true
}

function stopWebFallback() {
  if (webWatchId == null) return
  const id = webWatchId
  webWatchId = null
  try {
    navigator.geolocation.clearWatch(id)
    dbg(`Watch web detenido: ${id}`)
  } catch (err) {
    dbgErr('Error deteniendo watch web:', err?.message || err)
  }
}

// ============================================
// API pública
// ============================================

export async function startDriverLocationTracking(numeroDocumento) {
  const doc = String(numeroDocumento ?? '').trim()
  if (!doc) {
    dbgWarn('numeroDocumento requerido')
    return false
  }

  dbg(`start() llamado con doc: ${doc}`)
  dbg(`isNativePlatform: ${isNative()}`)

  if (watcherId != null || webWatchId != null) {
    dbgWarn('Ya hay tracking activo, deteniendo el previo')
    await stopDriverLocationTracking()
  }

  currentOrder = doc
  lastAcceptedPoint = null

  let ok
  if (isNative()) {
    ok = await startNative(doc)
  } else {
    ok = startWebFallback(doc)
  }

  if (!ok) {
    currentOrder = null
    return false
  }

  dbg(`Iniciado (${isNative() ? 'nativo bg' : 'web'}) para pedido ${doc}`)
  return true
}

export async function stopDriverLocationTracking() {
  if (watcherId == null && webWatchId == null) {
    return
  }

  dbg(`stop() llamado, orden actual: ${currentOrder}`)

  if (isNative()) {
    await stopNative()
  } else {
    stopWebFallback()
  }

  currentOrder = null
  lastAcceptedPoint = null
  postChain = Promise.resolve()

  dbg('Tracking detenido completamente')
}

export function isDriverLocationTracking() {
  return watcherId != null || webWatchId != null
}

export function getCurrentTrackingOrder() {
  return currentOrder
}
