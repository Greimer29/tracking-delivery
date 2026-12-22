<template>
  <q-page class="olm-page">
    <div class="olm-shell">
      <div
        class="olm-stage"
        :class="{
          'has-bottom': !!order,
          'is-bottom-collapsed': !bottomOpen,
          'is-left-collapsed': !leftOpen,
        }"
      >
        <LiveRouteMap
          v-if="order"
          fullscreen
          :driver="liveLocation"
          :destination="destinationCoord"
          :route="routeResult"
          :trail="trail"
          :fit-padding="fitPadding"
        />

        <div v-if="!order" class="olm-state">
          <div class="column items-center q-gutter-md" style="width: min(560px, 90vw)">
            <StateView
              :loading="loading"
              :error="error"
              :empty="!order && !loading"
              empty-text="Pedido no encontrado"
              @retry="load"
            />
            <button v-if="!loading" type="button" class="olm-back-btn" @click="$router.push({ name: 'orders' })">
              <q-icon name="arrow_back" /> Pedidos
            </button>
          </div>
        </div>

        <template v-if="order">
          <div v-if="routeError" class="olm-error" role="status">{{ routeError }}</div>

          <!-- Móvil: píldora superior compacta -->
          <div class="olm-mobile-top">
            <button
              type="button"
              class="olm-map-icon-btn"
              aria-label="Volver a Pedidos"
              @click="$router.push({ name: 'orders' })"
            >
              <q-icon name="arrow_back" size="20px" />
            </button>
            <div class="olm-mobile-top__main">
              <span class="olm-mobile-top__doc"><span class="olm-order-title__hash">#</span>{{ order.numeroDocumento }}</span>
              <OrderStatusBadge :status="order.status" />
            </div>
            <button
              type="button"
              class="olm-map-icon-btn olm-mobile-top__toggle"
              :aria-expanded="leftOpen"
              :aria-label="leftOpen ? 'Ocultar detalle del pedido' : 'Ver detalle del pedido'"
              @click="leftOpen = !leftOpen"
            >
              <q-icon :name="leftOpen ? 'expand_less' : 'info'" size="20px" />
            </button>
          </div>

          <!-- Escritorio: reabrir panel izquierdo -->
          <button
            v-if="!leftOpen"
            type="button"
            class="olm-map-icon-btn olm-left-reopen"
            aria-label="Mostrar panel del pedido"
            title="Mostrar panel del pedido"
            @click="leftOpen = true"
          >
            <q-icon name="chevron_right" size="22px" />
          </button>

          <!-- Panel izquierdo glass -->
          <aside v-if="leftOpen" class="olm-left-panel" aria-label="Detalle del pedido">
            <div class="olm-left-scroll">
              <div class="olm-panel-head">
                <button type="button" class="olm-back-btn" @click="$router.push({ name: 'orders' })">
                  <q-icon name="arrow_back" size="18px" /> Pedidos
                </button>
                <q-space />
                <button
                  type="button"
                  class="olm-icon-btn olm-desktop-collapse"
                  aria-label="Ocultar panel"
                  title="Ocultar panel"
                  @click="leftOpen = false"
                >
                  <q-icon name="chevron_left" size="20px" />
                </button>
                <button
                  type="button"
                  class="olm-icon-btn olm-mobile-only"
                  aria-label="Cerrar detalle"
                  @click="leftOpen = false"
                >
                  <q-icon name="close" size="20px" />
                </button>
              </div>

              <div>
                <div class="olm-order-title-row">
                  <h1 class="olm-order-title"><span class="olm-order-title__hash">#</span>{{ order.numeroDocumento }}</h1>
                  <OrderStatusBadge :status="order.status" />
                  <span class="owc__pill" :class="order.source === 'manual' ? 'owc__pill--sync' : ''">
                    {{ order.source === 'manual' ? 'Manual' : 'ERP' }}
                  </span>
                  <span v-if="order.adminReaction" class="owc__pill owc__pill--reaction">{{ reactionEmoji(order.adminReaction) }}</span>
                </div>
                <div v-if="order.montoTotal != null" class="olm-amount q-mt-xs">
                  {{ fmtMoney(order.montoTotal) }}<small>Total</small>
                </div>
              </div>

              <div class="olm-info-list">
                <div class="olm-info-row"><q-icon name="person" size="18px" /> <span>{{ order.customerName || 'Sin cliente' }}</span></div>
                <div class="olm-info-row"><q-icon name="place" size="18px" /> <span>{{ order.destinationAddress || 'Sin dirección' }}</span></div>
                <div v-if="order.destinationNote" class="olm-info-row olm-info-row--muted">
                  <q-icon name="sticky_note_2" size="18px" /> <span>{{ order.destinationNote }}</span>
                </div>
                <div v-if="order.vehicle" class="olm-info-row">
                  <q-icon name="directions_car" size="18px" />
                  <span>
                    {{ order.vehicle.code }} · {{ order.vehicle.name }}
                    <template v-if="order.claimedBy"> — {{ order.claimedBy.fullName || order.claimedBy.email }}</template>
                  </span>
                </div>
                <div v-else-if="order.claimedBy" class="olm-info-row">
                  <q-icon name="sports_motorsports" size="18px" />
                  <span>{{ order.claimedBy.fullName || order.claimedBy.email }}</span>
                </div>
              </div>

              <div class="olm-metrics" aria-label="Métricas del traslado">
                <div class="olm-metric">
                  <span class="olm-metric__k">Distancia</span>
                  <span class="olm-metric__v">{{ routeResult ? fmtDistance(routeResult.distanceMeters) : '—' }}</span>
                </div>
                <div class="olm-metric">
                  <span class="olm-metric__k">ETA</span>
                  <span class="olm-metric__v">{{ routeResult ? fmtEta(routeResult.durationSeconds) : '—' }}</span>
                </div>
                <div class="olm-metric">
                  <span class="olm-metric__k">Unidad</span>
                  <span class="olm-metric__v">{{ order.vehicle?.code ?? order.vehicleId ?? '—' }}</span>
                </div>
              </div>
              <div class="olm-hint">
                Facturado: {{ fmtDate(order.invoicedAt) }}
                <template v-if="order.transportStartedAt"> · Salida: {{ fmtDate(order.transportStartedAt) }}</template>
                <template v-if="order.shiftId"> · Turno #{{ order.shiftId }}</template>
              </div>

              <div class="olm-section">
                <h2 class="olm-section-title">Acciones</h2>
                <div class="olm-actions">
                  <button v-if="auth.isDriver && order.status === 0" type="button" class="owc__btn owc__btn--take"
                    :disabled="busy === 'claim'" @click="claim">
                    <q-icon name="pan_tool" /> {{ busy === 'claim' ? 'Reclamando…' : 'Tomar pedido' }}
                  </button>
                  <button v-if="order.status === 1 && (auth.isDriver || auth.isManager)" type="button"
                    class="owc__btn owc__btn--done" :disabled="busy === 'complete'" @click="complete">
                    <q-icon name="check_circle" /> Marcar entregado
                  </button>
                  <button v-if="auth.isManager && order.status === 0" type="button"
                    class="owc__btn owc__btn--done" :disabled="busy === 'complete'" @click="complete">
                    <q-icon name="check_circle" /> Marcar entregado (gerencia)
                  </button>
                  <template v-if="order.status === 1 && (auth.isDriver || auth.isAdmin)">
                    <button type="button" class="owc__btn"
                      :class="gps.active ? 'owc__btn--route-missing' : 'owc__btn--map'"
                      :disabled="busy === 'location'" @click="toggleGps">
                      <q-icon :name="gps.active ? 'location_off' : 'my_location'" />
                      {{ gps.active ? 'Detener GPS en segundo plano' : 'Compartir ubicación (GPS)' }}
                    </button>
                    <div v-if="gps.active" class="olm-hint">
                      GPS {{ gps.native ? 'en segundo plano activo' : 'web activo (mantén la pestaña abierta)' }}
                      <template v-if="gps.lastSentAt"> · último envío {{ fmtDate(gps.lastSentAt) }}</template>
                    </div>
                    <div v-if="gps.error" class="lobo-banner lobo-banner--error">{{ gps.error }}</div>
                  </template>
                  <div v-if="order.status === 2" class="lobo-banner lobo-banner--success"><q-icon name="check_circle" /> Entrega completada</div>
                </div>
              </div>

              <div v-if="auth.isManager" class="olm-section">
                <h2 class="olm-section-title">Enlace público de seguimiento</h2>
                <div v-if="publicLink" class="olm-link-row">
                  <q-input :model-value="publicLink" readonly outlined dense />
                  <button type="button" class="owc__btn owc__btn--take" aria-label="Copiar enlace" @click="copyLink">
                    <q-icon name="content_copy" />
                  </button>
                </div>
                <div v-else-if="linkActive" class="olm-hint">
                  Hay un enlace activo (vence {{ fmtDate(linkExpiresAt) }}), pero por seguridad no se puede
                  volver a mostrar: genera uno nuevo si lo necesitas.
                </div>
                <div class="olm-link-actions">
                  <button type="button" class="owc__btn owc__btn--map" :disabled="busy === 'link'" @click="generateLink">
                    <q-icon name="link" /> {{ publicLink || linkActive ? 'Generar nuevo' : 'Generar enlace' }}
                  </button>
                  <button v-if="linkActive || publicLink" type="button" class="owc__btn owc__btn--route-missing"
                    :disabled="busy === 'revoke'" @click="revokeLink">
                    <q-icon name="link_off" /> Revocar
                  </button>
                </div>
              </div>
            </div>
          </aside>

          <!-- Panel inferior glass: productos, reacción y observaciones -->
          <section class="olm-bottom-panel" :class="{ 'is-collapsed': !bottomOpen }" aria-label="Productos y notas">
            <button
              type="button"
              class="olm-bottom-panel__head"
              :aria-expanded="bottomOpen"
              @click="bottomOpen = !bottomOpen"
            >
              <span class="olm-bottom-panel__title">Productos / materiales</span>
              <span class="olm-bottom-panel__count">{{ order.items?.length ?? 0 }}</span>
              <span v-if="auth.isManager && observations.length" class="olm-bottom-panel__count">
                {{ observations.length }} obs.
              </span>
              <span class="olm-bottom-panel__hint">
                {{ bottomOpen ? 'Ocultar' : 'Ver detalle' }}
                <q-icon :name="bottomOpen ? 'expand_more' : 'expand_less'" size="18px" />
              </span>
            </button>
            <div v-show="bottomOpen" class="olm-bottom-panel__body" :class="{ 'olm-bottom-panel__body--single': !auth.isManager }">
              <div class="olm-bottom-col">
                <ul class="olm-items">
                  <li v-for="(item, i) in order.items" :key="item.id ?? i" class="olm-item">
                    <div>
                      <div class="olm-item__name">{{ item.descripcionItem }}</div>
                      <div class="olm-item__meta">
                        {{ fmtNum(item.cantidad, 2) }} {{ item.codigoUnidadVenta || '' }}
                        <template v-if="item.materialCategory"> · {{ item.materialCategory }}</template>
                        <template v-if="item.codigoItem"> · {{ item.codigoItem }}</template>
                      </div>
                    </div>
                    <div v-if="item.precio" class="olm-item__price">{{ fmtMoney(item.precio) }}</div>
                  </li>
                  <li v-if="!order.items?.length" class="olm-item"><span class="lobo-muted">Sin ítems</span></li>
                </ul>
              </div>

              <div v-if="auth.isManager" class="olm-bottom-col">
                <template v-if="auth.isAdmin">
                  <h2 class="olm-section-title">Reacción del gerente</h2>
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
                </template>

                <h2 class="olm-section-title">Observaciones de transporte</h2>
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
                <div v-else class="olm-hint">Sin observaciones</div>
                <div class="row q-gutter-sm">
                  <q-input v-model="newObservation" label="Nueva observación" outlined dense class="col" @keyup.enter="addObservation" />
                  <button type="button" class="owc__btn owc__btn--take" :disabled="busy === 'obs'" @click="addObservation">
                    <q-icon name="send" /> Agregar
                  </button>
                </div>
              </div>
            </div>
          </section>
        </template>
      </div>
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

// Paneles flotantes (diseño original OrderLiveMapPage): colapsables.
const isMobile = computed(() => $q.screen.width < 768)
const leftOpen = ref($q.screen.width >= 768)
const bottomOpen = ref($q.screen.width >= 768)

const fitPadding = computed(() => {
  if (isMobile.value) {
    return { top: 84, bottom: bottomOpen.value ? 300 : 130, left: 36, right: 36 }
  }
  return {
    top: 64,
    bottom: bottomOpen.value ? 320 : 120,
    left: leftOpen.value ? 400 : 64,
    right: 72,
  }
})

function fmtMoney(value: number | string | null | undefined): string {
  const n = Number(value ?? 0)
  return `$${(Number.isFinite(n) ? n : 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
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

<style scoped>
.olm-mobile-only {
  display: none;
}
@media (max-width: 767px) {
  .olm-mobile-only {
    display: inline-grid;
  }
}
</style>
