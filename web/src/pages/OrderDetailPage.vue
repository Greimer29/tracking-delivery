<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
    <button type="button" class="fleet-btn-refresh q-mb-md" @click="$router.push({ name: 'orders' })">
      <q-icon name="arrow_back" /> Pedidos
    </button>
    <StateView :loading="loading" :error="error" :empty="!order && !loading" empty-text="Pedido no encontrado" @retry="load">
      <template v-if="order">
        <div class="fleet-page-head">
          <div>
            <h1 class="fleet-page-title">{{ order.numeroDocumento }}<span class="fleet-page-title-dot">.</span></h1>
            <p class="fleet-page-sub">{{ order.customerName || 'Sin cliente' }} · {{ order.destinationAddress || 'Sin dirección' }}</p>
          </div>
          <div class="fleet-head-actions">
            <OrderStatusBadge :status="order.status" />
            <span class="owc__pill" :class="order.source === 'manual' ? 'owc__pill--sync' : ''">
              {{ order.source === 'manual' ? 'Manual (standalone)' : 'ERP' }}
            </span>
            <span v-if="order.adminReaction" class="owc__pill owc__pill--reaction">{{ reactionEmoji(order.adminReaction) }}</span>
          </div>
        </div>

        <div class="row q-col-gutter-md">
          <div class="col-12 col-md-7">
            <section class="fleet-glass-panel">
              <q-card-section>
                <h2 class="fleet-section-title">Cliente y destino<span class="fleet-page-title-dot">.</span></h2>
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
            </section>

            <section class="fleet-glass-panel">
              <q-card-section>
                <h2 class="fleet-section-title">Mapa en vivo<span class="fleet-page-title-dot">.</span></h2>
                <LiveRouteMap :driver="liveLocation" :destination="destinationCoord" :route="routeResult" :trail="trail" />
                <div v-if="routeError" class="lobo-muted text-caption q-mt-sm">{{ routeError }}</div>
              </q-card-section>
            </section>

            <section class="fleet-glass-panel">
              <q-card-section>
                <h2 class="fleet-section-title">Productos / materiales<span class="fleet-page-title-dot">.</span></h2>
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
            </section>
          </div>

          <div class="col-12 col-md-5">
            <section class="fleet-glass-panel">
              <q-card-section class="q-gutter-sm">
                <h2 class="fleet-section-title">Acciones<span class="fleet-page-title-dot">.</span></h2>
                <button v-if="auth.isDriver && order.status === 0" type="button" class="owc__btn owc__btn--take full-width"
                  :disabled="busy === 'claim'" @click="claim">
                  <q-icon name="pan_tool" /> {{ busy === 'claim' ? 'Reclamando…' : 'Tomar pedido' }}
                </button>
                <button v-if="order.status === 1 && (auth.isDriver || auth.isManager)" type="button"
                  class="owc__btn owc__btn--done full-width" :disabled="busy === 'complete'" @click="complete">
                  <q-icon name="check_circle" /> Marcar entregado
                </button>
                <button v-if="auth.isManager && order.status === 0" type="button"
                  class="owc__btn owc__btn--done full-width" :disabled="busy === 'complete'" @click="complete">
                  <q-icon name="check_circle" /> Marcar entregado (gerencia)
                </button>
                <template v-if="order.status === 1 && (auth.isDriver || auth.isAdmin)">
                  <button type="button" class="owc__btn full-width"
                    :class="gps.active ? 'owc__btn--route-missing' : 'owc__btn--map'"
                    :disabled="busy === 'location'" @click="toggleGps">
                    <q-icon :name="gps.active ? 'location_off' : 'my_location'" />
                    {{ gps.active ? 'Detener GPS en segundo plano' : 'Compartir ubicación (GPS)' }}
                  </button>
                  <div v-if="gps.active" class="lobo-muted text-caption">
                    GPS {{ gps.native ? 'en segundo plano activo' : 'web activo (mantén la pestaña abierta)' }}
                    <template v-if="gps.lastSentAt"> · último envío {{ fmtDate(gps.lastSentAt) }}</template>
                  </div>
                  <div v-if="gps.error" class="lobo-banner lobo-banner--error">{{ gps.error }}</div>
                </template>
                <div v-if="order.status === 2" class="lobo-banner lobo-banner--success"><q-icon name="check_circle" /> Entrega completada</div>
              </q-card-section>
            </section>

            <section v-if="auth.isManager" class="fleet-glass-panel">
              <q-card-section class="q-gutter-sm">
                <div class="text-subtitle1 lobo-title">Enlace público de seguimiento</div>
                <div class="lobo-muted text-caption">
                  Genera un enlace seguro para el cliente. Generar uno nuevo revoca el anterior.
                </div>
                <div v-if="publicLink" class="row items-center q-gutter-sm">
                  <q-input :model-value="publicLink" readonly outlined dense class="col" />
                  <button type="button" class="owc__btn owc__btn--take" @click="copyLink">
                    <q-icon name="content_copy" /> Copiar
                  </button>
                </div>
                <div v-else-if="linkActive" class="lobo-muted text-caption">
                  Hay un enlace activo (vence {{ fmtDate(linkExpiresAt) }}), pero por seguridad no se puede
                  volver a mostrar: genera uno nuevo si lo necesitas.
                </div>
                <div class="row q-gutter-sm">
                  <button type="button" class="owc__btn owc__btn--map" :disabled="busy === 'link'" @click="generateLink">
                    <q-icon name="link" /> {{ publicLink || linkActive ? 'Generar nuevo enlace' : 'Generar enlace' }}
                  </button>
                  <button v-if="linkActive || publicLink" type="button" class="owc__btn owc__btn--route-missing"
                    :disabled="busy === 'revoke'" @click="revokeLink">
                    <q-icon name="link_off" /> Revocar
                  </button>
                </div>
              </q-card-section>
            </section>

            <section v-if="auth.isAdmin" class="fleet-glass-panel">
              <q-card-section>
                <h2 class="fleet-section-title">Reacción del gerente<span class="fleet-page-title-dot">.</span></h2>
                <div class="orb" style="border-radius: 14px; border: 1px solid rgba(148,163,184,0.12)">
                  <div class="orb__row">
                    <button
                      v-for="r in reactions"
                      :key="r.value"
                      type="button"
                      class="orb__trigger"
                      :class="{ 'orb__trigger--active': order.adminReaction === r.value }"
                      :aria-label="r.label"
                      :aria-pressed="order.adminReaction === r.value"
                      @click="react(r.value)"
                    >
                      {{ r.emoji }}
                      <q-tooltip>{{ r.label }}</q-tooltip>
                    </button>
                    <button v-if="order.adminReaction" type="button" class="owc__btn" @click="react(null)">Quitar</button>
                  </div>
                </div>
                <div class="lobo-muted text-caption">Las reacciones negativas penalizan el score en reportes.</div>
              </q-card-section>
            </section>

            <section v-if="auth.isManager" class="tom-dialog">
              <div class="tom-head">
                <div>
                  <h2 class="tom-title">Observaciones de transporte</h2>
                  <p class="lobo-muted text-caption" style="margin: 0.25rem 0 0">Notas internas de gerencia sobre este pedido.</p>
                </div>
              </div>
              <div class="q-pa-md">
                <div v-if="observations.length" class="column q-gutter-sm">
                  <div v-for="obs in observations" :key="obs.id" class="tom-item">
                    <div class="col">
                      <p class="tom-item-body">{{ obs.body }}</p>
                      <p class="tom-item-meta">{{ obs.author?.fullName || obs.author?.email }} · {{ fmtDate(obs.createdAt) }}</p>
                    </div>
                    <q-btn flat round dense icon="delete" color="negative" aria-label="Eliminar observación"
                      @click="deleteObservation(obs.id)" />
                  </div>
                </div>
                <div v-else class="lobo-muted">Sin observaciones</div>
                <div class="row q-gutter-sm q-mt-md">
                  <q-input v-model="newObservation" label="Nueva observación" outlined dense class="col" @keyup.enter="addObservation" />
                  <button type="button" class="owc__btn owc__btn--take" :disabled="busy === 'obs'" @click="addObservation">
                    <q-icon name="send" /> Agregar
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </template>
    </StateView>
    </div>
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

function reactionEmoji(r: string) {
  return ({ like: '👍', love: '❤️', care: '🤗', haha: '😂', wow: '😮', sad: '😢', angry: '😠' })[r] ?? ''
}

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
