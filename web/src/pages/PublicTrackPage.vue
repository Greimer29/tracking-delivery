<template>
  <q-layout view="lHh Lpr lFf">
    <q-header class="bg-secondary text-white">
      <q-toolbar>
        <q-avatar square size="34px" class="q-mr-sm"><img src="/assets/lobo-wolf.png" alt="LoboGo" /></q-avatar>
        <q-toolbar-title class="lobo-title">LoboGo · Seguimiento</q-toolbar-title>
        <q-badge v-if="live" color="positive" label="En vivo" />
      </q-toolbar>
    </q-header>
    <q-page-container>
      <q-page padding>
        <StateView :loading="loading" :error="error" @retry="load">
          <template v-if="track">
            <q-card class="lobo-card q-pa-md q-mb-md">
              <div class="row items-center q-gutter-sm">
                <div class="text-h6 lobo-title">{{ statusTitle }}</div>
                <q-badge :color="statusColor" :label="track.statusLabel" />
              </div>
              <div class="lobo-muted q-mt-sm">
                <template v-if="track.vehicle">Unidad {{ track.vehicle.code }} · {{ track.vehicle.name }}<br /></template>
                <template v-if="track.origin?.name">Origen: {{ track.origin.name }}<br /></template>
                <template v-if="track.transportStartedAt">Salió: {{ fmtDate(track.transportStartedAt) }}<br /></template>
                <template v-if="track.location">Última ubicación: {{ fmtDate(track.location.recordedAt) }}</template>
                <template v-else>Esperando ubicación del repartidor…</template>
              </div>
              <q-stepper flat :model-value="step" class="q-mt-md" alternative-labels>
                <q-step :name="0" title="Pendiente" icon="inventory_2" :done="step > 0" />
                <q-step :name="1" title="En camino" icon="local_shipping" :done="step > 1" />
                <q-step :name="2" title="Entregado" icon="check_circle" :done="step >= 2" />
              </q-stepper>
            </q-card>

            <!-- Contenedor de mapa: Fase 5 enchufa MapLibre + ruta ORS aquí. -->
            <q-card class="lobo-card map-placeholder q-mb-md">
              <q-card-section class="text-center">
                <q-icon name="map" size="56px" color="primary" />
                <div class="lobo-title q-mt-sm">Mapa en vivo</div>
                <div class="lobo-muted text-caption">
                  <template v-if="track.location">
                    Repartidor en {{ fmtNum(track.location.latitude, 5) }}, {{ fmtNum(track.location.longitude, 5) }}
                    <template v-if="track.location.speedMps != null"> · {{ fmtNum(track.location.speedMps * 3.6, 0) }} km/h</template>
                  </template>
                  <template v-else>La ruta sobre el mapa llega en la próxima fase.</template>
                </div>
                <q-btn v-if="track.location" flat color="primary" icon="open_in_new" label="Ver en mapas"
                  :href="`https://www.google.com/maps?q=${track.location.latitude},${track.location.longitude}`"
                  target="_blank" rel="noopener" />
              </q-card-section>
            </q-card>

            <q-card class="lobo-card q-pa-md">
              <div class="text-subtitle1 lobo-title q-mb-sm">Recorrido</div>
              <q-timeline color="primary" dense>
                <q-timeline-entry v-if="track.status >= 2" title="Entregado" icon="check_circle" />
                <q-timeline-entry v-for="(point, i) in points.slice(0, 10)" :key="i" icon="place"
                  :title="`Ubicación ${fmtNum(point.latitude, 5)}, ${fmtNum(point.longitude, 5)}`"
                  :subtitle="fmtDate(point.recordedAt)" />
                <q-timeline-entry v-if="track.transportStartedAt" title="Salió a reparto" icon="local_shipping"
                  :subtitle="fmtDate(track.transportStartedAt)" />
                <q-timeline-entry title="Pedido registrado" icon="inventory_2" />
              </q-timeline>
              <div class="lobo-muted text-caption">Enlace válido hasta {{ fmtDate(track.expiresAt) }}</div>
            </q-card>
          </template>
        </StateView>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, apiErrorMessage, apiStatus, fmtDate, fmtNum, trackingWsUrl } from 'src/services/api'
import StateView from 'components/StateView.vue'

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

const step = computed(() => track.value?.status ?? 0)
const statusTitle = computed(
  () => ({ 0: 'Tu pedido está pendiente', 1: 'Tu pedido va en camino', 2: 'Pedido entregado' })[step.value] ?? 'Seguimiento',
)
const statusColor = computed(() => ({ 0: 'warning', 1: 'info', 2: 'positive' })[step.value] ?? 'grey')

async function load() {
  loading.value = true
  error.value = null
  try {
    const { data } = await api.get(`/public/track/${encodeURIComponent(token)}`)
    track.value = data
    if (data.location) points.value = [data.location]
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

<style scoped>
.map-placeholder {
  background: repeating-linear-gradient(45deg, #faf7ef, #faf7ef 16px, #f3ecdc 16px, #f3ecdc 32px);
  min-height: 220px;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
