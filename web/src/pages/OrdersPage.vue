<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
      <div class="fleet-page-head">
        <div>
          <h1 class="fleet-page-title">Pedidos<span class="fleet-page-title-dot">.</span></h1>
          <p class="fleet-page-sub">Standalone y ERP · actualiza para ver cambios</p>
        </div>
        <div class="fleet-head-actions">
          <button type="button" class="fleet-btn-refresh" :disabled="loading" @click="load">
            <q-icon name="refresh" :class="{ 'animate-spin': loading }" /> Actualizar
          </button>
          <button v-if="auth.isManager" type="button" class="fleet-btn-new" @click="manualOpen = true">
            <q-icon name="add" /> Pedido manual
          </button>
        </div>
      </div>

      <!-- KPIs originales con donut, clicables como filtro -->
      <div class="fleet-pedidos-kpi-grid">
        <button
          v-for="card in cards"
          :key="card.label"
          type="button"
          class="fleet-pedidos-kpi-card"
          :class="[card.cls, { 'is-active': filter === card.filter }]"
          :aria-pressed="filter === card.filter"
          @click="filter = card.filter"
        >
          <span class="fleet-pedidos-kpi-card__main">
            <span class="fleet-pedidos-kpi-card__copy">
              <span class="fleet-pedidos-kpi-card__label">{{ card.label }}</span>
              <span class="fleet-pedidos-kpi-card__value">{{ card.value }}</span>
              <span class="fleet-pedidos-kpi-card__meta">{{ card.meta }}</span>
            </span>
            <span class="fleet-pedidos-kpi-card__ring">
              <svg class="fleet-pedidos-kpi-donut" width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
                <defs>
                  <linearGradient :id="`kpi-grad-${card.key}`" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" :stop-color="card.from" />
                    <stop offset="100%" :stop-color="card.to" />
                  </linearGradient>
                </defs>
                <circle class="fleet-pedidos-kpi-donut__track" cx="28" cy="28" r="23" fill="none" stroke-width="6" />
                <circle
                  class="fleet-pedidos-kpi-donut__arc"
                  cx="28"
                  cy="28"
                  r="23"
                  fill="none"
                  stroke-width="6"
                  stroke-linecap="round"
                  :stroke="`url(#kpi-grad-${card.key})`"
                  :stroke-dasharray="`${(card.pct / 100) * 144.5} 144.5`"
                  transform="rotate(-90 28 28)"
                />
              </svg>
              <span class="fleet-pedidos-kpi-card__pct">{{ card.pct }}%</span>
            </span>
          </span>
        </button>
      </div>

      <div class="row q-col-gutter-sm q-mb-md items-center">
        <q-input
          v-model="search"
          label="Buscar por código o cliente"
          outlined
          dense
          clearable
          class="col-12 col-sm-5"
          debounce="200"
        >
          <template #prepend><q-icon name="search" /></template>
        </q-input>
        <q-btn-toggle
          v-model="filter"
          class="col-12 col-sm-auto orders-filter"
          no-caps
          toggle-color="primary"
          :options="filterOptions"
        />
      </div>

      <StateView
        :loading="loading"
        :error="error"
        :empty="!filtered.length"
        empty-text="No hay pedidos con ese filtro"
        @retry="load"
      >
        <div class="fleet-pedidos-cards">
          <article
            v-for="order in filtered"
            :key="order.numeroDocumento"
            class="owc"
            :class="{ 'owc--expanded': expanded === order.numeroDocumento }"
          >
            <div class="owc__header-row">
              <div class="owc__header">
                <div class="owc__header-top">
                  <div v-if="order.vehicle || order.claimedBy" class="owc__assignee">
                    <div class="owc__assignee-ring">
                      <span class="owc__assignee-initials">{{ initials(order) }}</span>
                    </div>
                    <span v-if="order.vehicle" class="owc__assignee-code">{{ order.vehicle.code }}</span>
                  </div>
                  <div class="owc__center">
                    <div class="owc__desc">
                      {{ order.descripcionPedido || order.customerName || 'Sin cliente' }}
                    </div>
                    <div class="owc__sub">
                      <q-icon name="person" size="15px" /> {{ order.customerName || 'Sin cliente' }}
                      · <q-icon name="place" size="15px" /> {{ order.destinationAddress || 'Sin dirección' }}
                    </div>
                    <div class="row items-center q-gutter-sm">
                      <span class="owc__doc-v">{{ order.numeroDocumento }}</span>
                      <span v-if="order.montoTotal != null" class="owc__amount-v">{{ fmtNum(order.montoTotal, 2) }}</span>
                    </div>
                    <div class="owc__badges">
                      <OrderStatusBadge :status="order.status" />
                      <span class="owc__pill" :class="order.source === 'manual' ? 'owc__pill--sync' : ''">
                        {{ order.source === 'manual' ? 'Manual' : 'ERP' }}
                      </span>
                      <span v-if="order.items?.length" class="owc__pill owc__pill--muted">
                        {{ order.items.length }} ítems
                      </span>
                      <span v-if="order.adminReaction" class="owc__pill owc__pill--reaction">
                        {{ reactionEmoji(order.adminReaction) }}
                      </span>
                      <span v-if="order.transportObservationsCount" class="owc__pill">
                        💬 {{ order.transportObservationsCount }}
                      </span>
                    </div>
                    <div v-if="order.claimedBy" class="owc__sub">
                      Encargado: <strong style="color: #e2e8f0">{{ order.claimedBy.fullName || order.claimedBy.email }}</strong>
                      <template v-if="order.vehicle"> · {{ order.vehicle.code }} {{ order.vehicle.name }}</template>
                    </div>
                  </div>
                </div>
              </div>
              <div class="owc__header-end">
                <div class="owc__timer" :class="timerTone(order)">
                  <span class="owc__timer-label">{{ order.status === 2 ? 'Facturado' : 'Desde factura' }}</span>
                  <span class="owc__timer-digits" :class="timerDigitTone(order)">{{ elapsed(order) }}</span>
                  <span class="owc__sub" style="font-size: 0.68rem">{{ fmtDate(order.invoicedAt) }}</span>
                </div>
              </div>
            </div>

            <ul v-if="expanded === order.numeroDocumento && order.items?.length" class="owc__items">
              <li v-for="(item, i) in order.items" :key="item.id ?? i" class="owc__item-row">
                <span class="owc__cell--desc">
                  {{ item.descripcionItem }}
                  <span v-if="item.codigoItem" class="owc__cell--code"> · {{ item.codigoItem }}</span>
                  <span v-if="item.materialCategory" class="lobo-muted"> · {{ item.materialCategory }}</span>
                </span>
                <span>
                  <span class="owc__cell--qty">{{ fmtNum(item.cantidad, 2) }}</span>
                  <span class="lobo-muted"> {{ item.codigoUnidadVenta || '' }}</span>
                  <span v-if="item.precio" class="owc__cell--price"> · {{ fmtNum(item.precio, 2) }}</span>
                </span>
              </li>
            </ul>

            <div class="owc__actions">
              <button
                v-if="order.items?.length"
                type="button"
                class="owc__btn"
                :aria-expanded="expanded === order.numeroDocumento"
                @click="expanded = expanded === order.numeroDocumento ? null : order.numeroDocumento"
              >
                <q-icon :name="expanded === order.numeroDocumento ? 'expand_less' : 'expand_more'" />
                {{ expanded === order.numeroDocumento ? 'Ocultar ítems' : 'Ver ítems' }}
              </button>
              <router-link
                class="owc__btn owc__btn--map"
                :to="{ name: 'order-detail', params: { numeroDocumento: order.numeroDocumento } }"
              >
                <q-icon name="map" /> Detalle / mapa
              </router-link>
              <q-space />
              <button
                v-if="auth.isDriver && order.status === 0"
                type="button"
                class="owc__btn owc__btn--take"
                :disabled="claiming === order.numeroDocumento"
                @click="claim(order)"
              >
                <q-icon name="pan_tool" />
                {{ claiming === order.numeroDocumento ? 'Reclamando…' : 'Tomar pedido' }}
              </button>
            </div>
          </article>
        </div>
      </StateView>

      <ManualOrderDialog v-model="manualOpen" @created="load" />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { api, apiErrorMessage, apiStatus, fmtDate, fmtNum } from 'src/services/api'
import { useAuthStore } from 'stores/auth'
import type { Order } from 'src/types/api'
import StateView from 'components/StateView.vue'
import OrderStatusBadge from 'components/OrderStatusBadge.vue'
import ManualOrderDialog from 'components/ManualOrderDialog.vue'

const auth = useAuthStore()
const $q = useQuasar()
const loading = ref(false)
const error = ref<string | null>(null)
const orders = ref<Order[]>([])
const search = ref('')
const filter = ref<'all' | 'available' | 'inway' | 'mine' | 'delivered'>('all')
const manualOpen = ref(false)
const claiming = ref<string | null>(null)
const expanded = ref<string | null>(null)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | null = null

const filterOptions = [
  { label: 'Todos', value: 'all' },
  { label: 'Disponibles', value: 'available' },
  { label: 'En camino', value: 'inway' },
  { label: 'Míos', value: 'mine' },
  { label: 'Entregados', value: 'delivered' },
]

const cards = computed(() => {
  const total = orders.value.length
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0)
  const pending = orders.value.filter((o) => o.status === 0).length
  const inway = orders.value.filter((o) => o.status === 1).length
  const done = orders.value.filter((o) => o.status === 2).length
  return [
    {
      key: 'pending', label: 'Pendientes', value: pending, pct: pct(pending),
      meta: 'Esperando repartidor', cls: 'fleet-pedidos-kpi-card--pending',
      filter: 'available' as const, from: '#fb923c', to: '#f43f5e',
    },
    {
      key: 'progress', label: 'En camino', value: inway, pct: pct(inway),
      meta: 'En reparto ahora', cls: 'fleet-pedidos-kpi-card--progress',
      filter: 'inway' as const, from: '#38bdf8', to: '#2196f3',
    },
    {
      key: 'done', label: 'Entregados', value: done, pct: pct(done),
      meta: 'Completados', cls: 'fleet-pedidos-kpi-card--done',
      filter: 'delivered' as const, from: '#4ade80', to: '#22c55e',
    },
    {
      key: 'sync', label: 'Total cargado', value: total, pct: total ? 100 : 0,
      meta: 'Standalone + ERP', cls: 'fleet-pedidos-kpi-card--sync',
      filter: 'all' as const, from: '#a78bfa', to: '#2196f3',
    },
  ]
})

const filtered = computed(() => {
  const q = (search.value || '').toLowerCase()
  return orders.value.filter((o) => {
    if (filter.value === 'available' && o.status !== 0) return false
    if (filter.value === 'inway' && o.status !== 1) return false
    if (filter.value === 'delivered' && o.status !== 2) return false
    if (filter.value === 'mine' && o.claimedByUserId !== auth.user?.id) return false
    if (q && !`${o.numeroDocumento} ${o.customerName ?? ''}`.toLowerCase().includes(q)) return false
    return true
  })
})

function reactionEmoji(r: string) {
  return ({ like: '👍', love: '❤️', care: '🤗', haha: '😂', wow: '😮', sad: '😢', angry: '😠' })[r] ?? ''
}

function initials(order: Order) {
  const name = order.claimedBy?.fullName || order.claimedBy?.email || order.vehicle?.code || '?'
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

function elapsedMinutes(order: Order) {
  if (!order.invoicedAt) return null
  const start = new Date(order.invoicedAt).getTime()
  if (Number.isNaN(start)) return null
  return Math.max(0, Math.floor((now.value - start) / 60000))
}

function elapsed(order: Order) {
  const mins = elapsedMinutes(order)
  if (mins == null) return '—'
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  return `${h} h ${String(mins % 60).padStart(2, '0')} min`
}

function timerTone(order: Order) {
  const mins = elapsedMinutes(order)
  if (order.status === 2 || mins == null) return ''
  return mins >= 60 ? 'owc__timer--tone-danger' : mins >= 25 ? 'owc__timer--tone-warn' : ''
}

function timerDigitTone(order: Order) {
  const mins = elapsedMinutes(order)
  if (order.status === 2 || mins == null) return ''
  return mins >= 60 ? 'owc__timer-digit--danger' : mins >= 25 ? 'owc__timer-digit--warn' : ''
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const { data } = await api.get('/tracking/pedidos/stored', { params: { page: 1, perPage: 200 } })
    orders.value = data.data ?? []
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function claim(order: Order) {
  claiming.value = order.numeroDocumento
  try {
    await api.post('/tracking/pedidos/claim', { numeroDocumento: order.numeroDocumento })
    $q.notify({ type: 'positive', message: `Pedido ${order.numeroDocumento} reclamado` })
    await load()
  } catch (e) {
    const msg = apiErrorMessage(e)
    $q.notify({
      type: 'negative',
      message: apiStatus(e) === 409 ? `${msg} Abre tu turno con vehículo en la pestaña Turno.` : msg,
      timeout: 6000,
    })
  } finally {
    claiming.value = null
  }
}

onMounted(() => {
  void load()
  timer = setInterval(() => {
    now.value = Date.now()
  }, 30000)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.orders-filter {
  border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: 12px;
  overflow: hidden;
  background: rgba(15, 23, 42, 0.55);
  backdrop-filter: blur(12px);
}
.animate-spin {
  animation: orders-spin 0.9s linear infinite;
}
@keyframes orders-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .animate-spin {
    animation: none;
  }
}
</style>
