<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
      <div class="fleet-page-head">
        <div>
          <h1 class="fleet-page-title">Pedidos<span class="fleet-page-title-dot">.</span></h1>
          <p class="fleet-page-sub">Standalone y ERP · actualiza para ver cambios</p>
        </div>
        <div class="fleet-head-actions">
          <div v-if="auth.isManager" class="orders-view-toggle" role="group" aria-label="Vista de pedidos">
            <button
              type="button"
              class="orders-view-btn"
              :class="{ 'is-active': viewMode === 'table' }"
              @click="viewMode = 'table'"
            >
              <q-icon name="table_chart" size="16px" /> Monitor tabla
            </button>
            <button
              type="button"
              class="orders-view-btn"
              :class="{ 'is-active': viewMode === 'cards' }"
              @click="viewMode = 'cards'"
            >
              <q-icon name="view_agenda" size="16px" /> Tarjetas
            </button>
          </div>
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

      <!-- Barra de filtros compacta (Admin/Supervisor: filtros avanzados + Exportar CSV) -->
      <div v-if="auth.isManager" class="orders-admin-filters">
        <q-input
          v-model="search"
          placeholder="Buscar factura o cliente…"
          outlined
          dense
          hide-bottom-space
          clearable
          debounce="200"
          class="orders-flt orders-flt--search"
        >
          <template #prepend><q-icon name="search" size="18px" /></template>
        </q-input>

        <q-select
          v-model="filter"
          :options="adminStatusOptions"
          emit-value
          map-options
          outlined
          dense
          hide-bottom-space
          label="Estado"
          class="orders-flt orders-flt--sm"
        />

        <q-select
          v-model="driverFilter"
          :options="driverFilterOptions"
          emit-value
          map-options
          outlined
          dense
          hide-bottom-space
          clearable
          label="Repartidor"
          class="orders-flt orders-flt--md"
        />

        <q-select
          v-model="vehicleFilter"
          :options="vehicleFilterOptions"
          emit-value
          map-options
          outlined
          dense
          hide-bottom-space
          clearable
          label="Vehículo"
          class="orders-flt orders-flt--md"
        />

        <q-select
          v-model="reactionFilter"
          :options="reactionFilterOptions"
          emit-value
          map-options
          outlined
          dense
          hide-bottom-space
          label="Reacción"
          class="orders-flt orders-flt--sm"
        />

        <q-input
          v-model="dateFrom"
          type="date"
          outlined
          dense
          hide-bottom-space
          label="Desde"
          stack-label
          class="orders-flt orders-flt--date"
        />

        <q-input
          v-model="dateTo"
          type="date"
          outlined
          dense
          hide-bottom-space
          label="Hasta"
          stack-label
          class="orders-flt orders-flt--date"
        />

        <button
          v-if="hasExtraFilters"
          type="button"
          class="orders-flt-clear"
          title="Limpiar filtros"
          @click="clearAdminFilters"
        >
          <q-icon name="filter_alt_off" size="16px" />
        </button>

        <button
          type="button"
          class="orders-csv-btn"
          :disabled="!filtered.length"
          @click="exportCsv"
        >
          <q-icon name="download" size="16px" /> Exportar CSV
        </button>
      </div>

      <!-- Barra de filtros clásica para conductores -->
      <div v-else class="row q-col-gutter-sm q-mb-md items-center">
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
        <!-- MONITOR TABLA ADMIN -->
        <div v-if="auth.isManager && viewMode === 'table'" class="orders-table-panel">
          <q-table
            :rows="filtered"
            :columns="tableColumns"
            row-key="numeroDocumento"
            flat
            dark
            dense
            :pagination="{ rowsPerPage: 20 }"
            :rows-per-page-options="[10, 20, 50, 0]"
            class="orders-monitor-table"
          >
            <template #body-cell-numeroDocumento="props">
              <q-td :props="props">
                <router-link
                  class="orders-doc-link"
                  :to="{ name: 'order-detail', params: { numeroDocumento: props.row.numeroDocumento } }"
                >
                  {{ props.row.numeroDocumento }}
                </router-link>
                <div class="orders-doc-meta">
                  <span class="orders-src-tag" :class="{ 'is-manual': props.row.source === 'manual' }">
                    {{ props.row.source === 'manual' ? 'Manual' : 'ERP' }}
                  </span>
                  <span v-if="props.row.items?.length" class="orders-muted">
                    · {{ props.row.items.length }} ítems
                  </span>
                </div>
              </q-td>
            </template>

            <template #body-cell-status="props">
              <q-td :props="props">
                <OrderStatusBadge :status="props.row.status" />
              </q-td>
            </template>

            <template #body-cell-customer="props">
              <q-td :props="props">
                <div class="orders-cust-name">{{ props.row.customerName || 'Sin cliente' }}</div>
                <div class="orders-cust-addr" :title="props.row.destinationAddress || ''">
                  {{ props.row.destinationAddress || 'Sin dirección' }}
                </div>
              </q-td>
            </template>

            <template #body-cell-montoTotal="props">
              <q-td :props="props" class="text-right">
                <span class="orders-amount">{{ fmtCurrency(orderAmount(props.row)) }}</span>
              </q-td>
            </template>

            <template #body-cell-assignee="props">
              <q-td :props="props">
                <div v-if="props.row.claimedBy || props.row.vehicle">
                  <div class="orders-driver-name">
                    {{ props.row.claimedBy?.fullName || props.row.claimedBy?.email || 'Sin repartidor' }}
                  </div>
                  <div v-if="props.row.vehicle" class="orders-veh-sub">
                    {{ props.row.vehicle.code }} · {{ props.row.vehicle.name }}
                  </div>
                </div>
                <span v-else class="orders-unassigned">Sin asignar</span>
              </q-td>
            </template>

            <template #body-cell-elapsed="props">
              <q-td :props="props">
                <span class="orders-time-pill" :class="timePillClass(props.row)">
                  {{ orderDurationText(props.row) }}
                </span>
                <div class="orders-time-date">{{ fmtDate(props.row.invoicedAt || props.row.createdAt) }}</div>
              </q-td>
            </template>

            <template #body-cell-evaluation="props">
              <q-td :props="props">
                <div class="orders-eval-cell">
                  <template v-if="auth.isAdmin">
                    <button
                      type="button"
                      class="orders-react-btn"
                      :class="{ 'is-pos': isPositive(props.row.adminReaction) }"
                      :disabled="reactingDoc === props.row.numeroDocumento"
                      title="Evaluación positiva"
                      @click="toggleReaction(props.row, 'like')"
                    >
                      👍
                    </button>
                    <button
                      type="button"
                      class="orders-react-btn"
                      :class="{ 'is-neg': isNegative(props.row.adminReaction) }"
                      :disabled="reactingDoc === props.row.numeroDocumento"
                      title="Evaluación negativa"
                      @click="toggleReaction(props.row, 'angry')"
                    >
                      👎
                    </button>
                  </template>
                  <span v-else-if="props.row.adminReaction" class="orders-react-readonly">
                    {{ reactionEmoji(props.row.adminReaction) }}
                  </span>

                  <button
                    type="button"
                    class="orders-note-btn"
                    title="Agregar nota de gerencia"
                    @click="openNoteDialog(props.row)"
                  >
                    <q-icon name="comment" size="15px" />
                    <span v-if="props.row.transportObservationsCount">
                      {{ props.row.transportObservationsCount }}
                    </span>
                  </button>
                </div>
              </q-td>
            </template>

            <template #body-cell-actions="props">
              <q-td :props="props" class="text-right">
                <div class="orders-act-cell">
                  <router-link
                    class="orders-icon-btn orders-icon-btn--blue"
                    title="Abrir mapa en vivo / detalle"
                    :to="{ name: 'order-detail', params: { numeroDocumento: props.row.numeroDocumento } }"
                  >
                    <q-icon name="map" size="16px" />
                  </router-link>
                  <button
                    type="button"
                    class="orders-icon-btn"
                    title="Reasignar chofer o vehículo"
                    @click="openAssignDialog(props.row)"
                  >
                    <q-icon name="swap_horiz" size="16px" />
                  </button>
                  <button
                    type="button"
                    class="orders-icon-btn"
                    :disabled="copyingDoc === props.row.numeroDocumento"
                    title="Copiar enlace público de seguimiento"
                    @click="copyPublicLink(props.row)"
                  >
                    <q-icon name="link" size="16px" />
                  </button>
                </div>
              </q-td>
            </template>
          </q-table>
        </div>

        <!-- VISTA TARJETAS (conductores y opción admin) -->
        <div v-else class="fleet-pedidos-cards">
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

      <!-- Modal Reasignar Chofer / Vehículo -->
      <q-dialog v-model="assignDialog.open">
        <q-card class="orders-modal-card">
          <q-card-section class="row items-center justify-between q-pb-sm">
            <div>
              <div class="text-subtitle1 text-weight-bold text-white">Reasignar pedido</div>
              <div class="text-caption text-grey-4">
                #{{ assignDialog.order?.numeroDocumento }} · {{ assignDialog.order?.customerName || 'Sin cliente' }}
              </div>
            </div>
            <q-btn flat round dense icon="close" color="grey-4" v-close-popup />
          </q-card-section>
          <q-card-section class="q-gutter-md">
            <q-select
              v-model="assignDialog.driverId"
              :options="driverFilterOptions"
              emit-value
              map-options
              outlined
              dense
              clearable
              label="Repartidor asignado"
            />
            <q-select
              v-model="assignDialog.vehicleId"
              :options="vehicleFilterOptions"
              emit-value
              map-options
              outlined
              dense
              clearable
              label="Vehículo asignado"
            />
          </q-card-section>
          <q-card-actions align="right" class="q-px-md q-pb-md">
            <q-btn flat no-caps color="grey-4" label="Cancelar" v-close-popup />
            <q-btn
              color="primary"
              no-caps
              label="Guardar asignación"
              :loading="assignDialog.saving"
              @click="saveAssignment"
            />
          </q-card-actions>
        </q-card>
      </q-dialog>

      <!-- Modal Nota Rápida de Gerencia -->
      <q-dialog v-model="noteDialog.open">
        <q-card class="orders-modal-card">
          <q-card-section class="row items-center justify-between q-pb-sm">
            <div>
              <div class="text-subtitle1 text-weight-bold text-white">Nota de evaluación</div>
              <div class="text-caption text-grey-4">
                #{{ noteDialog.order?.numeroDocumento }} · {{ noteDialog.order?.customerName || 'Sin cliente' }}
              </div>
            </div>
            <q-btn flat round dense icon="close" color="grey-4" v-close-popup />
          </q-card-section>
          <q-card-section>
            <q-input
              v-model="noteDialog.body"
              type="textarea"
              outlined
              autogrow
              label="Observación de gerencia"
              placeholder="Ej: Entregado a tiempo, cliente confirmó conformidad…"
            />
          </q-card-section>
          <q-card-actions align="right" class="q-px-md q-pb-md">
            <q-btn flat no-caps color="grey-4" label="Cancelar" v-close-popup />
            <q-btn
              color="primary"
              no-caps
              label="Guardar nota"
              :loading="noteDialog.saving"
              :disable="!noteDialog.body.trim()"
              @click="saveNote"
            />
          </q-card-actions>
        </q-card>
      </q-dialog>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useQuasar, type QTableColumn } from 'quasar'
import { api, apiErrorMessage, apiStatus, copyText, fmtCurrency, fmtDate, fmtNum } from 'src/services/api'
import { useAuthStore } from 'stores/auth'
import type { AssignOptions, Order } from 'src/types/api'
import StateView from 'components/StateView.vue'
import OrderStatusBadge from 'components/OrderStatusBadge.vue'
import ManualOrderDialog from 'components/ManualOrderDialog.vue'

const POSITIVE_REACTIONS = ['like', 'love', 'care']
const NEGATIVE_REACTIONS = ['sad', 'angry']

const auth = useAuthStore()
const $q = useQuasar()
const loading = ref(false)
const error = ref<string | null>(null)
const orders = ref<Order[]>([])
const assignOptions = ref<AssignOptions>({ drivers: [], vehicles: [] })

const viewMode = ref<'table' | 'cards'>(
  auth.isManager && $q.screen.width >= 1024 ? 'table' : 'cards',
)
const search = ref('')
const filter = ref<'all' | 'available' | 'inway' | 'mine' | 'delivered'>('all')
const driverFilter = ref<number | null>(null)
const vehicleFilter = ref<number | null>(null)
const reactionFilter = ref<'all' | 'positive' | 'negative' | 'none'>('all')
const dateFrom = ref('')
const dateTo = ref('')

const manualOpen = ref(false)
const claiming = ref<string | null>(null)
const expanded = ref<string | null>(null)
const reactingDoc = ref<string | null>(null)
const copyingDoc = ref<string | null>(null)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | null = null

const assignDialog = reactive<{
  open: boolean
  saving: boolean
  order: Order | null
  driverId: number | null
  vehicleId: number | null
}>({
  open: false,
  saving: false,
  order: null,
  driverId: null,
  vehicleId: null,
})

const noteDialog = reactive<{
  open: boolean
  saving: boolean
  order: Order | null
  body: string
}>({
  open: false,
  saving: false,
  order: null,
  body: '',
})

const filterOptions = [
  { label: 'Todos', value: 'all' },
  { label: 'Disponibles', value: 'available' },
  { label: 'En camino', value: 'inway' },
  { label: 'Míos', value: 'mine' },
  { label: 'Entregados', value: 'delivered' },
]

const adminStatusOptions = [
  { label: 'Todos', value: 'all' },
  { label: 'Pendientes', value: 'available' },
  { label: 'En camino', value: 'inway' },
  { label: 'Entregados', value: 'delivered' },
]

const reactionFilterOptions = [
  { label: 'Todas', value: 'all' },
  { label: 'Positiva 👍', value: 'positive' },
  { label: 'Negativa 👎', value: 'negative' },
  { label: 'Sin evaluar', value: 'none' },
]

const tableColumns: QTableColumn<Order>[] = [
  { name: 'numeroDocumento', label: '# Pedido / Factura', field: 'numeroDocumento', align: 'left', sortable: true },
  { name: 'status', label: 'Estado', field: 'status', align: 'left', sortable: true },
  { name: 'customer', label: 'Cliente', field: (r) => r.customerName ?? '', align: 'left', sortable: true },
  { name: 'montoTotal', label: 'Monto ($)', field: (r) => orderAmount(r), align: 'right', sortable: true },
  { name: 'assignee', label: 'Repartidor / Vehículo', field: (r) => r.claimedBy?.fullName ?? '', align: 'left' },
  { name: 'elapsed', label: 'Tiempo', field: (r) => r.invoicedAt ?? r.createdAt, align: 'left', sortable: true },
  { name: 'evaluation', label: 'Evaluación', field: (r) => r.adminReaction ?? '', align: 'left' },
  { name: 'actions', label: 'Acciones', field: 'id', align: 'right' },
]

const driverFilterOptions = computed(() => {
  const map = new Map<number, string>()
  for (const d of assignOptions.value.drivers) {
    map.set(d.id, d.fullName || d.email)
  }
  for (const o of orders.value) {
    if (o.claimedBy && !map.has(o.claimedBy.id)) {
      map.set(o.claimedBy.id, o.claimedBy.fullName || o.claimedBy.email)
    }
  }
  return Array.from(map.entries()).map(([value, label]) => ({ value, label }))
})

const vehicleFilterOptions = computed(() => {
  const map = new Map<number, string>()
  for (const v of assignOptions.value.vehicles) {
    map.set(v.id, `${v.code} · ${v.name}`)
  }
  for (const o of orders.value) {
    if (o.vehicle && !map.has(o.vehicle.id)) {
      map.set(o.vehicle.id, `${o.vehicle.code} · ${o.vehicle.name}`)
    }
  }
  return Array.from(map.entries()).map(([value, label]) => ({ value, label }))
})

const hasExtraFilters = computed(() =>
  Boolean(
    search.value ||
      filter.value !== 'all' ||
      driverFilter.value != null ||
      vehicleFilter.value != null ||
      reactionFilter.value !== 'all' ||
      dateFrom.value ||
      dateTo.value,
  ),
)

function clearAdminFilters() {
  search.value = ''
  filter.value = 'all'
  driverFilter.value = null
  vehicleFilter.value = null
  reactionFilter.value = 'all'
  dateFrom.value = ''
  dateTo.value = ''
}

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

function isPositive(r: string | null) {
  return Boolean(r && POSITIVE_REACTIONS.includes(r))
}
function isNegative(r: string | null) {
  return Boolean(r && NEGATIVE_REACTIONS.includes(r))
}

function orderAmount(order: Order): number {
  const direct = Number(order.montoTotal ?? 0)
  if (Number.isFinite(direct) && direct > 0) return direct
  if (order.items?.length) {
    return order.items.reduce((sum, it) => sum + Number(it.cantidad ?? 0) * Number(it.precio ?? 0), 0)
  }
  return 0
}

const filtered = computed(() => {
  const q = (search.value || '').trim().toLowerCase()
  const fromTs = dateFrom.value ? new Date(`${dateFrom.value}T00:00:00`).getTime() : null
  const toTs = dateTo.value ? new Date(`${dateTo.value}T23:59:59.999`).getTime() : null

  return orders.value.filter((o) => {
    if (filter.value === 'available' && o.status !== 0) return false
    if (filter.value === 'inway' && o.status !== 1) return false
    if (filter.value === 'delivered' && o.status !== 2) return false
    if (filter.value === 'mine' && o.claimedByUserId !== auth.user?.id) return false
    if (driverFilter.value != null && Number(o.claimedByUserId) !== driverFilter.value) return false
    if (vehicleFilter.value != null && Number(o.vehicleId) !== vehicleFilter.value) return false
    if (reactionFilter.value === 'positive' && !isPositive(o.adminReaction)) return false
    if (reactionFilter.value === 'negative' && !isNegative(o.adminReaction)) return false
    if (reactionFilter.value === 'none' && o.adminReaction) return false
    if (fromTs != null || toTs != null) {
      const refIso = o.invoicedAt || o.createdAt
      const ts = refIso ? new Date(refIso).getTime() : NaN
      if (Number.isNaN(ts)) return false
      if (fromTs != null && ts < fromTs) return false
      if (toTs != null && ts > toTs) return false
    }
    if (q && !`${o.numeroDocumento} ${o.customerName ?? ''} ${o.destinationAddress ?? ''}`.toLowerCase().includes(q)) {
      return false
    }
    return true
  })
})

function reactionEmoji(r: string) {
  return ({ like: '👍', love: '❤️', care: '🤗', haha: '😂', wow: '😮', sad: '😢', angry: '😠' })[r] ?? ''
}

function initials(order: Order) {
  const name = order.claimedBy?.fullName || order.claimedBy?.email || order.vehicle?.code || '?'
  return name
    .split(/s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

function elapsedMinutes(order: Order) {
  const refIso = order.invoicedAt || order.createdAt
  if (!refIso) return null
  const start = new Date(refIso).getTime()
  if (Number.isNaN(start)) return null
  const end = order.status === 2 && order.updatedAt ? new Date(order.updatedAt).getTime() : now.value
  return Math.max(0, Math.floor((end - start) / 60000))
}

function fmtMins(mins: number | null) {
  if (mins == null) return '—'
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  return `${h}h ${String(mins % 60).padStart(2, '0')}m`
}

function elapsed(order: Order) {
  return fmtMins(elapsedMinutes(order))
}

function orderDurationText(order: Order) {
  return fmtMins(elapsedMinutes(order))
}

function timePillClass(order: Order) {
  const m = elapsedMinutes(order)
  if (order.status === 2) return 'is-done'
  if (m != null && m >= 60) return 'is-danger'
  if (m != null && m >= 30) return 'is-warn'
  return 'is-ok'
}

function timerTone(order: Order) {
  const m = elapsedMinutes(order)
  if (order.status === 2) return 'owc__timer--ok'
  if (m != null && m >= 60) return 'owc__timer--danger'
  if (m != null && m >= 30) return 'owc__timer--warn'
  return 'owc__timer--ok'
}

function timerDigitTone(order: Order) {
  const m = elapsedMinutes(order)
  if (order.status === 2) return 'owc__timer-digits--ok'
  if (m != null && m >= 60) return 'owc__timer-digits--danger'
  if (m != null && m >= 30) return 'owc__timer-digits--warn'
  return 'owc__timer-digits--ok'
}

async function toggleReaction(order: Order, reaction: 'like' | 'angry') {
  reactingDoc.value = order.numeroDocumento
  const next = order.adminReaction === reaction ? null : reaction
  try {
    await api.patch('/tracking/pedidos/transport-reaction', {
      numeroDocumento: order.numeroDocumento,
      reaction: next,
    })
    order.adminReaction = next
    $q.notify({
      type: 'positive',
      message: next ? `Evaluación ${reactionEmoji(next)} guardada` : 'Evaluación removida',
      timeout: 1800,
    })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    reactingDoc.value = null
  }
}

function openNoteDialog(order: Order) {
  noteDialog.order = order
  noteDialog.body = ''
  noteDialog.open = true
}

async function saveNote() {
  if (!noteDialog.order || !noteDialog.body.trim()) return
  noteDialog.saving = true
  try {
    await api.post(
      `/tracking/pedidos/${encodeURIComponent(noteDialog.order.numeroDocumento)}/transport-observations`,
      { body: noteDialog.body.trim() },
    )
    noteDialog.order.transportObservationsCount = (noteDialog.order.transportObservationsCount ?? 0) + 1
    noteDialog.open = false
    $q.notify({ type: 'positive', message: 'Observación agregada al pedido' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    noteDialog.saving = false
  }
}

function openAssignDialog(order: Order) {
  assignDialog.order = order
  assignDialog.driverId = order.claimedByUserId ?? null
  assignDialog.vehicleId = order.vehicleId ?? null
  assignDialog.open = true
}

async function saveAssignment() {
  if (!assignDialog.order) return
  assignDialog.saving = true
  try {
    await api.patch(`/admin/orders/${assignDialog.order.id}/assign`, {
      driverId: assignDialog.driverId,
      vehicleId: assignDialog.vehicleId,
    })
    assignDialog.open = false
    $q.notify({ type: 'positive', message: 'Asignación actualizada' })
    await load()
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    assignDialog.saving = false
  }
}

async function copyPublicLink(order: Order) {
  copyingDoc.value = order.numeroDocumento
  try {
    const res = await api.post(
      `/tracking/pedidos/${encodeURIComponent(order.numeroDocumento)}/public-token`,
    )
    const token = res.data?.token
    if (!token) throw new Error('No se recibió token público')
    const url = `${window.location.origin}/track/${token}`
    const ok = await copyText(url)
    $q.notify({
      type: ok ? 'positive' : 'info',
      message: ok ? `Enlace copiado: ${url}` : url,
    })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    copyingDoc.value = null
  }
}

function exportCsv() {
  const esc = (v: unknown) => {
    const s = String(v ?? '').replace(/"/g, '""')
    return /[",\n\r]/.test(s) ? `"${s}"` : s
  }
  const statusText = (s: number) =>
    s === 0 ? 'Pendiente' : s === 1 ? 'En camino' : s === 2 ? 'Entregado' : `Estado ${s}`

  const headers = [
    'Factura',
    'Origen',
    'Estado',
    'Cliente',
    'Dirección',
    'Monto ($)',
    'Repartidor',
    'Vehículo',
    'Tiempo',
    'Reacción',
    'Observaciones',
    'Facturado',
  ]
  const rows = filtered.value.map((o) => [
    o.numeroDocumento,
    o.source === 'manual' ? 'Manual' : 'ERP',
    statusText(o.status),
    o.customerName ?? '',
    o.destinationAddress ?? '',
    orderAmount(o).toFixed(2),
    o.claimedBy?.fullName || o.claimedBy?.email || '',
    o.vehicle ? `${o.vehicle.code} - ${o.vehicle.name}` : '',
    orderDurationText(o),
    o.adminReaction ?? '',
    o.transportObservationsCount ?? 0,
    o.invoicedAt || o.createdAt || '',
  ])
  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `lobogo-pedidos-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

async function claim(order: Order) {
  claiming.value = order.numeroDocumento
  try {
    await api.post('/tracking/pedidos/claim', { numeroDocumento: order.numeroDocumento })
    $q.notify({ type: 'positive', message: `Pedido ${order.numeroDocumento} reclamado` })
    await load()
  } catch (e) {
    if (apiStatus(e) === 409) {
      $q.notify({ type: 'warning', message: 'Debes iniciar un turno antes de tomar un pedido.' })
    } else {
      $q.notify({ type: 'negative', message: apiErrorMessage(e) })
    }
  } finally {
    claiming.value = null
  }
}

async function loadAssignOptions() {
  if (!auth.isManager) return
  try {
    const res = await api.get('/admin/orders/assign-options')
    assignOptions.value = (res.data?.data ?? { drivers: [], vehicles: [] }) as AssignOptions
  } catch {
    // Fallback to options inferred from orders list
  }
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const res = await api.get('/tracking/pedidos/stored', { params: { perPage: 200 } })
    orders.value = (res.data?.data ?? []) as Order[]
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
  void loadAssignOptions()
  timer = setInterval(() => {
    now.value = Date.now()
  }, 30000)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.orders-view-toggle {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(148, 163, 184, 0.2);
}
.orders-view-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 0;
  background: transparent;
  color: #94a3b8;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 6px 10px;
  border-radius: 7px;
  cursor: pointer;
}
.orders-view-btn.is-active {
  background: #2196f3;
  color: #fff;
}

/* Compact single-row Admin Filter Bar */
.orders-admin-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 14px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(148, 163, 184, 0.16);
  backdrop-filter: blur(12px);
}
.orders-flt--search {
  flex: 1 1 180px;
  min-width: 160px;
}
.orders-flt--sm {
  flex: 0 1 130px;
  min-width: 120px;
}
.orders-flt--md {
  flex: 0 1 155px;
  min-width: 135px;
}
.orders-flt--date {
  flex: 0 1 138px;
  min-width: 128px;
}
.orders-flt-clear {
  height: 40px;
  width: 40px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(255, 255, 255, 0.04);
  color: #94a3b8;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.orders-flt-clear:hover {
  color: #f8fafc;
  background: rgba(255, 255, 255, 0.09);
}
.orders-csv-btn {
  height: 40px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid rgba(33, 150, 243, 0.45);
  background: rgba(33, 150, 243, 0.15);
  color: #93c5fd;
  font-size: 0.8rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  cursor: pointer;
}
.orders-csv-btn:hover:not(:disabled) {
  background: rgba(33, 150, 243, 0.26);
  color: #fff;
}
.orders-csv-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Admin Monitor Table */
.orders-table-panel {
  border-radius: 16px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(148, 163, 184, 0.16);
  backdrop-filter: blur(12px);
}
.orders-monitor-table {
  background: transparent;
}
:deep(.orders-monitor-table thead th) {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #94a3b8;
  background: rgba(15, 23, 42, 0.45);
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
}
:deep(.orders-monitor-table tbody td) {
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
  padding-top: 10px;
  padding-bottom: 10px;
}
.orders-doc-link {
  font-weight: 700;
  color: #60a5fa;
  text-decoration: none;
  font-size: 0.88rem;
}
.orders-doc-link:hover {
  text-decoration: underline;
}
.orders-doc-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
}
.orders-src-tag {
  font-size: 0.66rem;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
  color: #cbd5e1;
}
.orders-src-tag.is-manual {
  background: rgba(33, 150, 243, 0.18);
  color: #93c5fd;
}
.orders-muted {
  font-size: 0.72rem;
  color: #94a3b8;
}
.orders-cust-name {
  font-weight: 600;
  color: #f1f5f9;
  font-size: 0.85rem;
}
.orders-cust-addr {
  max-width: 220px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.74rem;
  color: #94a3b8;
}
.orders-amount {
  font-weight: 700;
  color: #f8fafc;
}
.orders-driver-name {
  font-size: 0.82rem;
  font-weight: 600;
  color: #e2e8f0;
}
.orders-veh-sub {
  font-size: 0.72rem;
  color: #94a3b8;
}
.orders-unassigned {
  font-size: 0.76rem;
  color: #fbbf24;
  font-style: italic;
}
.orders-time-pill {
  display: inline-block;
  font-size: 0.74rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
}
.orders-time-pill.is-done { background: rgba(148, 163, 184, 0.16); color: #cbd5e1; }
.orders-time-pill.is-ok { background: rgba(34, 197, 94, 0.16); color: #4ade80; }
.orders-time-pill.is-warn { background: rgba(251, 191, 36, 0.18); color: #fbbf24; }
.orders-time-pill.is-danger { background: rgba(248, 113, 113, 0.2); color: #f87171; }
.orders-time-date {
  font-size: 0.69rem;
  color: #94a3b8;
  margin-top: 2px;
}

.orders-eval-cell {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.orders-react-btn {
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(255, 255, 255, 0.04);
  border-radius: 8px;
  padding: 3px 7px;
  font-size: 0.82rem;
  cursor: pointer;
  opacity: 0.65;
  transition: opacity 0.15s, border-color 0.15s, background 0.15s;
}
.orders-react-btn:hover {
  opacity: 1;
}
.orders-react-btn.is-pos {
  opacity: 1;
  border-color: rgba(74, 222, 128, 0.6);
  background: rgba(34, 197, 94, 0.18);
}
.orders-react-btn.is-neg {
  opacity: 1;
  border-color: rgba(248, 113, 113, 0.6);
  background: rgba(248, 113, 113, 0.18);
}
.orders-react-readonly {
  font-size: 0.9rem;
}
.orders-note-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border: 1px solid rgba(148, 163, 184, 0.2);
  background: rgba(255, 255, 255, 0.04);
  color: #cbd5e1;
  border-radius: 8px;
  padding: 4px 7px;
  font-size: 0.74rem;
  cursor: pointer;
}
.orders-note-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}

.orders-act-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.orders-icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(255, 255, 255, 0.05);
  color: #cbd5e1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  cursor: pointer;
}
.orders-icon-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
}
.orders-icon-btn--blue {
  border-color: rgba(33, 150, 243, 0.4);
  background: rgba(33, 150, 243, 0.16);
  color: #93c5fd;
}

.orders-modal-card {
  width: 100%;
  max-width: 440px;
  background: #1b1f2a;
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 16px;
}
</style>
