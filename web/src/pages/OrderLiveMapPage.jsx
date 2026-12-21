import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiFetch, getToken } from '../lib/api'
import { extractLatLngFromGoogleMapsLink } from '../lib/googleMapsLink.js'
import { getGoogleMapsApiKey, loadGoogleMapsApi } from '../lib/googleMapsLoader.js'
import {
  distanceMeters,
  filterTimelinePoints,
  projectPointOnPolyline,
  shouldAcceptGpsPoint,
  splitRouteByProgress,
} from '../lib/mapTrackingGeo.js'
import { getSyncedNowMs } from '../lib/serverTime.js'
import './order-live-map.css'

const ORDERS_LIMIT = 200
const MY_LOCATION_RADIUS_KM = 0.5
/** Si la geolocalización no responde a tiempo, centrar en la última ubicación del pedido (si existe). */
const GEO_FALLBACK_MS = 10_000
const ORDER_FALLBACK_RADIUS_KM = 0.5
const MAX_ROUTE_SNAP_METERS = 80
const MARKER_MOVE_IGNORE_METERS_LITE = 8
const MARKER_MOVE_IGNORE_METERS_FULL = 4
const AUTO_PAN_MIN_MOVE_METERS_LITE = 14
const AUTO_PAN_MIN_MOVE_METERS_FULL = 8
const GPS_MAX_ACCURACY_METERS = Math.max(10, Number(import.meta.env.VITE_GPS_MAX_ACCURACY_M ?? 40))
const MAP_AUTO_LOCATE = ['1', 'true', 'yes', 'on'].includes(
  String(import.meta.env.VITE_MAP_AUTO_LOCATE ?? 'false').trim().toLowerCase()
)

/**
 * WebSocket de tracking en vivo (mismo host que la web en LAN; puerto = API de realtime).
 * - `VITE_PUBLIC_TRACKING_WS_URL=off` (o `false` / `0`) → no abrir WebSocket.
 * - Si en `.env` pones la URL completa, se usa tal cual.
 * - Si no defines la variable: mismo origen `ws(s)://<host de la página>/ws/public-tracking`
 *   (Vite en dev y nginx en Docker proxya /ws/ hacia la API local, que monta
 *   el WebSocket en su mismo puerto HTTP). En Capacitor define la URL completa.
 */
function getWsBase() {
  const raw = import.meta.env.VITE_PUBLIC_TRACKING_WS_URL
  if (raw !== undefined && raw !== null) {
    const s = String(raw).trim()
    if (s === '' || s === '0') return null
    const low = s.toLowerCase()
    if (low === 'off' || low === 'false' || low === 'no') return null
    return s
  }
  if (typeof window !== 'undefined' && window.location?.host) {
    const { host, protocol } = window.location
    return `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/ws/public-tracking`
  }
  return 'ws://127.0.0.1:3333/ws/public-tracking'
}

function shouldUseLiteAnimations() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
  const ua = String(navigator.userAgent ?? '')
  const isAndroid = /android/i.test(ua)
  const isCapacitorWebView = Boolean(window?.Capacitor)
  return reducedMotion || isAndroid || isCapacitorWebView
}

/**
 * (0,0) y casi cero: en la práctica es “sin GPS”, null coercido o basura; no son ubicaciones reales
 * de depósito/reparto en este producto. Mostrarlos dispara un fitBounds o pan que cruza el Atlántico.
 */
function isPlausibleLatLng(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false
  if (Math.abs(lat) < 1e-5 && Math.abs(lng) < 1e-5) return false
  return true
}

function toLatLng(location) {
  if (!location) return null
  const lat = Number(location.latitude)
  const lng = Number(location.longitude)
  if (!isPlausibleLatLng(lat, lng)) return null
  return { lat, lng }
}

function toTrackingPoint(location) {
  const point = toLatLng(location)
  if (!point) return null
  const accuracy = Number(location?.accuracyMeters ?? location?.accuracy)
  const speed = Number(location?.speedMps ?? location?.speed)
  return {
    ...point,
    recordedAt: location?.recordedAt ?? null,
    accuracyMeters: Number.isFinite(accuracy) ? accuracy : null,
    speedMps: Number.isFinite(speed) ? speed : null,
    timestampMs: Date.parse(String(location?.recordedAt ?? location?.timestamp ?? location?.time ?? '')),
  }
}

function fitMapToRadiusKm(map, google, point, radiusKm = MY_LOCATION_RADIUS_KM) {
  if (!map || !google?.maps || !point) return
  const safeRadiusKm = Number.isFinite(Number(radiusKm)) ? Number(radiusKm) : MY_LOCATION_RADIUS_KM
  const normalizedRadiusKm = Math.max(0.05, safeRadiusKm)
  const circle = new google.maps.Circle({
    center: point,
    radius: normalizedRadiusKm * 1000,
  })
  const bounds = circle.getBounds()
  if (!bounds) {
    map.panTo(point)
    return
  }
  map.fitBounds(bounds, 10)
}

function waitMs(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function fmtDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleString('es-VE')
}

function formatDriverDayLabel(d) {
  if (!d || typeof d !== 'object') return ''
  const n = typeof d.fullName === 'string' ? d.fullName.trim() : ''
  if (n) return n
  if (d.email) return String(d.email)
  return d.userId != null ? `Usuario #${d.userId}` : ''
}

/** Texto tipo “hace 12 min” para la tarjeta resumida del mapa. */
function formatRelativeSince(iso, nowMs) {
  if (!iso) return '—'
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return '—'
  const diffMs = Math.max(0, nowMs - t)
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return 'Ahora'
  if (diffMin < 60) return `Hace ${diffMin} min`
  const diffH = Math.floor(diffMin / 60)
  if (diffH < 48) return `Hace ${diffH} h`
  const diffD = Math.floor(diffH / 24)
  return `Hace ${diffD} d`
}

function statusPillLabel(status) {
  const n = Number(status)
  if (n === 1) return 'ON THE WAY'
  if (n === 2) return 'RECEIVED'
  return 'PENDING'
}

function IconLocate() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden>
      <path
        fill="currentColor"
        d="M12 2a1 1 0 011 1v1.06A8.002 8.002 0 0119.94 11H21a1 1 0 110 2h-1.06A8.002 8.002 0 0113 19.94V21a1 1 0 11-2 0v-1.06A8.002 8.002 0 014.06 13H3a1 1 0 110-2h1.06A8.002 8.002 0 0111 4.06V3a1 1 0 011-1zm0 4a6 6 0 100 12 6 6 0 000-12zm0 3a3 3 0 110 6 3 3 0 010-6z"
      />
    </svg>
  )
}

function IconBack() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden>
      <path
        fill="currentColor"
        d="M11.67 3.3a1 1 0 010 1.4L5.41 11H20a1 1 0 110 2H5.41l6.26 6.3a1 1 0 01-1.42 1.4l-7.92-8a1 1 0 010-1.4l7.92-8a1 1 0 011.42 0z"
      />
    </svg>
  )
}

function IconRoute() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        fill="currentColor"
        d="M18.5 3A2.5 2.5 0 1021 5.5 2.5 2.5 0 0018.5 3zm0 1.5a1 1 0 11-1 1 1 1 0 011-1zM6 6a3 3 0 103 3 3 3 0 00-3-3zm0 1.5A1.5 1.5 0 114.5 9 1.5 1.5 0 016 7.5zM6 15a3 3 0 103 3 3 3 0 00-3-3zm0 1.5A1.5 1.5 0 114.5 18 1.5 1.5 0 016 16.5zM9 9.75h3a2.25 2.25 0 010 4.5h-1a.75.75 0 000 1.5h1a3.75 3.75 0 000-7.5H9a.75.75 0 000 1.5z"
      />
    </svg>
  )
}

function subscribeIsNarrowMobile(mq, callback) {
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}

function getIsNarrowMobile() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches
}

function pickDefaultOrderDoc(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return ''
  const firstInProgress = rows.find((o) => Number(o?.status) === 1)
  return firstInProgress ? String(firstInProgress.numeroDocumento ?? '').trim() : ''
}

function OlmMapRouteLegend({ variant = 'map' }) {
  const className = variant === 'head' ? 'olm-map-legend olm-map-legend--in-head' : 'olm-map-legend'
  return (
    <div className={className} aria-label="Leyenda de ruta">
      <span className="olm-map-legend__item">
        <i className="olm-map-legend__dot is-origin" aria-hidden />
        Origen
      </span>
      <span className="olm-map-legend__item">
        <i className="olm-map-legend__dot is-destination" aria-hidden />
        Destino
      </span>
      <span className="olm-map-legend__item">
        <i className="olm-map-legend__dot is-vehicle" aria-hidden />
        Unidad
      </span>
      <span className="olm-map-legend__item">
        <i className="olm-map-legend__dot is-me" aria-hidden />
        Mi ubicación
      </span>
    </div>
  )
}

export default function OrderLiveMapPage() {
  const { numeroDocumento } = useParams()
  const initialDoc = useMemo(() => decodeURIComponent(String(numeroDocumento ?? '').trim()), [numeroDocumento])
  const [error, setError] = useState('')
  const [orders, setOrders] = useState([])
  const [search, setSearch] = useState('')
  const [selectedDoc, setSelectedDoc] = useState(initialDoc)
  /** Móvil: cajón de lista de pedidos */
  const [mobileOrdersOpen, setMobileOrdersOpen] = useState(false)
  /** Móvil: panel inferior de detalle expandido (por defecto solo “peek”) */
  const [mobileDetailExpanded, setMobileDetailExpanded] = useState(false)
  const [isNarrowMobile, setIsNarrowMobile] = useState(getIsNarrowMobile)
  const [selectedLocation, setSelectedLocation] = useState(null)
  const [timelinePoints, setTimelinePoints] = useState([])
  const [meta, setMeta] = useState(null)
  const [wsConnected, setWsConnected] = useState(false)
  const [mapsReady, setMapsReady] = useState(false)
  const [mapLoadingMessage, setMapLoadingMessage] = useState('Cargando Google Maps…')
  const [mapLoadVersion, setMapLoadVersion] = useState(0)
  const [nowMs, setNowMs] = useState(() => getSyncedNowMs())
  const [liteAnimations] = useState(() => shouldUseLiteAnimations())
  const [myLocation, setMyLocation] = useState(null)
  const [followMyLocation, setFollowMyLocation] = useState(false)
  const [locationLoading, setLocationLoading] = useState(false)
  const [locationLoadingLabel, setLocationLoadingLabel] = useState('Resolviendo ubicación…')
  /** Si el API no trae lat/lng, se obtiene con Geocoder (dirección) o parseando el enlace. */
  const [clientDestinationPoint, setClientDestinationPoint] = useState(null)
  const [plannedRoutePoints, setPlannedRoutePoints] = useState([])
  const [routeMode, setRouteMode] = useState('none')
  const [wsStatus, setWsStatus] = useState('disconnected')

  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const originMarkerRef = useRef(null)
  const destinationMarkerRef = useRef(null)
  const myMarkerRef = useRef(null)
  const routeRef = useRef(null)
  const plannedRouteRef = useRef(null)
  const plannedDoneRouteRef = useRef(null)
  const directionsRendererRef = useRef(null)
  const routeAnimRef = useRef(0)
  const markerAnimFrameRef = useRef(0)
  const lastAutoPanPointRef = useRef(null)
  const myWatchIdRef = useRef(null)
  const autoLocateRunRef = useRef(false)
  const mapHostRef = useRef(null)
  const googleApiKey = useMemo(() => getGoogleMapsApiKey(), [])
  const geoFallbackTimerRef = useRef(null)
  const geoSessionPendingRef = useRef(false)
  const orderFallbackPointRef = useRef(null)
  const geoLocateSessionRef = useRef(0)
  const reconnectTimerRef = useRef(null)
  const reconnectAttemptRef = useRef(0)
  const wsLastEventTimeRef = useRef(0)
  const wsLastEventIdRef = useRef('')

  const inProgressOrders = useMemo(() => orders.filter((o) => Number(o.status) === 1), [orders])

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return inProgressOrders
    return inProgressOrders.filter((o) => {
      const doc = String(o.numeroDocumento ?? '').toLowerCase()
      const desc = String(o.descripcionPedido ?? '').toLowerCase()
      const veh = String(o.vehicleId ?? '').toLowerCase()
      return doc.includes(q) || desc.includes(q) || veh.includes(q)
    })
  }, [inProgressOrders, search])

  const selectedOrder =
    inProgressOrders.find((o) => String(o.numeroDocumento) === String(selectedDoc)) ?? null

  /** Fila del pedido en el listado (cualquier estado), para orígen/destino en el mapa aunque aún no haya ubicación en vivo. */
  const orderForSelectedDoc = useMemo(
    () => orders.find((o) => String(o.numeroDocumento) === String(selectedDoc)) ?? null,
    [orders, selectedDoc],
  )

  /** Incluye pedidos no “en proceso” (p. ej. URL /mapa/:doc) para el panel y la leyenda; el listado sigue mostrando solo en proceso. */
  const panelOrder = selectedOrder ?? orderForSelectedDoc

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)')
    const onChange = () => setIsNarrowMobile(mq.matches)
    onChange()
    return subscribeIsNarrowMobile(mq, onChange)
  }, [])

  useEffect(() => {
    if (!isNarrowMobile) {
      setMobileOrdersOpen(false)
      setMobileDetailExpanded(false)
    }
  }, [isNarrowMobile])

  useEffect(() => {
    if (!panelOrder) setMobileDetailExpanded(false)
  }, [panelOrder])

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(getSyncedNowMs()), 30000)
    return () => window.clearInterval(id)
  }, [])

  const trackingFilterOptions = useMemo(
    () => ({
      maxAccuracyMeters: GPS_MAX_ACCURACY_METERS,
      baseMinDistanceMeters: 12,
      movingMinDistanceMeters: 10,
      movingMinIntervalMs: 5000,
      stationaryMinDistanceMeters: 20,
      stationaryMinIntervalMs: 15000,
      stationarySpeedMps: 0.5,
    }),
    []
  )

  const filteredTimelinePoints = useMemo(
    () => filterTimelinePoints(timelinePoints, trackingFilterOptions),
    [timelinePoints, trackingFilterOptions]
  )

  /** Último punto del historial filtrado; respaldo en mapa si aún no hay señal en vivo. */
  const lastTimelinePoint = useMemo(
    () => (filteredTimelinePoints.length > 0 ? filteredTimelinePoints[filteredTimelinePoints.length - 1] : null),
    [filteredTimelinePoints],
  )
  const unitMapPoint = useMemo(() => {
    const raw = selectedLocation ?? lastTimelinePoint
    if (!raw) return null
    return isPlausibleLatLng(raw.lat, raw.lng) ? raw : null
  }, [selectedLocation, lastTimelinePoint])

  const originPoint = useMemo(() => {
    const lat = Number(meta?.origin?.latitude ?? panelOrder?.originLat)
    const lng = Number(meta?.origin?.longitude ?? panelOrder?.originLng)
    if (!isPlausibleLatLng(lat, lng)) return null
    return { lat, lng }
  }, [meta?.origin?.latitude, meta?.origin?.longitude, panelOrder?.originLat, panelOrder?.originLng])

  const serverDestinationPoint = useMemo(() => {
    const lat = Number(meta?.destination?.latitude ?? panelOrder?.destinationLat)
    const lng = Number(meta?.destination?.longitude ?? panelOrder?.destinationLng)
    if (!isPlausibleLatLng(lat, lng)) return null
    return { lat, lng }
  }, [
    meta?.destination?.latitude,
    meta?.destination?.longitude,
    panelOrder?.destinationLat,
    panelOrder?.destinationLng,
  ])

  const destinationPoint = useMemo(() => {
    const p = serverDestinationPoint ?? clientDestinationPoint
    if (!p) return null
    return isPlausibleLatLng(p.lat, p.lng) ? p : null
  }, [serverDestinationPoint, clientDestinationPoint])
  const effectiveUnitMapPoint = useMemo(() => {
    if (unitMapPoint) return unitMapPoint
    if (Number(panelOrder?.status) === 1 && originPoint) return originPoint
    return null
  }, [unitMapPoint, panelOrder?.status, originPoint])

  useEffect(() => {
    if (!mapsReady || !window.google?.maps?.Geocoder) return undefined

    const latS = Number(meta?.destination?.latitude ?? panelOrder?.destinationLat)
    const lngS = Number(meta?.destination?.longitude ?? panelOrder?.destinationLng)
    if (isPlausibleLatLng(latS, lngS)) {
      setClientDestinationPoint(null)
      return undefined
    }

    const mapsLink = String(
      meta?.destination?.mapsLink ?? panelOrder?.destinationMapsLink ?? '',
    ).trim()
    const fromLink = extractLatLngFromGoogleMapsLink(mapsLink)
    if (fromLink) {
      setClientDestinationPoint(fromLink)
      return undefined
    }

    const address = String(
      meta?.destination?.address ??
        panelOrder?.direccionDestino ??
        panelOrder?.destinationAddress ??
        panelOrder?.hasta ??
        panelOrder?.destination ??
        '',
    ).trim()
    if (!address) {
      setClientDestinationPoint(null)
      return undefined
    }

    const geocoder = new window.google.maps.Geocoder()
    let cancelled = false
    geocoder.geocode({ address, region: 've' }, (results, status) => {
      if (cancelled) return
      if (status === 'OK' && results?.[0]?.geometry?.location) {
        const loc = results[0].geometry.location
        setClientDestinationPoint({ lat: loc.lat(), lng: loc.lng() })
      } else {
        setClientDestinationPoint(null)
      }
    })
    return () => {
      cancelled = true
    }
  }, [
    mapsReady,
    selectedDoc,
    meta?.destination?.latitude,
    meta?.destination?.longitude,
    meta?.destination?.address,
    meta?.destination?.mapsLink,
    panelOrder?.destinationLat,
    panelOrder?.destinationLng,
    panelOrder?.destinationAddress,
    panelOrder?.direccionDestino,
    panelOrder?.destinationMapsLink,
    panelOrder?.hasta,
    panelOrder?.destination,
  ])

  const unitProjection = useMemo(
    () => projectPointOnPolyline(plannedRoutePoints, effectiveUnitMapPoint),
    [plannedRoutePoints, effectiveUnitMapPoint]
  )
  const snappedUnitMapPoint = useMemo(() => {
    if (!effectiveUnitMapPoint) return null
    if (!unitProjection?.projected) return effectiveUnitMapPoint
    if (unitProjection.distanceToPathMeters <= MAX_ROUTE_SNAP_METERS) return unitProjection.projected
    return effectiveUnitMapPoint
  }, [effectiveUnitMapPoint, unitProjection])
  const routeProgress = useMemo(() => {
    if (!unitProjection) return null
    return {
      travelledKm: unitProjection.travelledKm,
      remainingKm: unitProjection.remainingKm,
      totalKm: unitProjection.totalKm,
      progressPct: unitProjection.progressPct,
    }
  }, [unitProjection])
  const routeSplit = useMemo(
    () => splitRouteByProgress(plannedRoutePoints, routeProgress?.travelledKm ?? 0),
    [plannedRoutePoints, routeProgress?.travelledKm]
  )
  const remainingKm = routeProgress?.remainingKm ?? null
  const speedMps = Number(meta?.speedMps ?? 0)
  const etaMinutes =
    speedMps > 0 && remainingKm != null
      ? Math.max(1, Math.round((remainingKm * 1000) / speedMps / 60))
      : null
  const lastReportRelative = useMemo(
    () => formatRelativeSince(meta?.recordedAt, nowMs),
    [meta?.recordedAt, nowMs]
  )
  const positionShort = snappedUnitMapPoint
    ? `${snappedUnitMapPoint.lat.toFixed(4)}, ${snappedUnitMapPoint.lng.toFixed(4)}${
        !selectedLocation && lastTimelinePoint ? ' · hist.' : !unitMapPoint ? ' · aprox.' : ''
      }`
    : 'Sin señal'
  const usingApproxVehiclePosition = Boolean(
    !selectedLocation && effectiveUnitMapPoint && Number(panelOrder?.status) === 1
  )
  const originLabel =
    meta?.origin?.address ??
    meta?.origin?.name ??
    panelOrder?.direccionOrigen ??
    panelOrder?.originAddress ??
    panelOrder?.originName ??
    panelOrder?.originDepotCode ??
    panelOrder?.desde ??
    panelOrder?.origin ??
    'Sin origen indicado'
  const destinationLabel =
    meta?.destination?.address ??
    panelOrder?.direccionDestino ??
    panelOrder?.destinationAddress ??
    panelOrder?.hasta ??
    panelOrder?.destination ??
    'Sin destino indicado'
  const originHasTextData = originLabel !== 'Sin origen indicado'
  const destinationHasTextData = destinationLabel !== 'Sin destino indicado'
  const isOffRoute = Boolean(
    unitProjection &&
      unitProjection.distanceToPathMeters > MAX_ROUTE_SNAP_METERS &&
      plannedRoutePoints.length > 1 &&
      selectedLocation
  )

  const transportVehicle = meta?.vehicle ?? panelOrder?.vehicle ?? null
  const transportClaimedBy = meta?.claimedBy ?? panelOrder?.claimedBy ?? null
  const transportDriversDay = useMemo(() => {
    if (Array.isArray(meta?.vehicleDriversOnTransportDay)) return meta.vehicleDriversOnTransportDay
    if (Array.isArray(panelOrder?.vehicleDriversOnTransportDay)) {
      return panelOrder.vehicleDriversOnTransportDay
    }
    return []
  }, [meta?.vehicleDriversOnTransportDay, panelOrder?.vehicleDriversOnTransportDay])

  /** Evita repetir el mismo nombre que “Tomó el pedido” en la fila de turno del día. */
  const transportDriversExcludingClaimer = useMemo(() => {
    if (!Array.isArray(transportDriversDay) || transportDriversDay.length === 0) return []
    const cid = transportClaimedBy?.id
    if (cid == null) return transportDriversDay
    const c = Number(cid)
    if (!Number.isFinite(c)) return transportDriversDay
    return transportDriversDay.filter((d) => d && Number(d.userId) !== c)
  }, [transportDriversDay, transportClaimedBy])

  const showTransportCrewPanel = Boolean(
    transportVehicle ||
      transportClaimedBy ||
      transportDriversDay.length > 0 ||
      meta?.vehicleId != null ||
      panelOrder?.vehicleId != null,
  )

  useEffect(() => {
    orderFallbackPointRef.current = snappedUnitMapPoint ?? originPoint ?? destinationPoint ?? null
  }, [snappedUnitMapPoint, originPoint, destinationPoint])

  useEffect(() => {
    lastAutoPanPointRef.current = null
  }, [selectedDoc, trackingFilterOptions])

  useEffect(() => {
    return () => {
      if (geoFallbackTimerRef.current != null) {
        window.clearTimeout(geoFallbackTimerRef.current)
        geoFallbackTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!mapHostRef.current || mapRef.current) return undefined
    let disposed = false
    const previousAuthFailureHandler = window.gm_authFailure
    setMapsReady(false)
    setMapLoadingMessage('Cargando Google Maps…')
    setError('')

    window.gm_authFailure = () => {
      setError(
        'Google Maps rechazó la API key (gm_authFailure). Revisa restricciones de la clave en Google Cloud para uso desde WebView/Capacitor.'
      )
    }

    async function bootMapWithRetry() {
      const delays = [0, 800, 1800]
      let lastError = null
      for (let i = 0; i < delays.length; i += 1) {
        if (disposed) return
        if (delays[i] > 0) {
          setMapLoadingMessage(`Reintentando carga del mapa (${i + 1}/${delays.length})…`)
          await waitMs(delays[i])
        }
        try {
          const google = await loadGoogleMapsApi(googleApiKey)
          if (disposed || !mapHostRef.current || mapRef.current) return
          const map = new google.maps.Map(mapHostRef.current, {
            center: { lat: 10.4806, lng: -66.9036 },
            zoom: 12,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
          })
          mapRef.current = map
          setMapsReady(true)
          setMapLoadingMessage('Mapa listo')
          return
        } catch (err) {
          lastError = err
        }
      }
      if (!disposed) {
        setMapLoadingMessage('No se pudo cargar Google Maps.')
        setError(
          lastError instanceof Error
            ? lastError.message.includes('Falta VITE_GOOGLE_MAPS_API_KEY')
              ? lastError.message
              : `${lastError.message} Verifica conexión y permisos de la API key en Google Cloud.`
            : 'No se pudo cargar Google Maps'
        )
      }
    }

    void bootMapWithRetry()

    return () => {
      disposed = true
      if (previousAuthFailureHandler) {
        window.gm_authFailure = previousAuthFailureHandler
      } else {
        delete window.gm_authFailure
      }
      mapRef.current = null
      markerRef.current = null
      originMarkerRef.current = null
      destinationMarkerRef.current = null
      routeRef.current = null
      plannedRouteRef.current = null
      plannedDoneRouteRef.current = null
      if (directionsRendererRef.current) {
        directionsRendererRef.current.setMap(null)
        directionsRendererRef.current = null
      }
      myMarkerRef.current = null
      if (routeAnimRef.current) {
        window.clearInterval(routeAnimRef.current)
        routeAnimRef.current = 0
      }
      if (markerAnimFrameRef.current) {
        window.cancelAnimationFrame(markerAnimFrameRef.current)
        markerAnimFrameRef.current = 0
      }
      lastAutoPanPointRef.current = null
    }
  }, [googleApiKey, mapLoadVersion])

  /** Google Maps no redibuja solo: al cambiar tamaño del layout hay que disparar `resize`. */
  useEffect(() => {
    if (!mapsReady || !mapRef.current || !mapHostRef.current) return undefined
    const host = mapHostRef.current
    const google = window.google
    if (!google?.maps?.event) return undefined

    function triggerResize() {
      const map = mapRef.current
      if (!map || !window.google?.maps?.event) return
      window.google.maps.event.trigger(map, 'resize')
    }

    const ro = new ResizeObserver(() => {
      window.requestAnimationFrame(triggerResize)
    })
    ro.observe(host)

    window.addEventListener('resize', triggerResize)
    window.addEventListener('orientationchange', triggerResize)

    const t0 = window.setTimeout(triggerResize, 0)
    const t1 = window.setTimeout(triggerResize, 320)

    return () => {
      ro.disconnect()
      window.removeEventListener('resize', triggerResize)
      window.removeEventListener('orientationchange', triggerResize)
      window.clearTimeout(t0)
      window.clearTimeout(t1)
    }
  }, [mapsReady])

  useEffect(() => {
    if (!mapsReady || autoLocateRunRef.current || !MAP_AUTO_LOCATE) return
    autoLocateRunRef.current = true
    handleLocateMe()
    // Se ejecuta una sola vez por sesión de mapa, controlado por autoLocateRunRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapsReady])

  useEffect(() => {
    let mounted = true
    async function loadOrders() {
      try {
        const response = await apiFetch(`/api/v1/tracking/pedidos/stored?page=1&perPage=${ORDERS_LIMIT}`)
        if (!mounted) return
        const rows = Array.isArray(response?.data) ? response.data : []
        setOrders(rows)
        if (!selectedDoc) {
          const fallbackDoc = pickDefaultOrderDoc(rows)
          if (fallbackDoc) setSelectedDoc(fallbackDoc)
        } else {
          const stillExists = rows.some((o) => String(o.numeroDocumento) === String(selectedDoc))
          if (!stillExists) {
            setSelectedDoc(pickDefaultOrderDoc(rows))
          }
        }
      } catch (err) {
        if (!mounted) return
        setError(err instanceof Error ? err.message : 'No se pudieron cargar pedidos')
      }
    }
    void loadOrders()
    const id = window.setInterval(() => void loadOrders(), 15000)
    return () => {
      mounted = false
      window.clearInterval(id)
    }
  }, [selectedDoc, trackingFilterOptions])

  useEffect(() => {
    if (!selectedDoc) return
    let mounted = true
    async function loadTrackingData() {
      setError('')
      // Al cambiar de pedido, el foco vuelve al tracking del pedido seleccionado.
      setFollowMyLocation(false)
      setSelectedLocation(null)
      setLocationLoadingLabel('Cargando ubicación del pedido…')
      setLocationLoading(true)
      try {
        const [live, timeline] = await Promise.all([
          apiFetch(`/api/v1/tracking/pedidos/${encodeURIComponent(selectedDoc)}/live-location`),
          apiFetch(`/api/v1/tracking/pedidos/${encodeURIComponent(selectedDoc)}/timeline?limit=80`),
        ])
        if (!mounted) return
        setMeta({
          vehicleId: live?.vehicleId ?? orderForSelectedDoc?.vehicleId ?? selectedOrder?.vehicleId ?? null,
          recordedAt: live?.location?.recordedAt ?? null,
          speedMps: live?.location?.speedMps ?? null,
          origin: live?.origin ?? null,
          destination: live?.destination ?? null,
          vehicle: live?.vehicle ?? null,
          claimedBy: live?.claimedBy ?? null,
          vehicleDriversOnTransportDay: Array.isArray(live?.vehicleDriversOnTransportDay)
            ? live.vehicleDriversOnTransportDay
            : [],
        })
        const livePoint = toTrackingPoint(live?.location)
        const points = Array.isArray(timeline?.events)
          ? timeline.events
              .map((e) =>
                toTrackingPoint({
                  ...e?.location,
                  recordedAt: e?.location?.recordedAt ?? e?.emittedAt ?? e?.receivedAt ?? null,
                })
              )
              .filter(Boolean)
          : []
        setTimelinePoints(points.slice(-160))
        setSelectedLocation(livePoint ?? (points.length > 0 ? points[points.length - 1] : null))
      } catch (err) {
        if (!mounted) return
        setError(err instanceof Error ? err.message : 'No se pudo cargar tracking del pedido')
      } finally {
        if (mounted) setLocationLoading(false)
      }
    }
    void loadTrackingData()
    return () => {
      mounted = false
    }
  }, [
    selectedDoc,
    selectedOrder?.vehicleId,
    orderForSelectedDoc?.vehicleId,
    orderForSelectedDoc?.destinationLat,
    orderForSelectedDoc?.destinationLng,
    orderForSelectedDoc?.destinationAddress,
    orderForSelectedDoc?.destinationMapsLink,
    orderForSelectedDoc?.updatedAt,
  ])

  useEffect(() => {
    if (!selectedDoc) return undefined
    const url = getWsBase()
    if (!url) {
      setWsConnected(false)
      setWsStatus('disabled')
      return undefined
    }
    let ws = null
    let disposed = false

    const clearReconnectTimer = () => {
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current)
        reconnectTimerRef.current = null
      }
    }

    const scheduleReconnect = () => {
      if (disposed) return
      clearReconnectTimer()
      reconnectAttemptRef.current += 1
      const waitMs = Math.min(10_000, 750 * 2 ** Math.min(reconnectAttemptRef.current, 4))
      setWsStatus('reconnecting')
      reconnectTimerRef.current = window.setTimeout(connect, waitMs)
    }

    const connect = () => {
      if (disposed) return
      ws = new WebSocket(url)
      ws.onopen = () => {
        reconnectAttemptRef.current = 0
        setWsConnected(true)
        setWsStatus('connected')
        // Fase 1: el WS exige suscripción autorizada; el panel interno
        // se suscribe con su access token (el cliente final usa el token
        // público cifrado del enlace).
        ws.send(
          JSON.stringify({
            type: 'subscribe',
            accessToken: getToken(),
            numeroDocumento: selectedDoc,
          })
        )
      }
      ws.onclose = () => {
        setWsConnected(false)
        if (!disposed) scheduleReconnect()
      }
      ws.onerror = () => {
        setWsConnected(false)
        setWsStatus('reconnecting')
      }
      ws.onmessage = (ev) => {
        try {
          const envelope = JSON.parse(String(ev.data || '{}'))
          if (envelope?.type !== 'order_update') return
          if (String(envelope.numeroDocumento ?? '').trim() !== selectedDoc) return
          const event = envelope?.payload ?? {}
          const nextEventId = String(event?.eventId ?? '')
          if (nextEventId && nextEventId === wsLastEventIdRef.current) return
          const nextEventTime = Date.parse(String(event?.emittedAt ?? event?.receivedAt ?? ''))
          if (
            Number.isFinite(nextEventTime) &&
            wsLastEventTimeRef.current > 0 &&
            nextEventTime < wsLastEventTimeRef.current
          ) {
            return
          }
          if (nextEventId) wsLastEventIdRef.current = nextEventId
          if (Number.isFinite(nextEventTime)) wsLastEventTimeRef.current = nextEventTime
          const next = toTrackingPoint({
            ...event?.location,
            recordedAt: event?.location?.recordedAt ?? event?.emittedAt ?? event?.receivedAt ?? null,
          })
          if (!next) return
          setSelectedLocation(next)
          setTimelinePoints((prev) => {
            const base = prev.slice(-159)
            const last = base[base.length - 1]
            if (
              last &&
              !shouldAcceptGpsPoint(last, next, {
                ...trackingFilterOptions,
                stationaryMinIntervalMs: 10_000,
              })
            ) {
              return base
            }
            return [...base, next]
          })
          setMeta((prev) => ({
            ...prev,
            recordedAt: event?.location?.recordedAt ?? event?.receivedAt ?? new Date().toISOString(),
            speedMps: event?.location?.speedMps ?? prev?.speedMps ?? null,
          }))
        } catch {
          // ignore malformed ws payload
        }
      }
    }

    wsLastEventIdRef.current = ''
    wsLastEventTimeRef.current = 0
    connect()
    return () => {
      disposed = true
      clearReconnectTimer()
      if (ws && ws.readyState === WebSocket.OPEN) ws.close()
      setWsConnected(false)
      setWsStatus('disconnected')
    }
  }, [selectedDoc, trackingFilterOptions])

  useEffect(() => {
    if (!mapsReady || !window.google?.maps?.DirectionsService || !originPoint || !destinationPoint) {
      setPlannedRoutePoints([])
      setRouteMode('none')
      if (directionsRendererRef.current) {
        directionsRendererRef.current.setMap(null)
        directionsRendererRef.current = null
      }
      return undefined
    }
    let cancelled = false
    const directionsService = new window.google.maps.DirectionsService()
    if (!directionsRendererRef.current) {
      directionsRendererRef.current = new window.google.maps.DirectionsRenderer({
        suppressMarkers: true,
        preserveViewport: true,
        polylineOptions: {
          strokeColor: '#38bdf8',
          strokeOpacity: 0.85,
          strokeWeight: 5,
        },
      })
      directionsRendererRef.current.setMap(mapRef.current)
    }
    directionsService.route(
      {
        origin: originPoint,
        destination: destinationPoint,
        travelMode: window.google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (cancelled) return
        if (status !== 'OK' || !result?.routes?.[0]?.overview_path?.length) {
          setPlannedRoutePoints([originPoint, destinationPoint])
          setRouteMode('fallback')
          if (directionsRendererRef.current) directionsRendererRef.current.setDirections(null)
          return
        }
        if (directionsRendererRef.current) directionsRendererRef.current.setDirections(result)
        const points = result.routes[0].overview_path.map((p) => ({
          lat: p.lat(),
          lng: p.lng(),
        }))
        setPlannedRoutePoints(points)
        setRouteMode('directions')
      }
    )
    return () => {
      cancelled = true
    }
  }, [mapsReady, selectedDoc, originPoint, destinationPoint])

  useEffect(() => {
    const map = mapRef.current
    const google = window.google
    if (!map || !google?.maps) return

    if (filteredTimelinePoints.length > 1) {
      if (!routeRef.current) {
        routeRef.current = new google.maps.Polyline({
          map,
          path: filteredTimelinePoints,
          geodesic: true,
          strokeColor: '#ef4444',
          strokeOpacity: 0.95,
          strokeWeight: 3.2,
          zIndex: 3,
        })
        routeRef.current.set('icons', [
          {
            icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3.5 },
            offset: '0%',
            repeat: '12px',
          },
        ])
        if (!liteAnimations) {
          routeAnimRef.current = window.setInterval(() => {
            if (!routeRef.current) return
            const icons = routeRef.current.get('icons') || []
            const first = icons[0]
            if (!first) return
            const currentOffset = Number(String(first.offset).replace('%', '')) || 0
            const nextOffset = (currentOffset + 2) % 100
            routeRef.current.set('icons', [{ ...first, offset: `${nextOffset}%` }])
          }, 130)
        }
      } else {
        routeRef.current.setPath(filteredTimelinePoints)
      }
    } else if (routeRef.current) {
      routeRef.current.setMap(null)
      routeRef.current = null
      if (routeAnimRef.current) {
        window.clearInterval(routeAnimRef.current)
        routeAnimRef.current = 0
      }
    }

    if (routeSplit.pendingPath.length > 1) {
      if (!plannedRouteRef.current) {
        plannedRouteRef.current = new google.maps.Polyline({
          map,
          path: routeSplit.pendingPath,
          geodesic: true,
          strokeColor: '#38bdf8',
          strokeOpacity: 0.55,
          strokeWeight: 4,
          zIndex: 2,
        })
      } else {
        plannedRouteRef.current.setPath(routeSplit.pendingPath)
      }
    } else if (plannedRouteRef.current) {
      plannedRouteRef.current.setMap(null)
      plannedRouteRef.current = null
    }
    if (routeSplit.donePath.length > 1) {
      if (!plannedDoneRouteRef.current) {
        plannedDoneRouteRef.current = new google.maps.Polyline({
          map,
          path: routeSplit.donePath,
          geodesic: true,
          strokeColor: '#f97316',
          strokeOpacity: 0.95,
          strokeWeight: 5,
          zIndex: 4,
        })
      } else {
        plannedDoneRouteRef.current.setPath(routeSplit.donePath)
      }
    } else if (plannedDoneRouteRef.current) {
      plannedDoneRouteRef.current.setMap(null)
      plannedDoneRouteRef.current = null
    }

    if (originPoint) {
      if (!originMarkerRef.current) {
        originMarkerRef.current = new google.maps.Marker({
          map,
          position: originPoint,
          title: 'Origen',
          zIndex: 4,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            fillColor: '#38bdf8',
            fillOpacity: 1,
            strokeColor: '#0f172a',
            strokeWeight: 2,
            scale: 6,
          },
        })
      } else {
        originMarkerRef.current.setPosition(originPoint)
      }
    } else if (originMarkerRef.current) {
      originMarkerRef.current.setMap(null)
      originMarkerRef.current = null
    }

    if (destinationPoint) {
      if (!destinationMarkerRef.current) {
        destinationMarkerRef.current = new google.maps.Marker({
          map,
          position: destinationPoint,
          title: 'Destino',
          zIndex: 4,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            fillColor: '#4ade80',
            fillOpacity: 1,
            strokeColor: '#0f172a',
            strokeWeight: 2,
            scale: 6,
          },
        })
      } else {
        destinationMarkerRef.current.setPosition(destinationPoint)
      }
    } else if (destinationMarkerRef.current) {
      destinationMarkerRef.current.setMap(null)
      destinationMarkerRef.current = null
    }

    if (snappedUnitMapPoint) {
      if (!markerRef.current) {
        markerRef.current = new google.maps.Marker({
          map,
          position: snappedUnitMapPoint,
          title: selectedLocation
            ? `Unidad — pedido ${selectedDoc}`
            : `Unidad sin señal live (posición aproximada) — pedido ${selectedDoc}`,
          animation: liteAnimations ? null : google.maps.Animation.DROP,
          zIndex: 5,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            fillColor: '#ef4444',
            fillOpacity: 1,
            strokeColor: '#0f172a',
            strokeWeight: 2,
            scale: 6,
          },
        })
      } else {
        const marker = markerRef.current
        const fromPos = marker.getPosition()
        if (markerAnimFrameRef.current) {
          window.cancelAnimationFrame(markerAnimFrameRef.current)
          markerAnimFrameRef.current = 0
        }
        if (fromPos) {
          const start = { lat: fromPos.lat(), lng: fromPos.lng() }
          const end = { lat: snappedUnitMapPoint.lat, lng: snappedUnitMapPoint.lng }
          const deltaMeters = distanceMeters(start, end)
          const ignoreMeters = liteAnimations ? MARKER_MOVE_IGNORE_METERS_LITE : MARKER_MOVE_IGNORE_METERS_FULL
          if (Number.isFinite(deltaMeters) && deltaMeters < ignoreMeters) return
          if (liteAnimations) {
            marker.setPosition(end)
          } else {
            const startAt = performance.now()
            const durationMs = 520
            const animate = (ts) => {
              const t = Math.max(0, Math.min(1, (ts - startAt) / durationMs))
              const eased = t * (2 - t)
              marker.setPosition({
                lat: start.lat + (end.lat - start.lat) * eased,
                lng: start.lng + (end.lng - start.lng) * eased,
              })
              if (t < 1) {
                markerAnimFrameRef.current = window.requestAnimationFrame(animate)
              } else {
                markerAnimFrameRef.current = 0
              }
            }
            markerAnimFrameRef.current = window.requestAnimationFrame(animate)
          }
        } else {
          marker.setPosition(snappedUnitMapPoint)
        }
      }

      if (!followMyLocation) {
        const minPanDistanceMeters = liteAnimations ? AUTO_PAN_MIN_MOVE_METERS_LITE : AUTO_PAN_MIN_MOVE_METERS_FULL
        const shouldPan =
          !lastAutoPanPointRef.current ||
          distanceMeters(lastAutoPanPointRef.current, snappedUnitMapPoint) >= minPanDistanceMeters
        if (shouldPan) {
          map.panTo(snappedUnitMapPoint)
          if (window.innerWidth > 1100) {
            map.panBy(140, 30)
          } else if (window.innerWidth > 760) {
            map.panBy(85, 20)
          }
          if (map.getZoom() < 14) map.setZoom(14)
          lastAutoPanPointRef.current = snappedUnitMapPoint
        }
      }
    } else if (!followMyLocation && (originPoint || destinationPoint)) {
      if (originPoint && destinationPoint) {
        const bounds = new google.maps.LatLngBounds()
        bounds.extend(originPoint)
        bounds.extend(destinationPoint)
        map.fitBounds(bounds, 56)
      } else {
        const p = originPoint || destinationPoint
        map.panTo(p)
        if (map.getZoom() < 12) map.setZoom(12)
      }
    }
  }, [
    snappedUnitMapPoint,
    filteredTimelinePoints,
    selectedLocation,
    selectedDoc,
    followMyLocation,
    destinationPoint,
    originPoint,
    routeSplit.donePath,
    routeSplit.pendingPath,
    liteAnimations,
  ])

  useEffect(() => {
    const map = mapRef.current
    const google = window.google
    if (!mapsReady || !followMyLocation || !navigator.geolocation || !map || !google?.maps) return undefined

    myWatchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const point = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }
        setMyLocation(point)
        if (!myMarkerRef.current) {
          myMarkerRef.current = new google.maps.Marker({
            map,
            position: point,
            title: 'Mi ubicación',
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              fillColor: '#f8fafc',
              fillOpacity: 1,
              strokeColor: '#0ea5e9',
              strokeWeight: 2,
              scale: 8,
            },
          })
        } else {
          myMarkerRef.current.setPosition(point)
        }
        fitMapToRadiusKm(map, google, point, MY_LOCATION_RADIUS_KM)
      },
      () => {
        // Si el proveedor de red del navegador falla (403/permiso), degradar suave al tracking del pedido.
        setFollowMyLocation(false)
        if (orderFallbackPointRef.current) {
          setLocationLoadingLabel('Mostrando ubicación del pedido…')
          applyGeolocationOrderFallback()
          setError('')
          return
        }
        setLocationLoading(false)
        setError('')
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    )

    return () => {
      if (myWatchIdRef.current != null) {
        navigator.geolocation.clearWatch(myWatchIdRef.current)
        myWatchIdRef.current = null
      }
    }
  }, [mapsReady, followMyLocation])

  function clearGeoFallbackTimer() {
    if (geoFallbackTimerRef.current != null) {
      window.clearTimeout(geoFallbackTimerRef.current)
      geoFallbackTimerRef.current = null
    }
  }

  function applyGeolocationOrderFallback() {
    const map = mapRef.current
    const google = window.google
    const point = orderFallbackPointRef.current
    if (!map || !google?.maps || !point) {
      setLocationLoading(false)
      return
    }
    fitMapToRadiusKm(map, google, point, ORDER_FALLBACK_RADIUS_KM)
    setLocationLoading(false)
  }

  function handleGeolocationFailure(reason = 'unknown') {
    // Evita errores ruidosos (p.ej. 403 del proveedor de red del navegador) y vuelve al tracking del pedido.
    setFollowMyLocation(false)
    if (orderFallbackPointRef.current) {
      setLocationLoadingLabel('Mostrando ubicación del pedido…')
      applyGeolocationOrderFallback()
      setError('')
      return
    }
    setLocationLoading(false)
    setError('')
    if (reason !== 'watchPosition-error') {
      setLocationLoadingLabel('Ubicación no disponible')
    }
  }

  function handleLocateMe() {
    const map = mapRef.current
    const google = window.google
    if (!navigator.geolocation || !map || !google?.maps) {
      setError('Tu navegador no soporta geolocalización')
      return
    }
    clearGeoFallbackTimer()
    geoLocateSessionRef.current += 1
    const sessionAtStart = geoLocateSessionRef.current
    geoSessionPendingRef.current = true
    setLocationLoadingLabel('Obteniendo tu ubicación actual…')
    setLocationLoading(true)

    geoFallbackTimerRef.current = window.setTimeout(() => {
      geoFallbackTimerRef.current = null
      if (sessionAtStart !== geoLocateSessionRef.current) return
      if (!geoSessionPendingRef.current) return
      geoSessionPendingRef.current = false
      geoLocateSessionRef.current += 1
      handleGeolocationFailure('timeout')
    }, GEO_FALLBACK_MS)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (sessionAtStart !== geoLocateSessionRef.current) return
        clearGeoFallbackTimer()
        geoSessionPendingRef.current = false
        geoLocateSessionRef.current += 1
        const point = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }
        setError('')
        setMyLocation(point)
        if (!myMarkerRef.current) {
          myMarkerRef.current = new google.maps.Marker({
            map,
            position: point,
            title: 'Mi ubicación',
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              fillColor: '#f8fafc',
              fillOpacity: 1,
              strokeColor: '#0ea5e9',
              strokeWeight: 2,
              scale: 8,
            },
          })
        } else {
          myMarkerRef.current.setPosition(point)
        }
        fitMapToRadiusKm(map, google, point, MY_LOCATION_RADIUS_KM)
        setLocationLoading(false)
      },
      () => {
        if (sessionAtStart !== geoLocateSessionRef.current) return
        clearGeoFallbackTimer()
        geoSessionPendingRef.current = false
        geoLocateSessionRef.current += 1
        handleGeolocationFailure('getCurrentPosition-error')
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    )
  }

  function handleOpenRoute() {
    if (!destinationPoint) {
      setError('Aún no hay ubicación de destino para abrir ruta')
      return
    }
    const destination = `${destinationPoint.lat},${destinationPoint.lng}`
    const origin = myLocation ? `${myLocation.lat},${myLocation.lng}` : ''
    const params = new URLSearchParams({ api: '1', destination })
    if (origin) params.set('origin', origin)
    window.open(`https://www.google.com/maps/dir/?${params.toString()}`, '_blank', 'noopener,noreferrer')
  }

  const stageClassName = ['olm-stage', isNarrowMobile ? 'olm-stage--mobile' : ''].filter(Boolean).join(' ')

  const stageStyle =
    isNarrowMobile && panelOrder
      ? {
          '--olm-bottom-reserved': mobileDetailExpanded ? 'min(40vh, 300px)' : '3.5rem',
        }
      : undefined

  return (
    <div className="olm-shell">
      {error ? <div className="olm-error">{error}</div> : null}
      <div className={stageClassName} style={stageStyle}>
        <div ref={mapHostRef} className="olm-map" />
        {isNarrowMobile ? <OlmMapRouteLegend /> : null}
        {!mapsReady ? (
          <div className="olm-map-loading">
            <span>{mapLoadingMessage}</span>
            <button
              type="button"
              className="olm-map-retry-btn"
              onClick={() => {
                window.__googleMapsLoadPromise = null
                if (window.__trackingGoogleMapsReady) {
                  delete window.__trackingGoogleMapsReady
                }
                setMapLoadVersion((v) => v + 1)
              }}
            >
              Reintentar
            </button>
          </div>
        ) : null}
        {mapsReady && locationLoading ? (
          <div className="olm-location-loading" aria-live="polite">
            <div className="olm-location-loading__card">
              <div className="olm-location-loading__spinner" aria-hidden />
              <p className="olm-location-loading__label">{locationLoadingLabel}</p>
            </div>
          </div>
        ) : null}

        {isNarrowMobile && inProgressOrders.length > 0 ? (
          <button
            type="button"
            className="olm-mobile-pedidos-fab"
            onClick={() => setMobileOrdersOpen(true)}
            aria-expanded={mobileOrdersOpen}
            aria-controls="olm-pedidos-drawer"
          >
            <span className="olm-mobile-pedidos-fab__label">Pedidos</span>
            <span className="olm-mobile-pedidos-fab__count">{inProgressOrders.length}</span>
          </button>
        ) : null}

        {isNarrowMobile && mobileOrdersOpen ? (
          <button
            type="button"
            className="olm-drawer-backdrop"
            aria-label="Cerrar lista de pedidos"
            onClick={() => setMobileOrdersOpen(false)}
          />
        ) : null}

        <div className="olm-map-controls" aria-label="Controles del mapa">
          <button
            type="button"
            className={`olm-map-icon-btn${followMyLocation ? ' is-active' : ''}`}
            title={followMyLocation ? 'Desactivar seguimiento de mi ubicación' : 'Activar seguimiento de mi ubicación'}
            onClick={() => setFollowMyLocation((v) => !v)}
          >
            📍
          </button>
          <button
            type="button"
            className="olm-map-icon-btn olm-map-icon-btn--locate"
            title="Ubicar mi posición actual"
            onClick={() => {
              setFollowMyLocation(true)
              handleLocateMe()
            }}
          >
            <IconLocate />
          </button>
          <Link to="/pedidos" className="olm-map-icon-btn" title="Volver">
            <IconBack />
          </Link>
        </div>

        <aside
          id="olm-pedidos-drawer"
          className={`olm-left-panel${isNarrowMobile && mobileOrdersOpen ? ' is-drawer-open' : ''}`}
        >
          {isNarrowMobile ? (
            <div className="olm-drawer-toolbar">
              <span className="olm-drawer-toolbar__title">Pedidos en traslado</span>
              <button type="button" className="olm-drawer-toolbar__close" onClick={() => setMobileOrdersOpen(false)}>
                Cerrar
              </button>
            </div>
          ) : null}
          <div className="olm-left-head">
            <h1>Lobo.Go</h1>
            <p>Pedidos en proceso ({inProgressOrders.length})</p>
            {!isNarrowMobile ? <OlmMapRouteLegend variant="head" /> : null}
          </div>
          <div className="olm-left-search">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por doc, descripción o MC"
            />
          </div>
          <div className="olm-order-list">
            {filteredOrders.length === 0 ? (
              <div className="olm-empty-state">
                <img src="/favicon.png" alt="" aria-hidden className="olm-empty-logo" />
                <p className="olm-empty-title">Sin pedidos en tracking</p>
                <p className="olm-empty-sub">Cuando un pedido pase a en proceso aparecerá aquí.</p>
              </div>
            ) : (
              filteredOrders.map((order) => {
                const selected = String(order.numeroDocumento) === String(selectedDoc)
                const st = Number(order.status)
                const amount = Number(order?.montoTotal)
                const showAmount = Number.isFinite(amount)
                return (
                  <div key={order.id} className={`olm-order-stack${selected ? ' is-active' : ''}`}>
                    <button
                      type="button"
                      className="olm-order-item"
                      onClick={() => {
                        setFollowMyLocation(false)
                        setSelectedDoc(String(order.numeroDocumento))
                        setMobileOrdersOpen(false)
                      }}
                    >
                      <div className="olm-order-item__row">
                        <strong className="olm-order-item__title">
                          {order.descripcionPedido || `Pedido ${order.numeroDocumento}`}
                        </strong>
                        <span
                          className={`olm-order-status-pill${st === 2 ? ' olm-order-status-pill--received' : ''}`}
                        >
                          {statusPillLabel(order.status)}
                        </span>
                      </div>
                      <div className="olm-order-item__sub">
                        <span className="olm-order-item__doc">Doc #{order.numeroDocumento}</span>
                        {showAmount ? (
                          <span className="olm-order-item__amount">
                            ${amount.toLocaleString('es-VE', { maximumFractionDigits: 2 })}
                          </span>
                        ) : null}
                        {order.vehicleId != null && String(order.vehicleId).trim() !== '' ? (
                          <span className="olm-order-item__chip">MC {order.vehicleId}</span>
                        ) : null}
                      </div>
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </aside>

        {panelOrder ? (
          <section
            className={[
              'olm-bottom-panel',
              isNarrowMobile ? 'olm-bottom-panel--mobile' : '',
              isNarrowMobile && !mobileDetailExpanded ? 'is-collapsed' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-label="Detalle del pedido seleccionado"
          >
            {isNarrowMobile ? (
              <button
                type="button"
                className="olm-bottom-panel__grab"
                aria-expanded={mobileDetailExpanded}
                onClick={() => setMobileDetailExpanded((v) => !v)}
              >
                <span className="olm-bottom-panel__grab-bar" aria-hidden />
                <span className="olm-bottom-panel__grab-row">
                  <span className="olm-bottom-panel__grab-main">
                    <span className="olm-bottom-panel__grab-doc">#{panelOrder.numeroDocumento}</span>
                    <span
                      className={`olm-order-status-pill${Number(panelOrder.status) === 2 ? ' olm-order-status-pill--received' : ''}`}
                    >
                      {statusPillLabel(panelOrder.status)}
                    </span>
                  </span>
                  <span className="olm-bottom-panel__grab-hint">{mobileDetailExpanded ? 'Ocultar' : 'Detalle'}</span>
                </span>
              </button>
            ) : null}
            <div className="olm-bottom-panel__body olm-bottom-panel__body--compact">
              <div className="olm-track-bar olm-track-bar--secondary olm-track-bar--split" aria-label="Pedido y estado de conexión">
                {!isNarrowMobile ? (
                  <div className="olm-track-bar__main">
                    <span className="olm-track-bar__eyebrow">Pedido</span>
                    <div className="olm-track-bar__title-row">
                      <strong className="olm-track-bar__doc">#{panelOrder?.numeroDocumento ?? selectedDoc ?? '—'}</strong>
                      <span
                        className={`olm-order-status-pill${Number(panelOrder?.status) === 2 ? ' olm-order-status-pill--received' : ''}`}
                      >
                        {statusPillLabel(panelOrder?.status)}
                      </span>
                    </div>
                  </div>
                ) : null}
                <div className="olm-track-status-row" role="status" aria-label="Estado de ruta y conexión">
                  <div className="olm-track-route-chips olm-track-route-chips--secondary">
                    <span className={`olm-track-route-chip${originPoint ? ' is-ready' : ' is-pending'}`}>
                      {originPoint ? 'Origen GPS' : 'Origen pend.'}
                    </span>
                    <span className={`olm-track-route-chip${destinationPoint ? ' is-ready' : ' is-pending'}`}>
                      {destinationPoint ? 'Destino GPS' : 'Destino pend.'}
                    </span>
                    <span
                      className={`olm-track-route-chip ${
                        routeMode === 'directions' ? 'is-ready' : routeMode === 'fallback' ? 'is-pending' : ''
                      }`}
                      title={
                        routeMode === 'fallback'
                          ? 'Directions no disponible. Se usa ruta directa origen-destino.'
                          : 'Estado de la ruta calculada'
                      }
                    >
                      {routeMode === 'directions'
                        ? 'Ruta real'
                        : routeMode === 'fallback'
                          ? 'Ruta fallback'
                          : 'Ruta pend.'}
                    </span>
                    {usingApproxVehiclePosition ? (
                      <span
                        className="olm-track-route-chip is-pending"
                        title="No hay GPS live reciente. Se usa posición aproximada para mantener visibilidad operativa."
                      >
                        GPS aprox.
                      </span>
                    ) : null}
                    {!originPoint && originHasTextData ? (
                      <span className="olm-track-route-chip is-pending" title="Pedido con origen textual, pero sin coordenadas GPS guardadas.">
                        Origen sin GPS
                      </span>
                    ) : null}
                    {!destinationPoint && destinationHasTextData ? (
                      <span className="olm-track-route-chip is-pending" title="Pedido con destino textual, pero sin coordenadas GPS guardadas.">
                        Destino sin GPS
                      </span>
                    ) : null}
                    {isOffRoute ? (
                      <span
                        className="olm-track-route-chip is-pending"
                        title="La unidad está fuera del radio de ajuste sobre la ruta planificada."
                      >
                        Fuera de ruta
                      </span>
                    ) : null}
                  </div>
                  <div className="olm-track-bar__tools">
                    {destinationPoint ? (
                      <button
                        type="button"
                        className="olm-track-bar__route"
                        title="Abrir ruta en Google Maps"
                        onClick={handleOpenRoute}
                      >
                        <IconRoute />
                      </button>
                    ) : null}
                    <span className={`olm-track-bar__ws${wsConnected ? ' is-on' : ''}`} title="Estado WebSocket">
                      {wsStatus === 'reconnecting'
                        ? 'WS...'
                        : wsStatus === 'connected'
                          ? 'WS ON'
                          : wsStatus === 'disabled'
                            ? 'WS OFF'
                            : 'WS'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="olm-track-summary" role="group" aria-label="Resumen de ruta">
                <div className="olm-track-summary__addresses">
                  <div className="olm-track-summary__addr">
                    <span>Desde</span>
                    <strong title={String(originLabel)}>{originLabel}</strong>
                  </div>
                  <div className="olm-track-summary__addr">
                    <span>Hasta</span>
                    <strong title={String(destinationLabel)}>{destinationLabel}</strong>
                  </div>
                </div>
                <div className="olm-track-summary__metrics" aria-label="Métricas de seguimiento">
                  <div className="olm-track-summary__cell olm-track-summary__cell--metric">
                    <span>Posición</span>
                    <strong title={unitMapPoint ? `${unitMapPoint.lat}, ${unitMapPoint.lng}` : undefined}>
                      {positionShort}
                    </strong>
                  </div>
                  <div className="olm-track-summary__cell olm-track-summary__cell--metric">
                    <span
                      title="Distancia restante estimada siguiendo la ruta trazada origen-destino."
                    >
                      Km a destino
                    </span>
                    <strong title={remainingKm != null ? `~${remainingKm.toFixed(2)} km por ruta` : undefined}>
                      {remainingKm != null ? `${remainingKm.toFixed(1)} km` : '—'}
                    </strong>
                  </div>
                  <div className="olm-track-summary__cell olm-track-summary__cell--metric">
                    <span>Último reporte</span>
                    <strong>{lastReportRelative}</strong>
                  </div>
                </div>
              </div>
              {routeProgress ? (
                <div className="olm-progress" aria-label="Progreso del pedido sobre ruta">
                  <div className="olm-progress-bar" style={{ width: `${routeProgress.progressPct.toFixed(1)}%` }} />
                </div>
              ) : null}
              {routeProgress ? (
                <span className="olm-progress-label">
                  Progreso por ruta: {routeProgress.progressPct.toFixed(0)}% · Recorrido{' '}
                  {routeProgress.travelledKm.toFixed(1)} km de {routeProgress.totalKm.toFixed(1)} km
                </span>
              ) : null}
              {showTransportCrewPanel ? (
                <div className="olm-transport-crew" aria-label="Motocarrucha y repartidores">
                  <div className="olm-transport-crew__row">
                    <span className="olm-transport-crew__k">Motocarrucha</span>
                    <span className="olm-transport-crew__v">
                      {transportVehicle
                        ? `${transportVehicle.code}${
                            transportVehicle.name?.trim() ? ` · ${transportVehicle.name}` : ''
                          }`
                        : meta?.vehicleId != null || panelOrder?.vehicleId != null
                          ? `Unidad #${meta?.vehicleId ?? panelOrder?.vehicleId}`
                          : '—'}
                    </span>
                  </div>
                  {transportClaimedBy ? (
                    <div className="olm-transport-crew__row">
                      <span className="olm-transport-crew__k">Tomó el pedido</span>
                      <span className="olm-transport-crew__v" title={transportClaimedBy.email ?? undefined}>
                        {transportClaimedBy.fullName?.trim()
                          ? transportClaimedBy.fullName.trim()
                          : transportClaimedBy.email ||
                            (transportClaimedBy.id != null ? `Usuario #${transportClaimedBy.id}` : '—')}
                      </span>
                    </div>
                  ) : (
                    <div className="olm-transport-crew__row">
                      <span className="olm-transport-crew__k">Tomó el pedido</span>
                      <span className="olm-transport-crew__v olm-transport-crew__v--muted">Sin registro</span>
                    </div>
                  )}
                  {transportDriversExcludingClaimer.length > 0 ? (
                    <div className="olm-transport-crew__row olm-transport-crew__row--stack">
                      <span className="olm-transport-crew__k">
                        {transportClaimedBy ? 'También en turno (día traslado)' : 'En turno (día traslado)'}
                      </span>
                      <span className="olm-transport-crew__v">
                        {transportDriversExcludingClaimer.map(formatDriverDayLabel).filter(Boolean).join(' · ')}
                      </span>
                      <span className="olm-transport-crew__hint">Turnos (America/Caracas).</span>
                    </div>
                  ) : transportDriversDay.length === 0 && panelOrder?.transportStartedAt
                    && (meta?.vehicleId != null || panelOrder?.vehicleId != null) ? (
                    <div className="olm-transport-crew__row olm-transport-crew__row--stack">
                      <span className="olm-transport-crew__k">Turnos (día traslado)</span>
                      <span className="olm-transport-crew__v olm-transport-crew__v--muted">Nadie en turno registrado.</span>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="olm-track-extra olm-track-extra--footer" aria-label="Métricas de unidad y traslado">
                <span>
                  Unidad (id) <strong>{meta?.vehicleId ?? panelOrder?.vehicleId ?? '—'}</strong>
                </span>
                <span>
                  Inicio <strong>{fmtDateTime(panelOrder?.transportStartedAt)}</strong>
                </span>
                <span>
                  Vel. <strong>{speedMps > 0 ? `${(speedMps * 3.6).toFixed(1)} km/h` : '—'}</strong>
                </span>
                <span>
                  ETA <strong>{etaMinutes != null ? `${etaMinutes} min` : '—'}</strong>
                </span>
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
