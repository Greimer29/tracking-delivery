<template>
  <div class="live-route-map">
    <div ref="mapEl" class="live-route-map__canvas" :style="{ height }" />
    <div class="row items-center q-gutter-sm q-mt-sm">
      <template v-if="route">
        <span class="fleet-status fleet-status--trip">
          <q-icon name="route" /> {{ fmtDistance(route.distanceMeters) }} · ETA {{ fmtEta(route.durationSeconds) }}
        </span>
        <span v-if="route.degraded" class="fleet-status fleet-status--pending">Ruta estimada (sin ruteo por calles)</span>
        <span v-else class="fleet-status fleet-status--ok">Calles · {{ route.provider.toUpperCase() }}</span>
      </template>
      <span v-else class="lobo-muted text-caption">
        {{ driver || destination ? 'Calculando ruta…' : 'Esperando coordenadas para mostrar el mapa.' }}
      </span>
      <q-space />
      <q-btn flat dense icon="center_focus_strong" label="Centrar" @click="fit(true)" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap, type Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Coord, RouteResult } from 'src/types/api'

/**
 * Mapa en vivo (Fase 5): repartidor, destino, ruta óptima por calles y
 * rastro recorrido. Estilo gratuito sin API key por defecto
 * (OpenFreeMap, datos © OpenStreetMap contributors); configurable con
 * VITE_MAP_STYLE_URL. El fitBounds inicial no pelea con el usuario:
 * después solo se recentra con el botón.
 */
const props = withDefaults(
  defineProps<{
    driver?: Coord | null
    destination?: Coord | null
    route?: RouteResult | null
    trail?: Coord[]
    height?: string
  }>(),
  { driver: null, destination: null, route: null, trail: () => [], height: '340px' },
)

const mapEl = ref<HTMLElement | null>(null)
let map: MapLibreMap | null = null
let driverMarker: Marker | null = null
let destinationMarker: Marker | null = null
let fitted = false
let loaded = false

const styleUrl =
  import.meta.env.VITE_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty'

function markerEl(className: string, label: string): HTMLElement {
  const el = document.createElement('div')
  el.className = `lobo-marker ${className}`
  el.textContent = label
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

function fit(force = false) {
  if (!map || (fitted && !force)) return
  const points: [number, number][] = []
  if (props.driver) points.push([props.driver.longitude, props.driver.latitude])
  if (props.destination) points.push([props.destination.longitude, props.destination.latitude])
  if (props.route) points.push(...props.route.geometry.coordinates)
  if (!points.length) return
  fitted = true
  const only = points[0]
  if (points.length === 1 && only) {
    map.easeTo({ center: only, zoom: 14 })
    return
  }
  if (!only) return
  const bounds = points.reduce(
    (b, p) => b.extend(p),
    new maplibregl.LngLatBounds(only, only),
  )
  map.fitBounds(bounds, { padding: 48, maxZoom: 16, duration: 600 })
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
    style: styleUrl,
    center,
    zoom: 12,
    attributionControl: { compact: true },
  })
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
  map.on('load', () => {
    if (!map) return
    map.addSource('trail', { type: 'geojson', data: lineData([]) })
    map.addLayer({
      id: 'trail-line',
      type: 'line',
      source: 'trail',
      paint: { 'line-color': 'rgba(203, 213, 225, 0.75)', 'line-width': 3, 'line-dasharray': [1, 1.5] },
    })
    map.addSource('route', { type: 'geojson', data: lineData([]) })
    map.addLayer({
      id: 'route-line',
      type: 'line',
      source: 'route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#2196f3', 'line-width': 5, 'line-opacity': 0.95 },
    })
    loaded = true
    sync()
  })
})

watch(() => [props.driver, props.destination, props.route, props.trail], sync, { deep: true })

onBeforeUnmount(() => {
  driverMarker?.remove()
  destinationMarker?.remove()
  map?.remove()
  map = null
})
</script>

<style scoped>
.live-route-map {
  background: #0b1220;
  border-radius: 14px;
  padding: 0.5rem;
  border: 1px solid rgba(148, 163, 184, 0.2);
}
.live-route-map__canvas {
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: #0b1220;
}
:deep(.maplibregl-ctrl-attrib) {
  background: rgba(2, 6, 23, 0.72);
  color: #94a3b8;
}
:deep(.maplibregl-ctrl-attrib a) {
  color: #7dd3fc;
}
:deep(.maplibregl-ctrl-group) {
  background: rgba(2, 6, 23, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.25);
  backdrop-filter: blur(10px);
}
:deep(.lobo-marker) {
  font-size: 26px;
  line-height: 1;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
  cursor: default;
}
</style>
