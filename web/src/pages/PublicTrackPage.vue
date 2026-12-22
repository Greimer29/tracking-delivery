<template>
  <q-layout view="lHh Lpr lFf">
    <q-header class="app-topbar">
      <q-toolbar style="min-height: var(--app-topbar-h); padding: 0.4rem 0.65rem">
        <span class="app-topbar-brand">
          <img src="/favicon.png" alt="" class="app-topbar-logo" />
          <span class="app-topbar-brand-text">Lobo<span class="app-topbar-company-dot">.</span>Go</span>
        </span>
        <span class="lobo-muted q-ml-sm gt-xs">Seguimiento en vivo</span>
        <q-space />
        <span v-if="live" class="olm-live-dot">En vivo</span>
      </q-toolbar>
    </q-header>
    <q-page-container>
      <q-page class="olm-page">
        <div class="olm-shell">
          <div class="olm-stage olm-stage--public">
            <LiveRouteMap
              v-if="track"
              fullscreen
              :driver="driverCoord"
              :destination="destinationCoord"
              :route="routeResult"
              :trail="trail"
              :fit-padding="fitPadding"
            />

            <div v-if="!track" class="olm-state">
              <div style="width: min(560px, 90vw)">
                <StateView :loading="loading" :error="error" @retry="load" />
              </div>
            </div>

            <div v-if="routeError && track" class="olm-error" role="status">{{ routeError }}</div>

            <aside v-if="track" class="olm-public-card" aria-label="Estado del pedido">
              <div class="row items-center q-gutter-sm no-wrap">
                <h1 class="olm-public-card__title col">{{ statusTitle }}<span class="fleet-page-title-dot">.</span></h1>
                <span class="fleet-status" :class="statusClass">{{ track.statusLabel }}</span>
              </div>

              <div class="olm-steps" aria-label="Progreso del pedido">
                <div v-for="(label, i) in ['Pendiente', 'En camino', 'Entregado']" :key="label" class="olm-step"
                  :class="{ 'is-done': step > i, 'is-current': step === i }">
                  <span class="olm-step__bar" />
                  <span>{{ label }}</span>
                </div>
              </div>

              <div class="olm-metrics">
                <div class="olm-metric">
                  <span class="olm-metric__k">Distancia</span>
                  <span class="olm-metric__v">{{ routeResult ? fmtDistance(routeResult.distanceMeters) : '—' }}</span>
                </div>
                <div class="olm-metric">
                  <span class="olm-metric__k">ETA</span>
                  <span class="olm-metric__v">{{ routeResult && track.status < 2 ? fmtEta(routeResult.durationSeconds) : '—' }}</span>
                </div>
                <div class="olm-metric">
                  <span class="olm-metric__k">Unidad</span>
                  <span class="olm-metric__v">{{ track.vehicle?.code ?? '—' }}</span>
                </div>
              </div>

              <div class="olm-info-list">
                <div v-if="track.origin?.name" class="olm-info-row olm-info-row--muted">
                  <q-icon name="store" size="18px" /> <span>Origen: {{ track.origin.name }}</span>
                </div>
                <div v-if="track.transportStartedAt" class="olm-info-row olm-info-row--muted">
                  <q-icon name="local_shipping" size="18px" /> <span>Salió: {{ fmtDate(track.transportStartedAt) }}</span>
                </div>
                <div class="olm-info-row olm-info-row--muted">
                  <q-icon name="my_location" size="18px" />
                  <span v-if="track.location">Última ubicación: {{ fmtDate(track.location.recordedAt) }}</span>
                  <span v-else>Esperando ubicación del repartidor…</span>
                </div>
              </div>

              <button type="button" class="olm-public-toggle" :aria-expanded="detailsOpen" @click="detailsOpen = !detailsOpen">
                <q-icon :name="detailsOpen ? 'expand_less' : 'expand_more'" size="18px" />
                {{ detailsOpen ? 'Ocultar recorrido' : 'Ver recorrido' }}
              </button>
              <div v-if="detailsOpen" class="olm-public-timeline">
                <q-timeline color="primary" dense>
                  <q-timeline-entry v-if="track.status >= 2" title="Entregado" icon="check_circle" />
                  <q-timeline-entry v-for="(point, i) in points.slice(0, 10)" :key="i" icon="place"
                    :title="`Ubicación ${fmtNum(point.latitude, 5)}, ${fmtNum(point.longitude, 5)}`"
                    :subtitle="fmtDate(point.recordedAt)" />
                  <q-timeline-entry v-if="track.transportStartedAt" title="Salió a reparto" icon="local_shipping"
                    :subtitle="fmtDate(track.transportStartedAt)" />
                  <q-timeline-entry title="Pedido registrado" icon="inventory_2" />
                </q-timeline>
                <div class="olm-hint">Enlace válido hasta {{ fmtDate(track.expiresAt) }}</div>
              </div>
            </aside>
          </div>
        </div>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { useRoute } from 'vue-router'
import { api, apiErrorMessage, apiStatus, fmtDate, fmtNum, trackingWsUrl } from 'src/services/api'
import StateView from 'components/StateView.vue'
import LiveRouteMap from 'components/LiveRouteMap.vue'
import type { Coord, RouteResult } from 'src/types/api'

interface TrackLocation { latitude: number; longitude: number; accuracyMeters: number | null; speedMps: number | null; recordedAt: string }
interface Track {
  status: number
  statusLabel: string
  transportStartedAt: string | null
  origin: { name: string | null; latitude: number | null; longitude: number | null }
  destination: { latitude: number | null; longitude: number | null }
  vehicle: { code: string; name: string } | null
  location: TrackLocation | null
  expiresAt: string
}

const route = useRoute()
const token = String(route.params.token)
const loading = ref(false)
const error = ref<string | null>(null)
const track = ref<Track | null>(null)
const points = ref<TrackLocation[]>([])
const live = ref(false)
let socket: WebSocket | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
const routeResult = ref<RouteResult | null>(null)
const routeError = ref<string | null>(null)
let lastRouteFetchMs = 0
const $q = useQuasar()
const detailsOpen = ref(false)
const fitPadding = computed(() =>
  $q.screen.width < 768
    ? { top: 48, bottom: 260, left: 32, right: 32 }
    : { top: 56, bottom: 110, left: 420, right: 64 },
)
function fmtDistance(meters: number): string {
  return meters >= 1000
    ? `${(meters / 1000).toLocaleString('es-VE', { maximumFractionDigits: 1 })} km`
    : `${Math.round(meters)} m`
}
function fmtEta(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60))
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`
}

const driverCoord = computed<Coord | null>(() =>
  track.value?.location
    ? { latitude: track.value.location.latitude, longitude: track.value.location.longitude }
    : null,
)
const destinationCoord = computed<Coord | null>(() =>
  track.value?.destination.latitude != null && track.value?.destination.longitude != null
    ? { latitude: track.value.destination.latitude, longitude: track.value.destination.longitude }
    : null,
)
const trail = computed<Coord[]>(() =>
  [...points.value].reverse().map((p) => ({ latitude: p.latitude, longitude: p.longitude })),
)

async function loadRoute(force = false) {
  // Throttle 15 s: la ruta se auto-actualiza al avanzar/desviarse el
  // conductor y la caché backend protege la cuota del proveedor.
  const now = Date.now()
  if (!force && now - lastRouteFetchMs < 15_000) return
  lastRouteFetchMs = now
  try {
    const { data } = await api.get(`/public/track/${encodeURIComponent(token)}/route`)
    routeResult.value = data
    routeError.value = null
  } catch (e) {
    if (apiStatus(e) === 422) {
      routeResult.value = null
      routeError.value = 'La ruta aparecerá cuando el repartidor comparta su ubicación.'
    }
  }
}

const step = computed(() => track.value?.status ?? 0)
const statusTitle = computed(
  () => ({ 0: 'Tu pedido está pendiente', 1: 'Tu pedido va en camino', 2: 'Pedido entregado' })[step.value] ?? 'Seguimiento',
)
const statusClass = computed(() => ({ 0: 'fleet-status--pending', 1: 'fleet-status--trip', 2: 'fleet-status--ok' })[step.value] ?? 'fleet-status--trip')

async function load() {
  loading.value = true
  error.value = null
  try {
    const { data } = await api.get(`/public/track/${encodeURIComponent(token)}`)
    track.value = data
    if (data.location) points.value = [data.location]
    void loadRoute(true)
  } catch (e) {
    error.value =
      apiStatus(e) === 404
        ? 'Este enlace de seguimiento no es válido o ya expiró. Pide uno nuevo a la tienda.'
        : apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

function connectWs() {
  try {
    socket = new WebSocket(`${trackingWsUrl()}?token=${encodeURIComponent(token)}`)
  } catch {
    return
  }
  socket.onopen = () => {
    live.value = true
  }
  socket.onclose = () => {
    live.value = false
  }
  socket.onmessage = (event) => {
    try {
      const msg = JSON.parse(String(event.data))
      if (msg.type === 'order_update' && track.value) {
        if (typeof msg.payload?.status === 'number') track.value.status = msg.payload.status
        if (msg.payload?.location) {
          track.value.location = msg.payload.location
          points.value = [msg.payload.location, ...points.value].slice(0, 50)
          void loadRoute()
        }
      }
    } catch {
      // Mensaje no JSON: ignorar.
    }
  }
}

onMounted(async () => {
  await load()
  if (!error.value) {
    connectWs()
    // Respaldo si el WS no conecta: refresco suave (respeta rate limit).
    pollTimer = setInterval(() => {
      if (!live.value && track.value && track.value.status < 2) void load()
    }, 30000)
  }
})

onBeforeUnmount(() => {
  socket?.close()
  if (pollTimer) clearInterval(pollTimer)
})
</script>

