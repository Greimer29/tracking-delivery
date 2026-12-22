<template>
  <div class="live-route-map" :class="{ 'live-route-map--fullscreen': fullscreen }">
    <div ref="mapEl" class="live-route-map__canvas" :style="fullscreen ? undefined : { height }" />
    <div class="live-route-map__hud" :class="{ 'live-route-map__hud--fs': fullscreen }">
      <div class="live-route-map__pill" role="status">
        <template v-if="route">
          <span class="live-route-map__metric"><q-icon name="route" /> {{ fmtDistance(route.distanceMeters) }}</span>
          <span class="live-route-map__metric"><q-icon name="schedule" /> ETA {{ fmtEta(route.durationSeconds) }}</span>
          <span v-if="route.degraded" class="fleet-status fleet-status--pending">Ruta estimada</span>
          <span v-else class="fleet-status fleet-status--ok">Calles · {{ route.provider.toUpperCase() }}</span>
        </template>
        <span v-else class="live-route-map__waiting">
          {{ driver || destination ? 'Calculando ruta…' : 'Esperando coordenadas para mostrar el mapa.' }}
        </span>
      </div>
      <button type="button" class="live-route-map__recenter" title="Re-centrar en la ruta" @click="fit(true)">
        <svg class="live-route-map__recenter-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="12" cy="12" r="6" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
        <span>Re-centrar</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type Marker,
  type StyleSpecification,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Coord, RouteResult } from 'src/types/api'

/**
 * Mapa en vivo: repartidor, destino, ruta óptima por calles y rastro recorrido.
 * En modo `fullscreen` ocupa todo el escenario (position: absolute; inset: 0)
 * y el HUD (distancia/ETA/proveedor + Re-centrar) flota sobre el mapa.
 * Estilo oscuro por defecto (OpenFreeMap Dark, datos © OpenStreetMap
 * contributors; sin API key) para integrarse con el glassmorphism #14161d; VITE_MAP_STYLE_URL
 * permite usar otro estilo.
 */
const props = withDefaults(
  defineProps<{
    driver?: Coord | null
    destination?: Coord | null
    route?: RouteResult | null
    trail?: Coord[]
    height?: string
    fullscreen?: boolean
    /** Padding del encuadre (px) para que la ruta no quede bajo los paneles flotantes. */
    fitPadding?: number | { top: number; bottom: number; left: number; right: number }
  }>(),
  {
    driver: null,
    destination: null,
    route: null,
    trail: () => [],
    height: '340px',
    fullscreen: false,
    fitPadding: 56,
  },
)

const mapEl = ref<HTMLElement | null>(null)
let map: MapLibreMap | null = null
let driverMarker: Marker | null = null
let destinationMarker: Marker | null = null
let resizeObserver: ResizeObserver | null = null
let fitted = false
let loaded = false

const DARK_RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'carto-dark': {
      type: 'raster',
      tiles: ['a', 'b', 'c', 'd'].map((s) => `https://${s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png`),
      tileSize: 256,
      maxzoom: 20,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#14161d' } },
    { id: 'carto-dark', type: 'raster', source: 'carto-dark' },
  ],
}

const styleUrl = import.meta.env.VITE_MAP_STYLE_URL
const mapStyle: string | StyleSpecification = styleUrl || 'https://tiles.openfreemap.org/styles/dark'

function markerEl(className: string, label: string): HTMLElement {
  const el = document.createElement('div')
  el.className = `lobo-marker ${className}`
  const inner = document.createElement('span')
  inner.className = 'lobo-marker__icon'
  inner.textContent = label
  el.appendChild(inner)
  return el
}

function lineData(coordinates: [number, number][]) {
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'LineString' as const, coordinates },
  }
}

function fmtDistance(meters: number): string {
  return meters >= 1000
    ? `${(meters / 1000).toLocaleString('es-VE', { maximumFractionDigits: 1 })} km`
    : `${Math.round(meters)} m`
}
function fmtEta(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60))
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`
}

let userMoved = false
let refitTimer: ReturnType<typeof setTimeout> | null = null

function resize() {
  if (!map) return
  map.resize()
  // Tras cambiar el tamaño (carga, rotación, paneles) reencuadrar la ruta
  // salvo que el usuario haya movido el mapa manualmente.
  if (fitted && !userMoved) {
    if (refitTimer) clearTimeout(refitTimer)
    refitTimer = setTimeout(() => {
      if (!userMoved) fit(true)
    }, 120)
  }
}

function fit(force = false) {
  if (!map || (fitted && !force)) return
  const points: [number, number][] = []
  if (props.driver) points.push([props.driver.longitude, props.driver.latitude])
  if (props.destination) points.push([props.destination.longitude, props.destination.latitude])
  if (props.route) points.push(...props.route.geometry.coordinates)
  if (!points.length) return
  map.resize()
  fitted = true
  const only = points[0]
  if (points.length === 1 && only) {
    map.easeTo({ center: only, zoom: 14 })
    return
  }
  if (!only) return
  const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(only, only))
  // Evita que un padding grande en pantallas chicas deje el mapa sin área útil.
  const el = mapEl.value
  let padding: typeof props.fitPadding = props.fitPadding
  if (el && typeof padding === 'object') {
    const maxX = Math.max(24, el.clientWidth * 0.3)
    const maxY = Math.max(24, el.clientHeight * 0.28)
    padding = {
      top: Math.min(padding.top, maxY),
      bottom: Math.min(padding.bottom, maxY * 1.4),
      left: Math.min(padding.left, maxX),
      right: Math.min(padding.right, maxX),
    }
  }
  map.fitBounds(bounds, { padding, maxZoom: 16, duration: 600 })
}

function sync() {
  if (!map || !loaded) return
  if (props.driver) {
    const lngLat: [number, number] = [props.driver.longitude, props.driver.latitude]
    if (!driverMarker) {
      driverMarker = new maplibregl.Marker({ element: markerEl('lobo-marker--driver', '🛵') })
        .setLngLat(lngLat)
        .addTo(map)
    } else {
      driverMarker.setLngLat(lngLat)
    }
  }
  if (props.destination) {
    const lngLat: [number, number] = [props.destination.longitude, props.destination.latitude]
    if (!destinationMarker) {
      destinationMarker = new maplibregl.Marker({ element: markerEl('lobo-marker--dest', '📍') })
        .setLngLat(lngLat)
        .addTo(map)
    } else {
      destinationMarker.setLngLat(lngLat)
    }
  }
  const routeSource = map.getSource('route') as GeoJSONSource | undefined
  routeSource?.setData(lineData(props.route?.geometry.coordinates ?? []))
  const trailSource = map.getSource('trail') as GeoJSONSource | undefined
  trailSource?.setData(
    lineData((props.trail ?? []).map((p) => [p.longitude, p.latitude] as [number, number])),
  )
  fit()
}

onMounted(() => {
  if (!mapEl.value) return
  const center: [number, number] = props.destination
    ? [props.destination.longitude, props.destination.latitude]
    : props.driver
      ? [props.driver.longitude, props.driver.latitude]
      : [-62.7, 8.3] // Guayana, Venezuela (vista inicial sin coords)
  map = new maplibregl.Map({
    container: mapEl.value,
    style: mapStyle,
    center,
    zoom: 12,
    attributionControl: { compact: true },
  })
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
  map.on('dragstart', () => {
    userMoved = true
  })
  map.on('zoomstart', (e) => {
    if ((e as { originalEvent?: unknown }).originalEvent) userMoved = true
  })
  // Si el estilo oscuro vectorial no carga, usar raster oscuro de respaldo.
  let styleFallbackDone = false
  map.on('error', (e) => {
    const msg = String((e as { error?: { message?: string } }).error?.message ?? '')
    if (!styleFallbackDone && !loaded && !styleUrl && /style|Failed to fetch|AJAXError/i.test(msg)) {
      styleFallbackDone = true
      map?.setStyle(DARK_RASTER_STYLE)
    }
  })
  map.on('load', () => {
    if (!map) return
    map.addSource('trail', { type: 'geojson', data: lineData([]) })
    map.addLayer({
      id: 'trail-line',
      type: 'line',
      source: 'trail',
      paint: { 'line-color': 'rgba(203, 213, 225, 0.7)', 'line-width': 3, 'line-dasharray': [1, 1.5] },
    })
    map.addSource('route', { type: 'geojson', data: lineData([]) })
    // Halo luminoso bajo la ruta + línea principal azul brillante.
    map.addLayer({
      id: 'route-glow',
      type: 'line',
      source: 'route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#38bdf8', 'line-width': 12, 'line-opacity': 0.28, 'line-blur': 6 },
    })
    map.addLayer({
      id: 'route-line',
      type: 'line',
      source: 'route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#2196f3', 'line-width': 5, 'line-opacity': 0.98 },
    })
    loaded = true
    resize()
    sync()
  })

  // El canvas nunca debe quedar en blanco/recortado: re-dimensionar cuando el
  // contenedor cambia (carga diferida, paneles colapsables, rotación, etc.).
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      resize()
    })
    resizeObserver.observe(mapEl.value)
  }
  void nextTick(() => resize())
  window.addEventListener('resize', resize)
  window.addEventListener('orientationchange', resize)
})

watch(
  () => [props.driver, props.destination, props.route, props.trail],
  () => {
    resize()
    sync()
  },
  { deep: true },
)
watch(
  () => props.fitPadding,
  () => {
    if (fitted) fit(true)
  },
  { deep: true },
)

onBeforeUnmount(() => {
  if (refitTimer) clearTimeout(refitTimer)
  resizeObserver?.disconnect()
  resizeObserver = null
  window.removeEventListener('resize', resize)
  window.removeEventListener('orientationchange', resize)
  driverMarker?.remove()
  destinationMarker?.remove()
  map?.remove()
  map = null
})
</script>
