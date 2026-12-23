<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
      <!-- Header + Period selector + Live auto-refresh -->
      <div class="dash-head">
        <div>
          <h1 class="dash-title">Centro de control<span class="fleet-page-title-dot">.</span></h1>
          <p class="dash-sub">
            Monitoreo en vivo de pedidos, flota activa y evaluación operativa
            <span v-if="lastUpdated" class="dash-updated">· Actualizado {{ lastUpdated }}</span>
          </p>
        </div>
        <div class="dash-controls">
          <div class="dash-period-group" role="group" aria-label="Período de análisis">
            <button
              v-for="opt in periodOptions"
              :key="opt.value"
              type="button"
              class="dash-period-btn"
              :class="{ 'is-active': period === opt.value }"
              @click="setPeriod(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
          <button
            type="button"
            class="dash-auto-btn"
            :class="{ 'is-on': autoRefresh }"
            @click="autoRefresh = !autoRefresh"
          >
            <span class="dash-live-dot" :class="{ 'is-on': autoRefresh }" />
            Auto 30s
          </button>
          <button type="button" class="fleet-btn-refresh" :disabled="loading" @click="load(false)">
            <q-icon name="refresh" :class="{ 'animate-spin': loading }" /> Actualizar
          </button>
        </div>
      </div>

      <StateView :loading="loading && !data" :error="error" :empty="false" @retry="load(false)">
        <template v-if="data">
          <!-- Executive KPI Strip (6 cards) -->
          <section class="dash-kpi-grid" aria-label="Indicadores clave">
            <article class="dash-kpi-card dash-kpi-card--blue">
              <div class="dash-kpi-top">
                <span class="dash-kpi-label">Pedidos activos</span>
                <span class="dash-kpi-pill dash-kpi-pill--blue">
                  {{ data.kpis.inProgressOrders }} en ruta
                </span>
              </div>
              <div class="dash-kpi-val">
                {{ data.kpis.pendingOrders + data.kpis.inProgressOrders }}
              </div>
              <div class="dash-kpi-meta">
                {{ data.kpis.pendingOrders }} pendientes · {{ data.kpis.activeDriversCount }} choferes en turno
              </div>
            </article>

            <article class="dash-kpi-card dash-kpi-card--green">
              <div class="dash-kpi-top">
                <span class="dash-kpi-label">Completados</span>
                <span class="dash-kpi-pill dash-kpi-pill--green">
                  {{ fmtPct(data.kpis.completionRatePct) }}
                </span>
              </div>
              <div class="dash-kpi-val">{{ data.kpis.deliveredOrders }}</div>
              <div class="dash-kpi-meta">de {{ data.kpis.totalOrders }} pedidos en el período</div>
            </article>

            <article class="dash-kpi-card dash-kpi-card--teal">
              <div class="dash-kpi-top">
                <span class="dash-kpi-label">Evaluación facturada</span>
                <q-icon name="payments" size="18px" style="color: #2dd4bf" />
              </div>
              <div class="dash-kpi-val">{{ fmtCurrency(data.kpis.totalOrderValue) }}</div>
              <div class="dash-kpi-meta">Valor total de pedidos del período</div>
            </article>

            <article class="dash-kpi-card dash-kpi-card--amber">
              <div class="dash-kpi-top">
                <span class="dash-kpi-label">Gastos vehículos</span>
                <span class="dash-kpi-pill dash-kpi-pill--amber">
                  {{ fmtPct(data.kpis.expenseRatioPct) }}
                </span>
              </div>
              <div class="dash-kpi-val">{{ fmtCurrency(data.kpis.totalExpenses) }}</div>
              <div class="dash-kpi-meta">Relación gasto / facturación</div>
            </article>

            <article
              class="dash-kpi-card"
              :class="data.kpis.netEvaluation >= 0 ? 'dash-kpi-card--green' : 'dash-kpi-card--red'"
            >
              <div class="dash-kpi-top">
                <span class="dash-kpi-label">Margen neto</span>
                <q-icon
                  :name="data.kpis.netEvaluation >= 0 ? 'trending_up' : 'trending_down'"
                  size="18px"
                  :style="{ color: data.kpis.netEvaluation >= 0 ? '#4ade80' : '#f87171' }"
                />
              </div>
              <div
                class="dash-kpi-val"
                :style="{ color: data.kpis.netEvaluation >= 0 ? '#4ade80' : '#f87171' }"
              >
                {{ fmtCurrency(data.kpis.netEvaluation) }}
              </div>
              <div class="dash-kpi-meta">Facturado menos gastos operativos</div>
            </article>

            <article class="dash-kpi-card dash-kpi-card--slate">
              <div class="dash-kpi-top">
                <span class="dash-kpi-label">Tiempo promedio</span>
                <q-icon name="schedule" size="18px" style="color: #94a3b8" />
              </div>
              <div class="dash-kpi-val">
                {{ data.kpis.avgDeliveryMinutes != null ? `${fmtNum(data.kpis.avgDeliveryMinutes)} min` : '—' }}
              </div>
              <div class="dash-kpi-meta">
                {{ data.kpis.activeVehiclesCount }} vehículos operativos
              </div>
            </article>
          </section>

          <!-- 2-Column Operations Split: Live Multi-Fleet Map (~60%) + Shifts & Alerts (~40%) -->
          <section class="dash-ops-grid">
            <!-- Left: Multi-Fleet Map -->
            <div class="dash-panel dash-map-panel">
              <div class="dash-panel-head">
                <div>
                  <h2 class="dash-panel-title">Mapa en vivo multi-flota</h2>
                  <p class="dash-panel-sub">
                    {{ mappedItemsCount }} ubicación(es) activa(s) de {{ data.liveMapItems.length }} pedido(s) abierto(s)
                  </p>
                </div>
                <div class="dash-map-actions">
                  <span class="dash-legend-dot"><i style="background:#2196f3" />GPS chofer</span>
                  <span class="dash-legend-dot"><i style="background:#2dd4bf" />Destino en ruta</span>
                  <span class="dash-legend-dot"><i style="background:#fb923c" />Pendiente</span>
                  <button
                    type="button"
                    class="dash-mini-btn"
                    :disabled="!mappedItemsCount"
                    @click="recenterAll"
                  >
                    <q-icon name="my_location" size="15px" /> Re-centrar todos
                  </button>
                </div>
              </div>

              <div class="dash-map-wrap">
                <div ref="mapEl" class="dash-map-canvas" />
                <div v-if="!mappedItemsCount" class="dash-map-empty">
                  <q-icon name="explore_off" size="36px" style="color: #64748b" />
                  <div class="dash-map-empty-title">Sin ubicaciones GPS activas en este momento</div>
                  <div class="dash-map-empty-sub">
                    Cuando un repartidor inicie traslado o un pedido activo tenga coordenadas, aparecerá aquí en tiempo real.
                  </div>
                  <router-link to="/pedidos" class="dash-mini-link">Ir a Pedidos →</router-link>
                </div>
              </div>
            </div>

            <!-- Right: Active Shifts + Operational Alerts -->
            <div class="dash-side-stack">
              <div class="dash-panel">
                <div class="dash-panel-head">
                  <div>
                    <h2 class="dash-panel-title">Turnos activos ahora</h2>
                    <p class="dash-panel-sub">{{ data.activeShifts.length }} turno(s) en curso</p>
                  </div>
                  <router-link to="/vehiculos" class="dash-mini-link">Vehículos →</router-link>
                </div>

                <div v-if="!data.activeShifts.length" class="dash-empty-box">
                  <q-icon name="nights_stay" size="22px" style="color: #64748b" />
                  <span>No hay turnos abiertos en este momento.</span>
                </div>
                <div v-else class="dash-shift-list">
                  <div v-for="sh in data.activeShifts" :key="sh.id" class="dash-shift-item">
                    <div class="dash-shift-top">
                      <div>
                        <div class="dash-shift-driver">{{ sh.driverName }}</div>
                        <div class="dash-shift-veh">
                          {{ sh.vehicleCode }} · {{ sh.vehicleName }}
                        </div>
                      </div>
                      <div class="dash-shift-badges">
                        <span class="dash-chip dash-chip--blue">{{ fmtDuration(sh.durationMinutes) }}</span>
                        <span class="dash-chip dash-chip--green">{{ sh.deliveredCount }} ent.</span>
                      </div>
                    </div>
                    <FuelBar
                      class="q-mt-xs"
                      :percent="sh.fuelPercent"
                      :current="sh.currentFuelLiters"
                      :capacity="sh.tankCapacityLiters"
                      :low="sh.lowFuel"
                    />
                  </div>
                </div>
              </div>

              <div class="dash-panel">
                <div class="dash-panel-head">
                  <div>
                    <h2 class="dash-panel-title">Alertas operativas</h2>
                    <p class="dash-panel-sub">Acciones que requieren atención</p>
                  </div>
                  <span v-if="data.alerts.length" class="dash-alert-count">{{ data.alerts.length }}</span>
                </div>

                <div v-if="!data.alerts.length" class="dash-empty-box dash-empty-box--ok">
                  <q-icon name="check_circle" size="20px" style="color: #4ade80" />
                  <span>Operación al día · sin alertas críticas pendientes.</span>
                </div>
                <div v-else class="dash-alert-list">
                  <button
                    v-for="al in data.alerts"
                    :key="al.id"
                    type="button"
                    class="dash-alert-item"
                    :class="`dash-alert-item--${al.severity}`"
                    @click="router.push(al.route)"
                  >
                    <q-icon
                      :name="al.severity === 'critical' ? 'error' : al.severity === 'warning' ? 'warning' : 'info'"
                      size="20px"
                      class="dash-alert-icon"
                    />
                    <div class="dash-alert-copy">
                      <div class="dash-alert-title">{{ al.title }}</div>
                      <div class="dash-alert-desc">{{ al.description }}</div>
                    </div>
                    <q-icon name="chevron_right" size="18px" style="color: #94a3b8" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          <!-- Bottom Analytics Split: SVG Chart + Driver Leaderboard -->
          <section class="dash-analytics-grid">
            <!-- Left: Entregas vs Gastos ($) SVG Chart -->
            <div class="dash-panel">
              <div class="dash-panel-head">
                <div>
                  <h2 class="dash-panel-title">Entregas vs. Gastos ($)</h2>
                  <p class="dash-panel-sub">
                    Últimos {{ data.dailySeries.length }} días · facturación diaria frente a gastos de vehículos
                  </p>
                </div>
                <div class="dash-chart-legend">
                  <span class="dash-legend-dot"><i style="background:#2196f3" />Facturado ($)</span>
                  <span class="dash-legend-dot"><i style="background:#fb923c" />Gastos ($)</span>
                </div>
              </div>

              <div v-if="hoveredDay" class="dash-chart-tooltip">
                <strong>{{ hoveredDay.label }}</strong>
                <span>Facturado: {{ fmtCurrency(hoveredDay.orderValue) }}</span>
                <span>Gastos: {{ fmtCurrency(hoveredDay.expenses) }}</span>
                <span>Entregas: {{ hoveredDay.deliveredCount }} / {{ hoveredDay.ordersCount }}</span>
              </div>
              <div v-else class="dash-chart-tooltip dash-chart-tooltip--hint">
                Pasa el cursor sobre una barra para ver el detalle diario
              </div>

              <div class="dash-svg-wrap">
                <svg
                  :viewBox="`0 0 ${chartW} ${chartH}`"
                  class="dash-svg"
                  role="img"
                  aria-label="Gráfica diaria de entregas facturadas versus gastos"
                >
                  <!-- Horizontal grid lines -->
                  <g v-for="tick in yTicks" :key="tick.y">
                    <line
                      :x1="padL"
                      :x2="chartW - padR"
                      :y1="tick.y"
                      :y2="tick.y"
                      stroke="rgba(148, 163, 184, 0.14)"
                      stroke-dasharray="3 3"
                    />
                    <text
                      :x="padL - 8"
                      :y="tick.y + 4"
                      text-anchor="end"
                      fill="#94a3b8"
                      font-size="10"
                    >
                      {{ tick.label }}
                    </text>
                  </g>

                  <!-- Grouped bars -->
                  <g
                    v-for="(bar, idx) in chartBars"
                    :key="bar.point.date"
                    class="dash-bar-group"
                    @mouseenter="hoveredIdx = idx"
                    @mouseleave="hoveredIdx = null"
                  >
                    <rect
                      :x="bar.groupX"
                      :y="padT"
                      :width="bar.groupW"
                      :height="plotH"
                      :fill="hoveredIdx === idx ? 'rgba(33,150,243,0.08)' : 'transparent'"
                      rx="4"
                    />
                    <!-- Order Value bar -->
                    <rect
                      :x="bar.valX"
                      :y="bar.valY"
                      :width="bar.barW"
                      :height="bar.valH"
                      fill="#2196f3"
                      rx="3"
                    />
                    <!-- Expense bar -->
                    <rect
                      :x="bar.expX"
                      :y="bar.expY"
                      :width="bar.barW"
                      :height="bar.expH"
                      fill="#fb923c"
                      rx="3"
                    />
                    <!-- X label -->
                    <text
                      v-if="bar.showLabel"
                      :x="bar.centerX"
                      :y="chartH - 8"
                      text-anchor="middle"
                      fill="#94a3b8"
                      font-size="10"
                    >
                      {{ bar.point.label }}
                    </text>
                  </g>
                </svg>
              </div>
            </div>

            <!-- Right: Driver Leaderboard -->
            <div class="dash-panel">
              <div class="dash-panel-head">
                <div>
                  <h2 class="dash-panel-title">Desempeño por empleado</h2>
                  <p class="dash-panel-sub">Top entregas y evaluaciones del período</p>
                </div>
                <router-link to="/reportes" class="dash-mini-link">Ver reportes →</router-link>
              </div>

              <div v-if="!data.driverLeaderboard.length" class="dash-empty-box">
                <q-icon name="leaderboard" size="22px" style="color: #64748b" />
                <span>Aún no hay entregas asignadas en este período.</span>
              </div>
              <div v-else class="dash-leader-table-wrap">
                <table class="dash-leader-table">
                  <thead>
                    <tr>
                      <th>Empleado</th>
                      <th class="text-right">Entregas</th>
                      <th class="text-right">Prom.</th>
                      <th class="text-right">Eval.</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="d in data.driverLeaderboard" :key="d.userId">
                      <td>
                        <div class="dash-leader-name">{{ d.fullName }}</div>
                        <div class="dash-leader-sub">{{ fmtCurrency(d.totalOrderValue) }}</div>
                      </td>
                      <td class="text-right">
                        <span class="dash-chip dash-chip--green">{{ d.deliveriesCount }}</span>
                      </td>
                      <td class="text-right dash-muted">
                        {{ d.avgDeliveryMinutes != null ? `${fmtNum(d.avgDeliveryMinutes)}m` : '—' }}
                      </td>
                      <td class="text-right">
                        <span v-if="d.positiveReactions" class="dash-react dash-react--pos">
                          👍 {{ d.positiveReactions }}
                        </span>
                        <span v-if="d.negativeReactions" class="dash-react dash-react--neg">
                          👎 {{ d.negativeReactions }}
                        </span>
                        <span v-if="!d.positiveReactions && !d.negativeReactions" class="dash-muted">—</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </template>
      </StateView>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { api, apiErrorMessage, fmtCurrency, fmtNum, fmtPct } from 'src/services/api'
import type { AdminDashboardData, DashboardLiveMapItem, DashboardPeriod } from 'src/types/api'
import StateView from 'components/StateView.vue'
import FuelBar from 'components/FuelBar.vue'

const router = useRouter()
const period = ref<DashboardPeriod>('30d')
const autoRefresh = ref(true)
const loading = ref(false)
const error = ref<string | null>(null)
const data = ref<AdminDashboardData | null>(null)
const lastUpdated = ref<string | null>(null)
const hoveredIdx = ref<number | null>(null)

const mapEl = ref<HTMLElement | null>(null)
let map: maplibregl.Map | null = null
let markers: maplibregl.Marker[] = []
let pollTimer: ReturnType<typeof setInterval> | null = null

const periodOptions: { label: string; value: DashboardPeriod }[] = [
  { label: 'Hoy', value: 'today' },
  { label: '7 días', value: '7d' },
  { label: '30 días', value: '30d' },
]

const CARTO_DARK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    'carto-dark': {
      type: 'raster',
      tiles: ['a', 'b', 'c', 'd'].map((s) => `https://${s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png`),
      tileSize: 256,
      maxzoom: 20,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#14161d' } },
    { id: 'carto-dark', type: 'raster', source: 'carto-dark' },
  ],
}

function getMarkerCoords(item: DashboardLiveMapItem): { lng: number; lat: number; kind: 'driver' | 'dest-active' | 'dest-pending' } | null {
  if (item.driverLat != null && item.driverLng != null) {
    return { lat: item.driverLat, lng: item.driverLng, kind: 'driver' }
  }
  if (item.destinationLat != null && item.destinationLng != null) {
    return {
      lat: item.destinationLat,
      lng: item.destinationLng,
      kind: item.status === 1 ? 'dest-active' : 'dest-pending',
    }
  }
  return null
}

const mappedItems = computed(() => {
  if (!data.value) return []
  return data.value.liveMapItems
    .map((item) => ({ item, pos: getMarkerCoords(item) }))
    .filter((x): x is { item: DashboardLiveMapItem; pos: NonNullable<ReturnType<typeof getMarkerCoords>> } => x.pos !== null)
})

const mappedItemsCount = computed(() => mappedItems.value.length)

function fmtDuration(mins: number) {
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  return `${h}h ${String(mins % 60).padStart(2, '0')}m`
}

function statusLabel(status: number) {
  if (status === 0) return 'Pendiente'
  if (status === 1) return 'En camino'
  if (status === 2) return 'Entregado'
  return `Estado ${status}`
}

function ensureMap() {
  if (map || !mapEl.value) return
  map = new maplibregl.Map({
    container: mapEl.value,
    style: CARTO_DARK_STYLE,
    center: [-66.9036, 10.4806],
    zoom: 11,
    attributionControl: false,
  })
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
}

function clearMarkers() {
  for (const m of markers) m.remove()
  markers = []
}

function renderMarkers(fit = true) {
  if (!map) return
  clearMarkers()
  const bounds = new maplibregl.LngLatBounds()
  let hasBounds = false

  for (const { item, pos } of mappedItems.value) {
    const color =
      pos.kind === 'driver' ? '#2196f3' : pos.kind === 'dest-active' ? '#2dd4bf' : '#fb923c'

    const el = document.createElement('div')
    el.className = 'dash-map-pin'
    el.style.background = color
    el.title = `#${item.numeroDocumento} · ${item.customerName ?? 'Sin cliente'}`

    const popupNode = document.createElement('div')
    popupNode.className = 'dash-popup'
    popupNode.innerHTML = `
      <div class="dash-popup-head">
        <strong>#${escapeHtml(item.numeroDocumento)}</strong>
        <span>${escapeHtml(statusLabel(item.status))}</span>
      </div>
      <div class="dash-popup-row">${escapeHtml(item.customerName || 'Sin cliente')}</div>
      <div class="dash-popup-meta">
        ${item.driverName ? `Chofer: ${escapeHtml(item.driverName)}` : 'Sin repartidor'}
        ${item.vehicleCode ? ` · ${escapeHtml(item.vehicleCode)}` : ''}
      </div>
      <div class="dash-popup-meta">
        ${item.elapsedMinutes != null ? `Tiempo: ${escapeHtml(fmtDuration(item.elapsedMinutes))}` : ''}
        ${item.montoTotal ? ` · ${escapeHtml(fmtCurrency(item.montoTotal))}` : ''}
      </div>
    `
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'dash-popup-btn'
    btn.textContent = 'Ver pedido →'
    btn.addEventListener('click', () => {
      void router.push({ name: 'order-detail', params: { numeroDocumento: item.numeroDocumento } })
    })
    popupNode.appendChild(btn)

    const popup = new maplibregl.Popup({ offset: 14, closeButton: true }).setDOMContent(popupNode)
    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([pos.lng, pos.lat])
      .setPopup(popup)
      .addTo(map)
    markers.push(marker)
    bounds.extend([pos.lng, pos.lat])
    hasBounds = true
  }

  if (fit && hasBounds) {
    if (mappedItems.value.length === 1) {
      const only = mappedItems.value[0]!
      map.flyTo({ center: [only.pos.lng, only.pos.lat], zoom: 14, duration: 500 })
    } else {
      map.fitBounds(bounds, { padding: 54, maxZoom: 15, duration: 500 })
    }
  }
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function recenterAll() {
  renderMarkers(true)
}

// SVG Chart computations
const chartW = 560
const chartH = 220
const padL = 52
const padR = 14
const padT = 14
const padB = 28
const plotW = chartW - padL - padR
const plotH = chartH - padT - padB

const maxChartVal = computed(() => {
  const pts = data.value?.dailySeries ?? []
  const m = Math.max(10, ...pts.map((p) => Math.max(p.orderValue, p.expenses)))
  return Math.ceil(m / 10) * 10
})

const yTicks = computed(() => {
  const steps = 4
  return Array.from({ length: steps + 1 }, (_, i) => {
    const ratio = i / steps
    const val = maxChartVal.value * (1 - ratio)
    const y = padT + ratio * plotH
    const label = val >= 1000 ? `$${(val / 1000).toFixed(1)}k` : `$${Math.round(val)}`
    return { y, label }
  })
})

const chartBars = computed(() => {
  const pts = data.value?.dailySeries ?? []
  if (!pts.length) return []
  const groupW = plotW / pts.length
  const barW = Math.max(5, Math.min(16, groupW * 0.34))
  const gap = 3
  return pts.map((point, i) => {
    const groupX = padL + i * groupW
    const centerX = groupX + groupW / 2
    const valH = Math.max(point.orderValue > 0 ? 3 : 0, (point.orderValue / maxChartVal.value) * plotH)
    const expH = Math.max(point.expenses > 0 ? 3 : 0, (point.expenses / maxChartVal.value) * plotH)
    const valY = padT + plotH - valH
    const expY = padT + plotH - expH
    const valX = centerX - barW - gap / 2
    const expX = centerX + gap / 2
    const showLabel = pts.length <= 7 || i % 2 === 0 || i === pts.length - 1
    return { point, groupX, groupW, centerX, barW, valX, valY, valH, expX, expY, expH, showLabel }
  })
})

const hoveredDay = computed(() => {
  if (hoveredIdx.value == null || !data.value) return null
  return data.value.dailySeries[hoveredIdx.value] ?? null
})

async function setPeriod(p: DashboardPeriod) {
  if (period.value === p) return
  period.value = p
  await load(false)
}

async function load(silent = false) {
  if (!silent) loading.value = true
  error.value = null
  try {
    const res = await api.get('/admin/dashboard', { params: { period: period.value } })
    data.value = (res.data?.data ?? res.data) as AdminDashboardData
    lastUpdated.value = new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    await nextTick()
    ensureMap()
    renderMarkers(!silent)
  } catch (e) {
    if (!silent) error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

watch(autoRefresh, (on) => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  if (on) {
    pollTimer = setInterval(() => void load(true), 30000)
  }
})

onMounted(() => {
  void load(false)
  if (autoRefresh.value) {
    pollTimer = setInterval(() => void load(true), 30000)
  }
})

onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer)
  clearMarkers()
  map?.remove()
  map = null
})
</script>

<style scoped>
.dash-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}
.dash-title {
  margin: 0;
  font-size: 1.65rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #f8fafc;
  line-height: 1.15;
}
.dash-sub {
  margin: 3px 0 0;
  font-size: 0.84rem;
  color: #94a3b8;
}
.dash-updated {
  color: #64748b;
}
.dash-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.dash-period-group {
  display: inline-flex;
  padding: 3px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(148, 163, 184, 0.2);
}
.dash-period-btn {
  border: 0;
  background: transparent;
  color: #94a3b8;
  font-size: 0.8rem;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.dash-period-btn.is-active {
  background: #2196f3;
  color: #fff;
}
.dash-auto-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(255, 255, 255, 0.04);
  color: #94a3b8;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}
.dash-auto-btn.is-on {
  border-color: rgba(74, 222, 128, 0.45);
  color: #e2e8f0;
  background: rgba(34, 197, 94, 0.1);
}
.dash-live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #64748b;
}
.dash-live-dot.is-on {
  background: #4ade80;
  box-shadow: 0 0 8px rgba(74, 222, 128, 0.8);
}

/* KPI Strip */
.dash-kpi-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
@media (max-width: 1279px) {
  .dash-kpi-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 639px) {
  .dash-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.dash-kpi-card {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-top: 2px solid #2196f3;
  border-radius: 14px;
  padding: 13px 14px;
  backdrop-filter: blur(12px);
}
.dash-kpi-card--blue { border-top-color: #2196f3; }
.dash-kpi-card--green { border-top-color: #4ade80; }
.dash-kpi-card--teal { border-top-color: #2dd4bf; }
.dash-kpi-card--amber { border-top-color: #fbbf24; }
.dash-kpi-card--red { border-top-color: #f87171; }
.dash-kpi-card--slate { border-top-color: #94a3b8; }

.dash-kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 6px;
}
.dash-kpi-label {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #94a3b8;
}
.dash-kpi-val {
  font-size: 1.38rem;
  font-weight: 800;
  color: #f8fafc;
  line-height: 1.2;
}
.dash-kpi-meta {
  margin-top: 4px;
  font-size: 0.74rem;
  color: #94a3b8;
}
.dash-kpi-pill {
  font-size: 0.7rem;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
}
.dash-kpi-pill--blue { background: rgba(33, 150, 243, 0.18); color: #60a5fa; }
.dash-kpi-pill--green { background: rgba(34, 197, 94, 0.18); color: #4ade80; }
.dash-kpi-pill--amber { background: rgba(251, 191, 36, 0.18); color: #fbbf24; }

/* Operations Split */
.dash-ops-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
  gap: 16px;
  margin-bottom: 16px;
}
@media (max-width: 1023px) {
  .dash-ops-grid {
    grid-template-columns: 1fr;
  }
}
.dash-side-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.dash-panel {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 16px;
  padding: 16px;
  backdrop-filter: blur(12px);
}
.dash-panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.dash-panel-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: #f8fafc;
}
.dash-panel-sub {
  margin: 2px 0 0;
  font-size: 0.78rem;
  color: #94a3b8;
}
.dash-map-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.dash-legend-dot {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.74rem;
  color: #cbd5e1;
}
.dash-legend-dot i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  display: inline-block;
}
.dash-mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(255, 255, 255, 0.06);
  color: #e2e8f0;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}
.dash-mini-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dash-mini-link {
  font-size: 0.78rem;
  font-weight: 600;
  color: #60a5fa;
  text-decoration: none;
}
.dash-mini-link:hover {
  text-decoration: underline;
}

/* Map */
.dash-map-panel {
  display: flex;
  flex-direction: column;
}
.dash-map-wrap {
  position: relative;
  flex: 1;
  min-height: 390px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.15);
  background: #14161d;
}
.dash-map-canvas {
  width: 100%;
  height: 100%;
  min-height: 390px;
}
.dash-map-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 24px;
  gap: 8px;
  background: rgba(20, 22, 29, 0.74);
  backdrop-filter: blur(4px);
}
.dash-map-empty-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: #e2e8f0;
}
.dash-map-empty-sub {
  max-width: 360px;
  font-size: 0.8rem;
  color: #94a3b8;
}

/* Shifts */
.dash-shift-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 230px;
  overflow-y: auto;
}
.dash-shift-item {
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(148, 163, 184, 0.14);
}
.dash-shift-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dash-shift-driver {
  font-size: 0.88rem;
  font-weight: 700;
  color: #f8fafc;
}
.dash-shift-veh {
  font-size: 0.76rem;
  color: #94a3b8;
}
.dash-shift-badges {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}
.dash-chip {
  font-size: 0.72rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
}
.dash-chip--blue { background: rgba(33, 150, 243, 0.18); color: #60a5fa; }
.dash-chip--green { background: rgba(34, 197, 94, 0.18); color: #4ade80; }

/* Alerts */
.dash-alert-count {
  font-size: 0.74rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(248, 113, 113, 0.18);
  color: #f87171;
}
.dash-alert-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dash-alert-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(255, 255, 255, 0.03);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}
.dash-alert-item:hover {
  background: rgba(255, 255, 255, 0.07);
}
.dash-alert-item--critical { border-left: 3px solid #f87171; }
.dash-alert-item--critical .dash-alert-icon { color: #f87171; }
.dash-alert-item--warning { border-left: 3px solid #fbbf24; }
.dash-alert-item--warning .dash-alert-icon { color: #fbbf24; }
.dash-alert-item--info { border-left: 3px solid #60a5fa; }
.dash-alert-item--info .dash-alert-icon { color: #60a5fa; }
.dash-alert-copy {
  flex: 1;
  min-width: 0;
}
.dash-alert-title {
  font-size: 0.84rem;
  font-weight: 700;
  color: #f1f5f9;
}
.dash-alert-desc {
  font-size: 0.75rem;
  color: #94a3b8;
}

.dash-empty-box {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.025);
  border: 1px dashed rgba(148, 163, 184, 0.2);
  font-size: 0.82rem;
  color: #94a3b8;
}
.dash-empty-box--ok {
  border-color: rgba(74, 222, 128, 0.28);
  color: #cbd5e1;
}

/* Bottom Analytics */
.dash-analytics-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 16px;
}
@media (max-width: 1023px) {
  .dash-analytics-grid {
    grid-template-columns: 1fr;
  }
}
.dash-chart-legend {
  display: flex;
  gap: 12px;
}
.dash-chart-tooltip {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 0.78rem;
  color: #e2e8f0;
  padding: 6px 10px;
  margin-bottom: 8px;
  border-radius: 8px;
  background: rgba(33, 150, 243, 0.12);
  border: 1px solid rgba(33, 150, 243, 0.24);
}
.dash-chart-tooltip--hint {
  background: rgba(255, 255, 255, 0.03);
  border-color: rgba(148, 163, 184, 0.12);
  color: #94a3b8;
}
.dash-svg-wrap {
  width: 100%;
  overflow-x: auto;
}
.dash-svg {
  width: 100%;
  height: auto;
  min-width: 340px;
  display: block;
}
.dash-bar-group {
  cursor: pointer;
}

/* Leaderboard */
.dash-leader-table-wrap {
  overflow-x: auto;
}
.dash-leader-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.82rem;
}
.dash-leader-table th {
  text-align: left;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #94a3b8;
  padding: 6px 8px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
}
.dash-leader-table td {
  padding: 9px 8px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
  color: #e2e8f0;
}
.dash-leader-name {
  font-weight: 600;
  color: #f8fafc;
}
.dash-leader-sub {
  font-size: 0.73rem;
  color: #94a3b8;
}
.dash-muted {
  color: #94a3b8;
}
.dash-react {
  display: inline-block;
  font-size: 0.74rem;
  margin-left: 4px;
}
.dash-react--pos { color: #4ade80; }
.dash-react--neg { color: #f87171; }

/* MapLibre marker & popup styling */
:deep(.dash-map-pin) {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2.5px solid #ffffff;
  box-shadow: 0 0 0 3px rgba(20, 22, 29, 0.55), 0 4px 12px rgba(0, 0, 0, 0.5);
  cursor: pointer;
}
:deep(.maplibregl-popup-content) {
  background: #1b1f2a;
  color: #f1f5f9;
  border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: 12px;
  padding: 10px 12px;
  min-width: 210px;
}
:deep(.maplibregl-popup-tip) {
  border-top-color: #1b1f2a;
}
:deep(.dash-popup-head) {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  margin-bottom: 4px;
}
:deep(.dash-popup-head span) {
  font-size: 0.72rem;
  color: #60a5fa;
  font-weight: 600;
}
:deep(.dash-popup-row) {
  font-size: 0.8rem;
  color: #e2e8f0;
  margin-bottom: 4px;
}
:deep(.dash-popup-meta) {
  font-size: 0.73rem;
  color: #94a3b8;
}
:deep(.dash-popup-btn) {
  margin-top: 8px;
  width: 100%;
  padding: 5px 10px;
  border-radius: 8px;
  border: 0;
  background: #2196f3;
  color: #fff;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}
</style>
