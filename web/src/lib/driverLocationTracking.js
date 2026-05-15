import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'
import { apiFetch } from './api.js'

const MIN_INTERVAL_MS = 5000 // mínimo 5s entre POSTs
const MIN_DISTANCE_METERS = 10 // o moverse al menos 10m

let watchId = null
let currentOrder = null
let lastPostAt = 0
let lastReportedLat = null
let lastReportedLng = null
let postChain = Promise.resolve()

function isNative() {
  return Capacitor?.isNativePlatform?.() ?? false
}

function nativePermissionOk(status) {
  return status?.location === 'granted' || status?.coarseLocation === 'granted'
}

function distanceMeters(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return Infinity
  const R = 6371000
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function speedMpsForApi(speed) {
  if (speed == null || !Number.isFinite(speed) || speed < 0 || speed > 90) return null
  return speed
}

async function postLocation(numeroDocumento, payload) {
  postChain = postChain.then(async () => {
    try {
      if (currentOrder !== numeroDocumento) {
        console.warn('[driverTracking] doc cambió antes del POST, omitiendo. currentOrder=', currentOrder, 'numeroDocumento=', numeroDocumento)
        return
      }
      const path = `/api/v1/tracking/pedidos/${encodeURIComponent(numeroDocumento)}/location`
      console.log('[driverTracking] POST →', path, payload)
      await apiFetch(path, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      console.log('[driverTracking] POST OK', path)
    } catch (err) {
      console.error('[driverTracking] POST falló:', err?.message || err)
    }
  })
  return postChain
}

function handlePosition(numeroDocumento, position) {
  const coords = position?.coords
  if (!coords) {
    console.warn('[driverTracking] handlePosition: sin coords', position)
    return
  }

  const lat = coords.latitude
  const lng = coords.longitude

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    console.warn('[driverTracking] handlePosition: lat/lng no finitos', lat, lng)
    return
  }

  const now = Date.now()
  const timeSinceLast = now - lastPostAt
  const distance = distanceMeters(lastReportedLat, lastReportedLng, lat, lng)

  if (timeSinceLast < MIN_INTERVAL_MS && distance < MIN_DISTANCE_METERS) {
    console.log(
      '[driverTracking] omitido por throttle (intervalo/distancia)',
      { timeSinceLast, distance, MIN_INTERVAL_MS, MIN_DISTANCE_METERS }
    )
    return
  }

  const accuracyRaw = coords.accuracy
  const accuracyMeters =
    accuracyRaw != null && Number.isFinite(accuracyRaw) && accuracyRaw >= 0 ? accuracyRaw : null

  const payload = {
    latitude: lat,
    longitude: lng,
    recordedAt: new Date(position.timestamp || now).toISOString(),
    accuracyMeters,
    speedMps: speedMpsForApi(coords.speed),
    provider: isNative() ? 'capacitor_geolocation' : 'browser_geolocation',
  }

  console.log('[driverTracking] Position aceptada → encolar POST', lat, lng, 'doc=', numeroDocumento)

  lastPostAt = now
  lastReportedLat = lat
  lastReportedLng = lng

  void postLocation(numeroDocumento, payload)
}

async function checkPermissionWeb() {
  if (!navigator.geolocation) {
    console.warn('[driverTracking] checkPermissionWeb: no navigator.geolocation')
    return { granted: false, reason: 'no_geolocation' }
  }

  if (navigator.permissions?.query) {
    try {
      const result = await navigator.permissions.query({ name: 'geolocation' })
      console.log('[driverTracking] checkPermissionWeb: permissions.query state=', result?.state)
      if (result.state === 'denied') {
        return { granted: false, reason: 'denied' }
      }
    } catch (err) {
      console.error('[driverTracking] checkPermissionWeb: permissions.query error:', err?.message || err)
    }
  } else {
    console.log('[driverTracking] checkPermissionWeb: sin permissions.query, se asume OK hasta watch')
  }

  return { granted: true }
}

async function checkPermissionNative() {
  try {
    const status = await Geolocation.checkPermissions()
    console.log('[driverTracking] checkPermissions:', JSON.stringify(status))
    if (nativePermissionOk(status)) return { granted: true }

    console.log('[driverTracking] requestPermissions…')
    const req = await Geolocation.requestPermissions()
    console.log('[driverTracking] requestPermissions resultado:', JSON.stringify(req))
    if (nativePermissionOk(req)) return { granted: true }

    return { granted: false, reason: 'denied' }
  } catch (err) {
    console.error('[driverTracking] Error en check/requestPermissions nativo:', err?.message || err)
    return { granted: false, reason: 'error', error: err?.message }
  }
}

export async function startDriverLocationTracking(numeroDocumento) {
  console.log('[driverTracking] start() llamado con doc:', numeroDocumento)
  console.log('[driverTracking] isNativePlatform:', Capacitor.isNativePlatform?.())

  const doc = String(numeroDocumento ?? '').trim()
  if (!doc) {
    console.warn('[driverTracking] numeroDocumento requerido (vacío tras trim)')
    return false
  }

  if (watchId !== null) {
    console.warn('[driverTracking] Ya hay tracking activo, deteniendo el previo. watchId=', watchId)
    await stopDriverLocationTracking()
  }

  const perm = isNative() ? await checkPermissionNative() : await checkPermissionWeb()
  console.log('[driverTracking] resultado permisos:', JSON.stringify(perm))

  if (!perm.granted) {
    console.warn('[driverTracking] Permiso de ubicación no concedido:', perm.reason, perm.error ?? '')
    return false
  }

  currentOrder = doc
  lastPostAt = 0
  lastReportedLat = null
  lastReportedLng = null
  console.log('[driverTracking] estado inicial tracking: currentOrder=', currentOrder)

  try {
    if (isNative()) {
      console.log('[driverTracking] Iniciando Geolocation.watchPosition (nativo)…')
      watchId = await Geolocation.watchPosition(
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 5000,
          minimumUpdateInterval: 5000,
          interval: 15000,
        },
        (position, err) => {
          if (err) {
            console.error('[driverTracking] Error en watch callback (nativo):', err?.message || err)
            return
          }
          if (!position) {
            console.warn('[driverTracking] Position vacía en callback (nativo)')
            return
          }
          console.log(
            '[driverTracking] Position recibida (nativo):',
            position.coords?.latitude,
            position.coords?.longitude
          )
          if (currentOrder !== doc) {
            console.warn('[driverTracking] currentOrder !== doc, ignorando. currentOrder=', currentOrder, 'doc=', doc)
            return
          }
          handlePosition(doc, position)
        }
      )
      console.log('[driverTracking] watchId (nativo):', watchId)
    } else {
      console.log('[driverTracking] Iniciando navigator.geolocation.watchPosition (web)…')
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          if (!position) {
            console.warn('[driverTracking] Position vacía en callback (web)')
            return
          }
          console.log(
            '[driverTracking] Position recibida (web):',
            position.coords?.latitude,
            position.coords?.longitude
          )
          if (currentOrder !== doc) {
            console.warn('[driverTracking] currentOrder !== doc (web), ignorando. currentOrder=', currentOrder, 'doc=', doc)
            return
          }
          handlePosition(doc, position)
        },
        (err) => {
          console.error('[driverTracking] Browser watchPosition error:', err?.message || err, err)
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 5000,
        }
      )
      console.log('[driverTracking] watchId (web):', watchId)
    }

    console.log(`[driverTracking] Iniciado (${isNative() ? 'nativo' : 'web'}) para pedido ${doc}`)
    return true
  } catch (err) {
    console.error('[driverTracking] Error al iniciar watchPosition:', err?.message || err)
    watchId = null
    currentOrder = null
    return false
  }
}

export async function stopDriverLocationTracking() {
  console.log('[driverTracking] stop() llamado, watchId:', watchId, 'currentOrder:', currentOrder)
  if (watchId === null) {
    console.log('[driverTracking] stop(): watchId ya null, nada que limpiar')
    return
  }

  try {
    if (isNative()) {
      console.log('[driverTracking] clearWatch (nativo) id=', watchId)
      await Geolocation.clearWatch({ id: watchId })
    } else {
      console.log('[driverTracking] clearWatch (web) id=', watchId)
      navigator.geolocation.clearWatch(watchId)
    }
    console.log('[driverTracking] Detenido OK (orden era', currentOrder, ')')
  } catch (err) {
    console.error('[driverTracking] Error al detener watch:', err?.message || err)
  } finally {
    watchId = null
    currentOrder = null
    lastPostAt = 0
    lastReportedLat = null
    lastReportedLng = null
    postChain = Promise.resolve()
    console.log('[driverTracking] stop() finally: estado reseteado')
  }
}

export function isDriverLocationTracking() {
  return watchId !== null
}

export function getCurrentTrackingOrder() {
  return currentOrder
}
