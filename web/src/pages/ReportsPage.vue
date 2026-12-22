<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
      <!-- Encabezado compacto -->
      <div class="reports-head">
        <div>
          <h1 class="reports-title">Reportes<span class="fleet-page-title-dot">.</span></h1>
          <p class="reports-sub">KPIs financieros, desempeño por empleado, vehículos y turnos.</p>
        </div>
      </div>

      <!-- Barra de filtros compacta en una sola fila (sin solapamientos) -->
      <section class="reports-filter-bar" aria-label="Filtros de reportes">
        <q-input
          v-model="from"
          label="Desde"
          type="date"
          outlined
          dense
          hide-bottom-space
          class="reports-filter-field reports-filter-field--date"
        />
        <q-input
          v-model="to"
          label="Hasta"
          type="date"
          outlined
          dense
          hide-bottom-space
          class="reports-filter-field reports-filter-field--date"
        />
        <q-select
          v-model="vehicleId"
          label="Vehículo"
          outlined
          dense
          hide-bottom-space
          clearable
          class="reports-filter-field reports-filter-field--select"
          :options="vehicleOptions"
          emit-value
          map-options
        />
        <q-select
          v-model="employeeId"
          label="Empleado"
          outlined
          dense
          hide-bottom-space
          clearable
          class="reports-filter-field reports-filter-field--select"
          :options="employeeOptions"
          emit-value
          map-options
        >
          <q-tooltip>Empleados con entregas en el rango</q-tooltip>
        </q-select>
        <button type="button" class="fleet-btn-new reports-filter-submit" :disabled="loading" @click="load">
          <q-icon name="search" size="18px" />
          <span>{{ loading ? 'Consultando…' : 'Consultar' }}</span>
        </button>
      </section>

      <StateView :loading="loading" :error="error" @retry="load">
        <!-- Strip de KPIs financieros y operativos -->
        <section v-if="summary" class="reports-kpi-grid" aria-label="Indicadores clave">
          <article class="reports-kpi-card reports-kpi-card--blue">
            <div class="reports-kpi-top">
              <span class="reports-kpi-label">Entregas completadas</span>
              <span class="reports-kpi-badge reports-kpi-badge--blue">{{ fmtPct(summary.completionRatePct) }}</span>
            </div>
            <div class="reports-kpi-value">{{ summary.deliveredOrders }}</div>
            <div class="reports-kpi-meta">
              de {{ summary.totalOrders }} pedidos · prom. {{ fmtMinutes(summary.avgDeliveryMinutes) }}
            </div>
          </article>

          <article class="reports-kpi-card reports-kpi-card--green">
            <div class="reports-kpi-top">
              <span class="reports-kpi-label">Evaluación en moneda</span>
              <span class="reports-kpi-badge reports-kpi-badge--green">Ingresos</span>
            </div>
            <div class="reports-kpi-value text-green-4">{{ fmtCurrency(summary.totalOrderValue) }}</div>
            <div class="reports-kpi-meta">
              Ticket prom. {{ fmtCurrency(summary.avgOrderValue) }} / entrega
            </div>
          </article>

          <article class="reports-kpi-card reports-kpi-card--amber">
            <div class="reports-kpi-top">
              <span class="reports-kpi-label">Gastos de vehículos</span>
              <span class="reports-kpi-badge reports-kpi-badge--amber">{{ fmtCurrency(summary.avgCostPerDelivery) }}/ent.</span>
            </div>
            <div class="reports-kpi-value text-amber-4">{{ fmtCurrency(summary.totalExpenses) }}</div>
            <div class="reports-kpi-meta">
              Gasolina {{ fmtCurrency(summary.fuelExpenses) }} · Otros {{ fmtCurrency(summary.maintenanceExpenses) }}
            </div>
          </article>

          <article class="reports-kpi-card" :class="expenseRatioCardClass">
            <div class="reports-kpi-top">
              <span class="reports-kpi-label">Relación de gastos</span>
              <span class="reports-kpi-badge" :class="expenseRatioBadgeClass">Gasto / Valor</span>
            </div>
            <div class="reports-kpi-value" :class="expenseRatioTextClass">{{ fmtPct(summary.expenseRatioPct) }}</div>
            <div class="reports-kpi-meta">
              Porcentaje de gastos sobre valor evaluado
            </div>
          </article>

          <article class="reports-kpi-card reports-kpi-card--teal">
            <div class="reports-kpi-top">
              <span class="reports-kpi-label">Margen neto evaluado</span>
              <span class="reports-kpi-badge reports-kpi-badge--teal">{{ fmtPct(summary.netMarginPct) }}</span>
            </div>
            <div class="reports-kpi-value" :class="summary.netEvaluation >= 0 ? 'text-teal-3' : 'text-red-4'">
              {{ fmtCurrency(summary.netEvaluation) }}
            </div>
            <div class="reports-kpi-meta">
              Evaluación menos gastos de vehículos
            </div>
          </article>

          <article class="reports-kpi-card reports-kpi-card--slate">
            <div class="reports-kpi-top">
              <span class="reports-kpi-label">Recorrido y combustible</span>
              <span class="reports-kpi-badge reports-kpi-badge--slate">{{ fmtNum(summary.totalFuelConsumedLiters) }} L</span>
            </div>
            <div class="reports-kpi-value">{{ fmtNum(summary.totalDistanceKm) }} <span class="reports-kpi-unit">km</span></div>
            <div class="reports-kpi-meta">
              Recarga {{ fmtNum(summary.totalFuelRefilledLiters) }} L · Fact→Ent {{ fmtMinutes(summary.avgInvoiceToDeliveryMinutes) }}
            </div>
          </article>
        </section>

        <!-- Pestañas de datos -->
        <q-tabs v-model="tab" no-caps active-color="primary" align="left" dense class="reports-tabs">
          <q-tab name="vehicles" icon="directions_car" :label="`Vehículos (${vehicles.length})`" />
          <q-tab name="employees" icon="people" :label="`Empleados (${employees.length})`" />
          <q-tab name="shifts" icon="schedule" :label="`Jornada / turnos (${shifts.length})`" />
        </q-tabs>

        <!-- Vehículos -->
        <q-table
          v-if="tab === 'vehicles'"
          flat
          class="fleet-table-wrap"
          :rows="vehicles"
          :columns="vehicleColumns"
          row-key="vehicleId"
          :pagination="{ rowsPerPage: 20 }"
          no-data-label="Sin vehículos registrados"
        >
          <template #body-cell-vehicle="props">
            <q-td :props="props">
              <div class="text-weight-bold text-white">{{ props.row.code }}</div>
              <div class="lobo-muted text-caption">{{ props.row.name }}</div>
            </q-td>
          </template>
          <template #body-cell-orderValueTotal="props">
            <q-td :props="props" class="text-right text-green-4 text-weight-medium">
              {{ fmtCurrency(props.row.orderValueTotal) }}
            </q-td>
          </template>
          <template #body-cell-expensesTotal="props">
            <q-td :props="props" class="text-right text-amber-4 text-weight-medium">
              {{ fmtCurrency(props.row.expensesTotal) }}
            </q-td>
          </template>
          <template #body-cell-expenseRatioPct="props">
            <q-td :props="props" class="text-right">
              <span :class="ratioClass(props.row.expenseRatioPct)">{{ fmtPct(props.row.expenseRatioPct) }}</span>
            </q-td>
          </template>
          <template #body-cell-fuel="props">
            <q-td :props="props" style="min-width: 195px">
              <template v-if="props.row.fuelPercent != null">
                <FuelBar
                  :percent="props.row.fuelPercent"
                  :current="props.row.currentFuelLiters"
                  :capacity="props.row.tankCapacityLiters"
                  :low="props.row.lowFuel"
                />
              </template>
              <button
                v-else
                type="button"
                class="reports-config-fuel-btn"
                @click="goConfigureFuel(props.row.vehicleId)"
              >
                <q-icon name="local_gas_station" size="15px" />
                <span>Configurar combustible</span>
              </button>
            </q-td>
          </template>
          <template v-if="vehicles.length" #bottom-row>
            <q-tr class="reports-totals-row">
              <q-td>TOTALES ({{ vehicles.length }} uds.)</q-td>
              <q-td class="text-right">{{ vehicleTotals.deliveredOrders }}</q-td>
              <q-td class="text-right text-green-4">{{ fmtCurrency(vehicleTotals.orderValueTotal) }}</q-td>
              <q-td class="text-right">{{ fmtNum(vehicleTotals.estimatedDistanceKm) }} km</q-td>
              <q-td class="text-right">{{ fmtNum(vehicleTotals.fuelConsumedLiters) }} L</q-td>
              <q-td class="text-right">{{ fmtNum(vehicleTotals.fuelRefilledLiters) }} L</q-td>
              <q-td class="lobo-muted text-caption">—</q-td>
              <q-td class="text-right text-amber-4">{{ fmtCurrency(vehicleTotals.expensesTotal) }}</q-td>
              <q-td class="text-right" :class="ratioClass(vehicleTotals.expenseRatioPct)">
                {{ fmtPct(vehicleTotals.expenseRatioPct) }}
              </q-td>
            </q-tr>
          </template>
        </q-table>

        <!-- Empleados -->
        <q-table
          v-else-if="tab === 'employees'"
          flat
          class="fleet-table-wrap"
          :rows="employees"
          :columns="employeeColumns"
          row-key="employeeId"
          :pagination="{ rowsPerPage: 20 }"
          no-data-label="Sin entregas por empleado en el rango"
        >
          <template #body-cell-employee="props">
            <q-td :props="props">
              <div class="text-weight-bold text-white">
                {{ props.row.employee?.fullName || props.row.employee?.email || 'Sin conductor asignado' }}
              </div>
              <div v-if="props.row.employee?.email && props.row.employee?.fullName" class="lobo-muted text-caption">
                {{ props.row.employee.email }}
              </div>
            </q-td>
          </template>
          <template #body-cell-share="props">
            <q-td :props="props" class="text-right">
              <span class="reports-kpi-badge reports-kpi-badge--blue">{{ fmtPct(props.row.shareOfDeliveriesPct) }}</span>
            </q-td>
          </template>
          <template #body-cell-orderValueTotal="props">
            <q-td :props="props" class="text-right text-green-4 text-weight-medium">
              {{ fmtCurrency(props.row.orderValueTotal) }}
            </q-td>
          </template>
          <template #body-cell-reactions="props">
            <q-td :props="props" class="text-center text-caption">
              <span class="text-positive">👍 {{ props.row.reactions.positive }}</span> ·
              <span class="text-negative">👎 {{ props.row.reactions.negative }}</span>
            </q-td>
          </template>
          <template #body-cell-score="props">
            <q-td :props="props" class="text-right">
              <span
                class="reports-kpi-badge"
                :class="props.row.performanceScore >= 90 ? 'reports-kpi-badge--green' : props.row.performanceScore >= 70 ? 'reports-kpi-badge--amber' : 'reports-kpi-badge--red'"
              >
                {{ props.row.performanceScore }}%
              </span>
            </q-td>
          </template>
          <template v-if="employees.length" #bottom-row>
            <q-tr class="reports-totals-row">
              <q-td>TOTALES ({{ employees.length }} empleados)</q-td>
              <q-td class="text-right">{{ employeeTotals.deliveredOrders }}</q-td>
              <q-td class="text-right">100%</q-td>
              <q-td class="text-right text-green-4">{{ fmtCurrency(employeeTotals.orderValueTotal) }}</q-td>
              <q-td class="text-right">{{ fmtMinutes(summary?.avgInvoiceToDeliveryMinutes) }}</q-td>
              <q-td class="text-right">{{ fmtMinutes(summary?.avgDeliveryMinutes) }}</q-td>
              <q-td class="text-center">👍 {{ employeeTotals.positive }} · 👎 {{ employeeTotals.negative }}</q-td>
              <q-td class="text-right">{{ fmtPct(employeeTotals.avgScore, 0) }}</q-td>
            </q-tr>
          </template>
        </q-table>

        <!-- Turnos -->
        <q-table
          v-else
          flat
          class="fleet-table-wrap"
          :rows="shifts"
          :columns="shiftColumns"
          row-key="shiftId"
          :pagination="{ rowsPerPage: 20 }"
          no-data-label="Sin turnos registrados en el rango"
        >
          <template #body-cell-employee="props">
            <q-td :props="props">
              <div class="text-weight-bold text-white">
                {{ props.row.employee?.fullName || props.row.employee?.email || `Empleado ${props.row.employee?.id}` }}
              </div>
              <div class="lobo-muted text-caption">
                {{ props.row.vehicle?.code }} {{ props.row.vehicle?.name }}
              </div>
            </q-td>
          </template>
          <template #body-cell-period="props">
            <q-td :props="props" class="text-caption">
              <div>{{ fmtDate(props.row.startedAt) }}</div>
              <div class="lobo-muted">→ {{ props.row.endedAt ? fmtDate(props.row.endedAt) : 'En curso' }}</div>
            </q-td>
          </template>
          <template #body-cell-orderValueTotal="props">
            <q-td :props="props" class="text-right text-green-4 text-weight-medium">
              {{ fmtCurrency(props.row.orderValueTotal) }}
            </q-td>
          </template>
          <template #body-cell-fuel="props">
            <q-td :props="props" style="min-width: 180px">
              <template v-if="props.row.vehicle?.fuelPercent != null">
                <FuelBar
                  :percent="props.row.vehicle.fuelPercent"
                  :current="props.row.vehicle.currentFuelLiters"
                  :capacity="props.row.vehicle.tankCapacityLiters"
                  :low="props.row.vehicle.lowFuel"
                />
              </template>
              <button
                v-else-if="props.row.vehicle?.id"
                type="button"
                class="reports-config-fuel-btn"
                @click="goConfigureFuel(props.row.vehicle.id)"
              >
                <q-icon name="local_gas_station" size="15px" />
                <span>Configurar</span>
              </button>
              <span v-else class="lobo-muted">—</span>
            </q-td>
          </template>
          <template #body-cell-alerts="props">
            <q-td :props="props">
              <div v-if="props.row.alerts?.length" class="text-amber-4 text-caption">
                {{ props.row.alerts.join(' · ') }}
              </div>
              <span v-else class="lobo-muted text-caption">Sin alertas</span>
            </q-td>
          </template>
          <template v-if="shifts.length" #bottom-row>
            <q-tr class="reports-totals-row">
              <q-td>TOTALES ({{ shifts.length }} turnos)</q-td>
              <q-td class="lobo-muted">—</q-td>
              <q-td class="text-right">{{ shiftTotals.deliveredOrders }}</q-td>
              <q-td class="text-right text-green-4">{{ fmtCurrency(shiftTotals.orderValueTotal) }}</q-td>
              <q-td class="text-right">{{ fmtMinutes(summary?.avgDeliveryMinutes) }}</q-td>
              <q-td class="lobo-muted">—</q-td>
              <q-td class="lobo-muted">{{ shiftTotals.alertCount }} alerta(s)</q-td>
            </q-tr>
          </template>
        </q-table>
      </StateView>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, apiErrorMessage, fmtCurrency, fmtDate, fmtNum, fmtPct } from 'src/services/api'
import StateView from 'components/StateView.vue'
import FuelBar from 'components/FuelBar.vue'

interface ReportSummary {
  totalOrders: number
  deliveredOrders: number
  inProgressOrders: number
  pendingOrders: number
  completionRatePct: number
  totalOrderValue: number
  totalExpenses: number
  fuelExpenses: number
  maintenanceExpenses: number
  expenseRatioPct: number
  netEvaluation: number
  netMarginPct: number
  avgCostPerDelivery: number
  avgOrderValue: number
  totalDistanceKm: number
  totalFuelConsumedLiters: number
  totalFuelRefilledLiters: number
  avgDeliveryMinutes: number | null
  avgInvoiceToDeliveryMinutes: number | null
}

interface EmployeeRow {
  employeeId: number | null
  employee: { id: number; fullName: string | null; email: string } | null
  deliveredOrders: number
  shareOfDeliveriesPct: number
  orderValueTotal: number
  avgInvoiceToDeliveryMinutes: number | null
  avgClaimToDeliveryMinutes: number | null
  reactions: { positive: number; negative: number; neutral: number }
  performanceScore: number
}

interface VehicleRow {
  vehicleId: number
  code: string
  name: string
  deliveredOrders: number
  orderValueTotal: number
  estimatedDistanceKm: number
  fuelConsumedLiters: number
  fuelRefilledLiters: number
  fuelPercent: number | null
  currentFuelLiters: number
  tankCapacityLiters: number
  lowFuel: boolean
  expensesTotal: number
  expenseRatioPct: number
  costPerDelivery: number
}

interface ShiftRow {
  shiftId: number
  employee: { id: number; fullName?: string | null; email?: string }
  vehicle: {
    id: number
    code?: string
    name?: string
    fuelPercent?: number | null
    currentFuelLiters?: number
    tankCapacityLiters?: number
    lowFuel?: boolean
  }
  startedAt: string
  endedAt: string | null
  deliveredOrders: number
  orderValueTotal: number
  avgInvoiceToDeliveryMinutes: number | null
  avgClaimToDeliveryMinutes: number | null
  alerts: string[]
}

const router = useRouter()

const today = new Date()
const monthAgo = new Date(today.getTime() - 30 * 86400_000)
const toDateInput = (d: Date) => d.toISOString().slice(0, 10)

const from = ref(toDateInput(monthAgo))
const to = ref(toDateInput(today))
const vehicleId = ref<number | null>(null)
const employeeId = ref<number | null>(null)
const tab = ref<'vehicles' | 'employees' | 'shifts'>('vehicles')

const loading = ref(true)
const error = ref('')
const summary = ref<ReportSummary | null>(null)
const employees = ref<EmployeeRow[]>([])
const vehicles = ref<VehicleRow[]>([])
const shifts = ref<ShiftRow[]>([])
const allVehicles = ref<{ id: number; code: string; name: string }[]>([])

const vehicleOptions = computed(() =>
  allVehicles.value.map((v) => ({ label: `${v.code} · ${v.name}`, value: v.id })),
)
const employeeOptions = computed(() =>
  employees.value
    .filter((e) => e.employeeId != null)
    .map((e) => ({ label: e.employee?.fullName || e.employee?.email || `#${e.employeeId}`, value: e.employeeId })),
)

const vehicleTotals = computed(() => {
  const deliveredOrders = vehicles.value.reduce((s, r) => s + r.deliveredOrders, 0)
  const orderValueTotal = vehicles.value.reduce((s, r) => s + Number(r.orderValueTotal ?? 0), 0)
  const estimatedDistanceKm = vehicles.value.reduce((s, r) => s + Number(r.estimatedDistanceKm ?? 0), 0)
  const fuelConsumedLiters = vehicles.value.reduce((s, r) => s + Number(r.fuelConsumedLiters ?? 0), 0)
  const fuelRefilledLiters = vehicles.value.reduce((s, r) => s + Number(r.fuelRefilledLiters ?? 0), 0)
  const expensesTotal = vehicles.value.reduce((s, r) => s + Number(r.expensesTotal ?? 0), 0)
  const expenseRatioPct = orderValueTotal > 0 ? (expensesTotal / orderValueTotal) * 100 : 0
  return {
    deliveredOrders,
    orderValueTotal,
    estimatedDistanceKm,
    fuelConsumedLiters,
    fuelRefilledLiters,
    expensesTotal,
    expenseRatioPct,
  }
})

const employeeTotals = computed(() => {
  const deliveredOrders = employees.value.reduce((s, r) => s + r.deliveredOrders, 0)
  const orderValueTotal = employees.value.reduce((s, r) => s + Number(r.orderValueTotal ?? 0), 0)
  const positive = employees.value.reduce((s, r) => s + r.reactions.positive, 0)
  const negative = employees.value.reduce((s, r) => s + r.reactions.negative, 0)
  const avgScore = employees.value.length
    ? employees.value.reduce((s, r) => s + r.performanceScore, 0) / employees.value.length
    : 0
  return { deliveredOrders, orderValueTotal, positive, negative, avgScore }
})

const shiftTotals = computed(() => ({
  deliveredOrders: shifts.value.reduce((s, r) => s + r.deliveredOrders, 0),
  orderValueTotal: shifts.value.reduce((s, r) => s + Number(r.orderValueTotal ?? 0), 0),
  alertCount: shifts.value.reduce((s, r) => s + (r.alerts?.length ?? 0), 0),
}))

const expenseRatioCardClass = computed(() => {
  const r = summary.value?.expenseRatioPct ?? 0
  return r > 30 ? 'reports-kpi-card--red' : r > 15 ? 'reports-kpi-card--amber' : 'reports-kpi-card--green'
})
const expenseRatioBadgeClass = computed(() => {
  const r = summary.value?.expenseRatioPct ?? 0
  return r > 30 ? 'reports-kpi-badge--red' : r > 15 ? 'reports-kpi-badge--amber' : 'reports-kpi-badge--green'
})
const expenseRatioTextClass = computed(() => ratioClass(summary.value?.expenseRatioPct ?? 0))

function ratioClass(pct: number) {
  if (pct > 30) return 'text-red-4'
  if (pct > 15) return 'text-amber-4'
  return 'text-green-4'
}

const vehicleColumns = [
  { name: 'vehicle', label: 'Unidad', field: 'code', align: 'left' as const, sortable: true },
  { name: 'deliveredOrders', label: 'Entregas', field: 'deliveredOrders', align: 'right' as const, sortable: true },
  { name: 'orderValueTotal', label: 'Valor evaluado', field: 'orderValueTotal', align: 'right' as const, sortable: true },
  { name: 'distance', label: 'Km est.', field: (r: VehicleRow) => `${fmtNum(r.estimatedDistanceKm)} km`, align: 'right' as const },
  { name: 'consumed', label: 'Consumo', field: (r: VehicleRow) => `${fmtNum(r.fuelConsumedLiters)} L`, align: 'right' as const },
  { name: 'refilled', label: 'Recarga', field: (r: VehicleRow) => `${fmtNum(r.fuelRefilledLiters)} L`, align: 'right' as const },
  { name: 'fuel', label: 'Combustible', field: 'fuelPercent', align: 'left' as const },
  { name: 'expensesTotal', label: 'Gastos', field: 'expensesTotal', align: 'right' as const, sortable: true },
  { name: 'expenseRatioPct', label: 'Rel. gasto', field: 'expenseRatioPct', align: 'right' as const, sortable: true },
]

const employeeColumns = [
  { name: 'employee', label: 'Empleado', field: 'employeeId', align: 'left' as const },
  { name: 'deliveredOrders', label: 'Entregas', field: 'deliveredOrders', align: 'right' as const, sortable: true },
  { name: 'share', label: '% Part.', field: 'shareOfDeliveriesPct', align: 'right' as const, sortable: true },
  { name: 'orderValueTotal', label: 'Valor evaluado', field: 'orderValueTotal', align: 'right' as const, sortable: true },
  { name: 'invTime', label: 'Fact→Ent', field: (r: EmployeeRow) => fmtMinutes(r.avgInvoiceToDeliveryMinutes), align: 'right' as const },
  { name: 'claimTime', label: 'Reparto', field: (r: EmployeeRow) => fmtMinutes(r.avgClaimToDeliveryMinutes), align: 'right' as const },
  { name: 'reactions', label: 'Reacciones', field: 'reactions', align: 'center' as const },
  { name: 'score', label: 'Score', field: 'performanceScore', align: 'right' as const, sortable: true },
]

const shiftColumns = [
  { name: 'employee', label: 'Empleado / Unidad', field: 'shiftId', align: 'left' as const },
  { name: 'period', label: 'Jornada', field: 'startedAt', align: 'left' as const },
  { name: 'deliveredOrders', label: 'Entregas', field: 'deliveredOrders', align: 'right' as const, sortable: true },
  { name: 'orderValueTotal', label: 'Valor evaluado', field: 'orderValueTotal', align: 'right' as const, sortable: true },
  { name: 'claimTime', label: 'Reparto prom.', field: (r: ShiftRow) => fmtMinutes(r.avgClaimToDeliveryMinutes), align: 'right' as const },
  { name: 'fuel', label: 'Combustible', field: 'vehicle', align: 'left' as const },
  { name: 'alerts', label: 'Alertas', field: 'alerts', align: 'left' as const },
]

function fmtMinutes(min: number | null | undefined) {
  return min == null ? '—' : `${fmtNum(min, 1)} min`
}

function goConfigureFuel(id: number) {
  void router.push({ name: 'fleet', query: { configureVehicle: String(id) } })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const params: Record<string, string | number> = {
      from: `${from.value}T00:00:00`,
      to: `${to.value}T23:59:59`,
    }
    if (vehicleId.value) params.vehicle_id = vehicleId.value
    if (employeeId.value) params.employee_id = employeeId.value
    const [sum, emp, veh, sh] = await Promise.all([
      api.get('/admin/reports/summary', { params }),
      api.get('/admin/reports/employees', { params }),
      api.get('/admin/reports/vehicles', { params }),
      api.get('/admin/reports/shifts', { params }),
    ])
    summary.value = sum.data.data ?? null
    employees.value = emp.data.data?.employees ?? []
    vehicles.value = veh.data.data?.vehicles ?? []
    shifts.value = sh.data.data?.shifts ?? []
    if (!allVehicles.value.length && vehicles.value.length) {
      allVehicles.value = vehicles.value.map((v) => ({ id: v.vehicleId, code: v.code, name: v.name }))
    }
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.reports-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}
.reports-title {
  margin: 0;
  font-size: 1.55rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #f8fafc;
  line-height: 1.15;
}
.reports-sub {
  margin: 2px 0 0;
  font-size: 0.82rem;
  color: #94a3b8;
}

/* Barra de filtros compacta: 1 sola fila en desktop, sin solapamientos */
.reports-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  margin-bottom: 16px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(148, 163, 184, 0.18);
  backdrop-filter: blur(12px);
}
.reports-filter-field--date {
  flex: 0 1 158px;
  min-width: 138px;
}
.reports-filter-field--select {
  flex: 1 1 175px;
  min-width: 155px;
}
.reports-filter-submit {
  height: 40px;
  padding: 0 18px !important;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
}
@media (max-width: 639px) {
  .reports-filter-field--date {
    flex: 1 1 calc(50% - 5px);
    min-width: 120px;
  }
  .reports-filter-field--select,
  .reports-filter-submit {
    flex: 1 1 100%;
    width: 100%;
  }
}

/* KPI Grid */
.reports-kpi-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
@media (max-width: 1023px) {
  .reports-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 599px) {
  .reports-kpi-grid {
    grid-template-columns: 1fr;
  }
}
.reports-kpi-card {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-top: 2px solid rgba(33, 150, 243, 0.65);
  border-radius: 14px;
  padding: 13px 16px;
  backdrop-filter: blur(10px);
}
.reports-kpi-card--blue { border-top-color: #2196f3; }
.reports-kpi-card--green { border-top-color: #4ade80; }
.reports-kpi-card--amber { border-top-color: #fbbf24; }
.reports-kpi-card--red { border-top-color: #f87171; }
.reports-kpi-card--teal { border-top-color: #2dd4bf; }
.reports-kpi-card--slate { border-top-color: #94a3b8; }

.reports-kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.reports-kpi-label {
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #94a3b8;
}
.reports-kpi-value {
  font-size: 1.55rem;
  font-weight: 800;
  color: #f8fafc;
  line-height: 1.15;
}
.reports-kpi-unit {
  font-size: 0.9rem;
  font-weight: 600;
  color: #94a3b8;
}
.reports-kpi-meta {
  margin-top: 4px;
  font-size: 0.75rem;
  color: #94a3b8;
}
.reports-kpi-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
}
.reports-kpi-badge--blue { background: rgba(33, 150, 243, 0.2); color: #90caf9; }
.reports-kpi-badge--green { background: rgba(74, 222, 128, 0.18); color: #86efac; }
.reports-kpi-badge--amber { background: rgba(251, 191, 36, 0.18); color: #fde68a; }
.reports-kpi-badge--red { background: rgba(248, 113, 113, 0.2); color: #fca5a5; }
.reports-kpi-badge--teal { background: rgba(45, 212, 191, 0.18); color: #99f6e4; }
.reports-kpi-badge--slate { background: rgba(148, 163, 184, 0.2); color: #cbd5e1; }

.reports-tabs {
  margin-bottom: 10px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.15);
}

.reports-totals-row td {
  font-weight: 800 !important;
  background: rgba(33, 150, 243, 0.09) !important;
  border-top: 1px solid rgba(33, 150, 243, 0.35) !important;
  color: #f8fafc !important;
}

.reports-config-fuel-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 9px;
  border: 1px solid rgba(251, 191, 36, 0.45);
  background: rgba(251, 191, 36, 0.12);
  color: #fde68a;
  font-size: 0.76rem;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease;
}
.reports-config-fuel-btn:hover {
  background: rgba(251, 191, 36, 0.22);
  border-color: rgba(251, 191, 36, 0.75);
}
</style>
