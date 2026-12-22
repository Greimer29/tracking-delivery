<template>
  <q-page padding>
    <q-btn flat icon="arrow_back" label="Pedidos" :to="{ name: 'orders' }" class="q-mb-sm" />
    <StateView :loading="loading" :error="error" :empty="!order && !loading" empty-text="Pedido no encontrado" @retry="load">
      <template v-if="order">
        <div class="row items-center q-gutter-sm q-mb-md">
          <div class="text-h5 lobo-title">{{ order.numeroDocumento }}</div>
          <OrderStatusBadge :status="order.status" />
          <q-badge outline color="secondary" :label="order.source === 'manual' ? 'Manual (standalone)' : 'ERP'" />
        </div>

        <div class="row q-col-gutter-md">
          <div class="col-12 col-md-7">
            <q-card class="lobo-card q-mb-md">
              <q-card-section>
                <div class="text-subtitle1 lobo-title q-mb-sm">Cliente y destino</div>
                <div><q-icon name="person" /> {{ order.customerName || 'Sin cliente' }}</div>
                <div><q-icon name="place" /> {{ order.destinationAddress || 'Sin dirección' }}</div>
                <div v-if="order.destinationNote" class="lobo-muted">{{ order.destinationNote }}</div>
                <div class="lobo-muted text-caption q-mt-sm">
                  Facturado: {{ fmtDate(order.invoicedAt) }}
                  <template v-if="order.montoTotal != null"> · Monto: {{ fmtNum(order.montoTotal, 2) }}</template>
                  <template v-if="order.transportStartedAt"> · Salida: {{ fmtDate(order.transportStartedAt) }}</template>
                </div>
                <div v-if="order.vehicle" class="q-mt-sm">
                  <q-icon name="directions_car" /> {{ order.vehicle.code }} · {{ order.vehicle.name }}
                  <template v-if="order.claimedBy"> — {{ order.claimedBy.fullName || order.claimedBy.email }}</template>
                </div>
              </q-card-section>
            </q-card>

            <q-card class="lobo-card q-mb-md">
              <q-card-section>
                <div class="text-subtitle1 lobo-title q-mb-sm">Mapa en vivo</div>
                <LiveRouteMap :driver="liveLocation" :destination="destinationCoord" :route="routeResult" :trail="trail" />
                <div v-if="routeError" class="lobo-muted text-caption q-mt-sm">{{ routeError }}</div>
              </q-card-section>
            </q-card>

            <q-card class="lobo-card">
              <q-card-section>
                <div class="text-subtitle1 lobo-title q-mb-sm">Productos / materiales</div>
                <q-list separator>
                  <q-item v-for="(item, i) in order.items" :key="item.id ?? i">
                    <q-item-section>
                      <q-item-label>{{ item.descripcionItem }}</q-item-label>
                      <q-item-label caption>
                        {{ fmtNum(item.cantidad, 2) }} {{ item.codigoUnidadVenta || '' }}
                        <template v-if="item.materialCategory"> · {{ item.materialCategory }}</template>
                        <template v-if="item.codigoItem"> · {{ item.codigoItem }}</template>
                      </q-item-label>
                    </q-item-section>
                    <q-item-section side v-if="item.precio">{{ fmtNum(item.precio, 2) }}</q-item-section>
                  </q-item>
                  <q-item v-if="!order.items?.length"><q-item-section class="lobo-muted">Sin ítems</q-item-section></q-item>
                </q-list>
              </q-card-section>
            </q-card>
          </div>

          <div class="col-12 col-md-5">
            <q-card class="lobo-card q-mb-md">
              <q-card-section class="q-gutter-sm">
                <div class="text-subtitle1 lobo-title">Acciones</div>
                <q-btn v-if="auth.isDriver && order.status === 0" color="primary" class="full-width" icon="pan_tool"
                  label="Reclamar pedido" :loading="busy === 'claim'" @click="claim" />
                <q-btn v-if="order.status === 1 && (auth.isDriver || auth.isManager)" color="positive" class="full-width"
                  icon="check_circle" label="Marcar entregado" :loading="busy === 'complete'" @click="complete" />
                <q-btn v-if="auth.isManager && order.status === 0" color="positive" outline class="full-width"
                  icon="check_circle" label="Marcar entregado (gerencia)" :loading="busy === 'complete'" @click="complete" />
                <template v-if="order.status === 1 && (auth.isDriver || auth.isAdmin)">
                  <q-btn outline :color="gps.active ? 'negative' : 'secondary'" class="full-width"
                    :icon="gps.active ? 'location_off' : 'my_location'"
                    :label="gps.active ? 'Detener GPS en segundo plano' : 'Compartir ubicación (GPS)'"
                    :loading="busy === 'location'" @click="toggleGps" />
                  <div v-if="gps.active" class="lobo-muted text-caption">
                    GPS {{ gps.native ? 'en segundo plano activo' : 'web activo (mantén la pestaña abierta)' }}
                    <template v-if="gps.lastSentAt"> · último envío {{ fmtDate(gps.lastSentAt) }}</template>
                  </div>
                  <div v-if="gps.error" class="text-negative text-caption">{{ gps.error }}</div>
                </template>
                <div v-if="order.status === 2" class="text-positive"><q-icon name="check_circle" /> Entrega completada</div>
              </q-card-section>
            </q-card>

            <q-card v-if="auth.isManager" class="lobo-card q-mb-md">
              <q-card-section class="q-gutter-sm">
                <div class="text-subtitle1 lobo-title">Enlace público de seguimiento</div>
                <div class="lobo-muted text-caption">
                  Genera un enlace seguro para el cliente. Generar uno nuevo revoca el anterior.
                </div>
                <div v-if="publicLink" class="row items-center q-gutter-sm">
                  <q-input :model-value="publicLink" readonly outlined dense class="col" />
                  <q-btn color="primary" icon="content_copy" label="Copiar" @click="copyLink" />
                </div>
                <div v-else-if="linkActive" class="lobo-muted text-caption">
                  Hay un enlace activo (vence {{ fmtDate(linkExpiresAt) }}), pero por seguridad no se puede
                  volver a mostrar: genera uno nuevo si lo necesitas.
                </div>
                <div class="row q-gutter-sm">
                  <q-btn color="primary" icon="link" :label="publicLink || linkActive ? 'Generar nuevo enlace' : 'Generar enlace'"
                    :loading="busy === 'link'" @click="generateLink" />
                  <q-btn v-if="linkActive || publicLink" flat color="negative" icon="link_off" label="Revocar"
                    :loading="busy === 'revoke'" @click="revokeLink" />
                </div>
              </q-card-section>
            </q-card>

            <q-card v-if="auth.isAdmin" class="lobo-card q-mb-md">
              <q-card-section>
                <div class="text-subtitle1 lobo-title q-mb-sm">Reacción del gerente</div>
                <div class="row q-gutter-xs">
                  <q-btn v-for="r in reactions" :key="r.value" round flat size="lg" :label="r.emoji"
                    :color="order.adminReaction === r.value ? 'primary' : 'grey'"
                    :outline="order.adminReaction === r.value" @click="react(r.value)">
                    <q-tooltip>{{ r.label }}</q-tooltip>
                  </q-btn>
                  <q-btn v-if="order.adminReaction" flat dense label="Quitar" @click="react(null)" />
                </div>
                <div class="lobo-muted text-caption">Las reacciones negativas penalizan el score en reportes.</div>
              </q-card-section>
            </q-card>

            <q-card v-if="auth.isManager" class="lobo-card">
              <q-card-section>
                <div class="text-subtitle1 lobo-title q-mb-sm">Observaciones</div>
                <q-list separator>
                  <q-item v-for="obs in observations" :key="obs.id">
                    <q-item-section>
                      <q-item-label>{{ obs.body }}</q-item-label>
                      <q-item-label caption>{{ obs.author?.fullName || obs.author?.email }} · {{ fmtDate(obs.createdAt) }}</q-item-label>
                    </q-item-section>
                    <q-item-section side>
                      <q-btn flat round dense icon="delete" color="negative" @click="deleteObservation(obs.id)" />
                    </q-item-section>
                  </q-item>
                  <q-item v-if="!observations.length"><q-item-section class="lobo-muted">Sin observaciones</q-item-section></q-item>
                </q-list>
                <div class="row q-gutter-sm q-mt-sm">
                  <q-input v-model="newObservation" label="Nueva observación" outlined dense class="col" @keyup.enter="addObservation" />
                  <q-btn color="primary" icon="send" :loading="busy === 'obs'" @click="addObservation" />
                </div>
              </q-card-section>
            </q-card>
          </div>
        </div>
      </template>
    </StateView>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import { api, apiErrorMessage, apiStatus, copyText, fmtDate, fmtNum, trackingWsUrl, TOKEN_KEY } from 'src/services/api'
import { driverLocationService, type DriverLocationState } from 'src/services/driverLocationService'
import { useAuthStore } from 'stores/auth'
import type { Coord, Order, RouteResult } from 'src/types/api'
import StateView from 'components/StateView.vue'
import OrderStatusBadge from 'components/OrderStatusBadge.vue'
import LiveRouteMap from 'components/LiveRouteMap.vue'

const route = useRoute()
const auth = useAuthStore()
const $q = useQuasar()
const doc = String(route.params.numeroDocumento)
const loading = ref(false)
const error = ref<string | null>(null)
const order = ref<Order | null>(null)
const busy = ref<string | null>(null)
const publicLink = ref<string | null>(null)
const linkActive = ref(false)
const linkExpiresAt = ref<string | null>(null)
const observations = ref<{ id: number; body: string; createdAt: string; author: { fullName: string | null; email: string } | null }[]>([])
const newObservation = ref('')
const liveLocation = ref<Coord | null>(null)
const routeResult = ref<RouteResult | null>(null)
const routeError = ref<string | null>(null)
const trail = ref<Coord[]>([])
const gps = ref<DriverLocationState>(driverLocationService.state)
let socket: WebSocket | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null
let lastRouteFetchMs = 0
let unsubscribeGps: (() => void) | null = null

const destinationCoord = computed<Coord | null>(() =>
  order.value?.destinationLat != null && order.value?.destinationLng != null
    ? { latitude: order.value.destinationLat, longitude: order.value.destinationLng }
    : null,
)

const reactions = [
  { value: 'like', emoji: '👍', label: 'Bien' },
  { value: 'love', emoji: '❤️', label: 'Excelente' },
  { value: 'care', emoji: '🤗', label: 'Cuidado' },
  { value: 'haha', emoji: '😂', label: 'Divertido' },
  { value: 'wow', emoji: '😮', label: 'Sorpresa' },
  { value: 'sad', emoji: '😢', label: 'Mal' },
  { value: 'angry', emoji: '😠', label: 'Muy mal' },
]

async function load() {
  loading.value = true
  error.value = null
  try {
    const { data } = await api.get('/tracking/pedidos/stored', { params: { numeroD: doc, perPage: 1 } })
    order.value = (data.data ?? [])[0] ?? null
    if (order.value) void loadLive()
    if (auth.isManager) {
      const [link, obs] = await Promise.allSettled([
        api.get(`/tracking/pedidos/${encodeURIComponent(doc)}/public-token`),
        api.get(`/tracking/pedidos/${encodeURIComponent(doc)}/transport-observations`),
      ])
      if (link.status === 'fulfilled') {
        linkActive.value = !!link.value.data.active
        linkExpiresAt.value = link.value.data.token?.expiresAt ?? null
      }
      if (obs.status === 'fulfilled') observations.value = obs.value.data.observations ?? []
    }
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function claim() {
  busy.value = 'claim'
  try {
    await api.post('/tracking/pedidos/claim', { numeroDocumento: doc })
    $q.notify({ type: 'positive', message: 'Pedido reclamado' })
    // GPS en segundo plano mientras dure el reparto (se detiene al entregar).
    driverLocationService.start(doc).catch(() => undefined)
    await load()
  } catch (e) {
    const msg = apiErrorMessage(e)
    $q.notify({ type: 'negative', timeout: 6000, message: apiStatus(e) === 409 ? `${msg} Abre tu turno con vehículo en la pestaña Turno.` : msg })
  } finally {
    busy.value = null
  }
}

async function complete() {
  busy.value = 'complete'
  try {
    await api.post('/tracking/pedidos/complete', { numeroDocumento: doc })
    await driverLocationService.stop()
    $q.notify({ type: 'positive', message: 'Entrega completada' })
    await load()
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    busy.value = null
  }
}

async function toggleGps() {
  busy.value = 'location'
  try {
    if (driverLocationService.isActiveFor(doc)) {
      await driverLocationService.stop()
      $q.notify({ type: 'info', message: 'GPS detenido' })
    } else {
      await driverLocationService.start(doc)
      $q.notify({ type: 'positive', message: 'Compartiendo ubicación en vivo' })
    }
  } catch (e) {
    $q.notify({ type: 'negative', message: `No se pudo iniciar el GPS: ${apiErrorMessage(e)}` })
  } finally {
    busy.value = null
  }
}

async function loadRoute(force = false) {
  // Throttle frontend 15 s; la caché backend protege la cuota ORS.
  const now = Date.now()
  if (!force && now - lastRouteFetchMs < 15_000) return
  lastRouteFetchMs = now
  try {
    const { data } = await api.get(`/tracking/pedidos/${encodeURIComponent(doc)}/route`)
    routeResult.value = data
    routeError.value = null
  } catch (e) {
    routeResult.value = null
    routeError.value =
      apiStatus(e) === 422
        ? 'Aún no hay coordenadas suficientes para la ruta (destino o GPS).'
        : 'No se pudo calcular la ruta ahora.'
  }
}

async function loadLive() {
  try {
    const { data } = await api.get(`/tracking/pedidos/${encodeURIComponent(doc)}/live-location`)
    if (data.location) {
      liveLocation.value = { latitude: data.location.latitude, longitude: data.location.longitude }
      trail.value = [liveLocation.value]
    }
  } catch {
    // El mapa sigue con destino/ruta aunque falle la última ubicación.
  }
  await loadRoute(true)
}

function connectWs() {
  try {
    socket = new WebSocket(trackingWsUrl())
  } catch {
    return
  }
  socket.onopen = () => {
    socket?.send(
      JSON.stringify({
        type: 'subscribe',
        accessToken: localStorage.getItem(TOKEN_KEY),
        numeroDocumento: doc,
      }),
    )
  }
  socket.onmessage = (event) => {
    try {
      const msg = JSON.parse(String(event.data))
      const loc = msg.payload?.location ?? msg.location
      if (msg.type === 'order_update' && loc) {
        liveLocation.value = { latitude: loc.latitude, longitude: loc.longitude }
        trail.value = [...trail.value, liveLocation.value].slice(-200)
        void loadRoute()
      }
    } catch {
      // Mensaje no JSON: ignorar.
    }
  }
}

async function generateLink() {
  busy.value = 'link'
  try {
    const { data } = await api.post(`/tracking/pedidos/${encodeURIComponent(doc)}/public-token`)
    publicLink.value = `${window.location.origin}/track/${data.token}`
    linkActive.value = true
    linkExpiresAt.value = data.expiresAt
    $q.notify({ type: 'positive', message: 'Enlace generado (el anterior quedó revocado)' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    busy.value = null
  }
}

async function copyLink() {
  if (publicLink.value && (await copyText(publicLink.value))) {
    $q.notify({ type: 'positive', message: 'Enlace copiado' })
  } else {
    $q.notify({ type: 'warning', message: 'Copia el enlace manualmente' })
  }
}

async function revokeLink() {
  busy.value = 'revoke'
  try {
    await api.delete(`/tracking/pedidos/${encodeURIComponent(doc)}/public-token`)
    publicLink.value = null
    linkActive.value = false
    $q.notify({ type: 'positive', message: 'Enlace revocado' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    busy.value = null
  }
}

async function react(reaction: string | null) {
  try {
    const { data } = await api.patch('/tracking/pedidos/transport-reaction', { numeroDocumento: doc, reaction })
    if (order.value) order.value.adminReaction = data.adminReaction
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  }
}

async function addObservation() {
  if (!newObservation.value.trim()) return
  busy.value = 'obs'
  try {
    const { data } = await api.post(`/tracking/pedidos/${encodeURIComponent(doc)}/transport-observations`, {
      body: newObservation.value.trim(),
    })
    observations.value.unshift(data.observation)
    newObservation.value = ''
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    busy.value = null
  }
}

async function deleteObservation(id: number) {
  try {
    await api.delete(`/tracking/pedidos/transport-observations/${id}`)
    observations.value = observations.value.filter((o) => o.id !== id)
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  }
}

onMounted(() => {
  unsubscribeGps = driverLocationService.subscribe((state) => {
    gps.value = state
    if (state.lastPosition && state.numeroDocumento === doc) liveLocation.value = state.lastPosition
  })
  void load()
  connectWs()
  // Respaldo polling si el WS no entrega (30 s, sin martillar la API).
  pollTimer = setInterval(() => {
    if (order.value && order.value.status < 2) void loadLive()
  }, 30_000)
})

onBeforeUnmount(() => {
  socket?.close()
  if (pollTimer) clearInterval(pollTimer)
  unsubscribeGps?.()
})
</script>
