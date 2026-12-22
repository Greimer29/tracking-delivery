<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
      <div class="fleet-page-head">
        <div>
          <h1 class="fleet-page-title">Reportes<span class="fleet-page-title-dot">.</span></h1>
          <p class="fleet-page-sub">Jornada, desempeño por empleado, vehículos y turnos del periodo.</p>
        </div>
      </div>

    <section class="fleet-glass-panel">
      <div class="row q-col-gutter-md items-end">
        <q-input v-model="from" label="Desde" type="date" outlined dense class="col-6 col-sm-3" />
        <q-input v-model="to" label="Hasta" type="date" outlined dense class="col-6 col-sm-3" />
        <q-select v-model="vehicleId" label="Vehículo" outlined dense clearable class="col-12 col-sm-3"
          :options="vehicleOptions" emit-value map-options />
        <q-select v-model="employeeId" label="Empleado" outlined dense clearable class="col-12 col-sm-3"
          :options="employeeOptions" emit-value map-options
          hint="Empleados con entregas en el rango" />
        <button type="button" class="fleet-btn-new" :disabled="loading" @click="load">
          <q-icon name="search" /> {{ loading ? 'Consultando…' : 'Consultar' }}
        </button>
      </div>
    </section>

    <q-tabs v-model="tab" no-caps active-color="primary" align="left" class="q-mb-md">
      <q-tab name="employees" icon="people" label="Empleados" />
      <q-tab name="vehicles" icon="directions_car" label="Vehículos" />
      <q-tab name="shifts" icon="schedule" label="Jornada / turnos" />
    </q-tabs>

    <StateView :loading="loading" :error="error" @retry="load">
      <!-- Empleados -->
      <div v-if="tab === 'employees'" class="row q-col-gutter-md">
        <div v-for="row in employees" :key="row.employeeId ?? 'none'" class="col-12 col-md-6">
          <article class="lobo-card q-pa-md">
            <div class="row items-center">
              <div>
                <div class="lobo-title">{{ row.employee?.fullName || row.employee?.email || 'Sin conductor asignado' }}</div>
                <div class="lobo-muted text-caption">{{ row.deliveredOrders }} entregas</div>
              </div>
              <q-space />
              <q-circular-progress :value="row.performanceScore" size="56px" :thickness="0.18"
                :color="row.performanceScore >= 90 ? 'positive' : row.performanceScore >= 70 ? 'warning' : 'negative'"
                track-color="rgba(148,163,184,0.22)" show-value class="lobo-title" />
            </div>
            <div class="q-mt-sm text-caption">
              Factura → entrega: {{ fmtMinutes(row.avgInvoiceToDeliveryMinutes) }} ·
              Reparto: {{ fmtMinutes(row.avgClaimToDeliveryMinutes) }}
            </div>
            <div class="text-caption">
              Reacciones: <span class="text-positive">👍 {{ row.reactions.positive }}</span> ·
              <span class="text-negative">👎 {{ row.reactions.negative }}</span> · neutras {{ row.reactions.neutral }}
              <span class="lobo-muted">({{ row.performanceScoreComponents.formula }})</span>
            </div>
            <div v-if="row.vehiclesUsed.length" class="q-mt-sm">
              <q-chip v-for="v in row.vehiclesUsed" :key="v.id" dense icon="directions_car">{{ v.code }} {{ v.name }}</q-chip>
            </div>
            <div v-if="row.materials.length" class="q-mt-sm">
              <div class="text-caption lobo-title">Materiales transportados</div>
              <q-chip v-for="m in row.materials" :key="m.category" dense outline>
                {{ m.category }}: {{ fmtNum(m.quantity, 1) }} ({{ m.orders }} pedidos)
              </q-chip>
            </div>
          </article>
        </div>
        <div v-if="!employees.length" class="col-12 lobo-muted text-center q-pa-lg">Sin entregas en el rango</div>
      </div>

      <!-- Vehículos -->
      <q-table v-else-if="tab === 'vehicles'" flat class="fleet-table-wrap" :rows="vehicles" :columns="vehicleColumns"
        row-key="vehicleId" :pagination="{ rowsPerPage: 20 }" no-data-label="Sin vehículos">
        <template #body-cell-fuel="props">
          <q-td :props="props" style="min-width: 160px">
            <FuelBar :percent="props.row.fuelPercent" :current="props.row.currentFuelLiters"
              :capacity="props.row.tankCapacityLiters" :low="props.row.lowFuel" />
          </q-td>
        </template>
      </q-table>

      <!-- Turnos -->
      <div v-else class="row q-col-gutter-md">
        <div v-for="row in shifts" :key="row.shiftId" class="col-12 col-md-6">
          <article class="lobo-card q-pa-md">
            <div class="lobo-title">
              {{ row.employee?.fullName || row.employee?.email || `Empleado ${row.employee?.id}` }} ·
              {{ row.vehicle?.code }} {{ row.vehicle?.name }}
            </div>
            <div class="lobo-muted text-caption">
              {{ fmtDate(row.startedAt) }} → {{ row.endedAt ? fmtDate(row.endedAt) : 'en curso' }}
            </div>
            <div class="text-caption q-mt-sm">
              {{ row.deliveredOrders }} entregas · Factura→entrega {{ fmtMinutes(row.avgInvoiceToDeliveryMinutes) }} ·
              Reparto {{ fmtMinutes(row.avgClaimToDeliveryMinutes) }}
            </div>
            <FuelBar v-if="row.vehicle?.fuelPercent !== undefined" class="q-mt-sm" :percent="row.vehicle.fuelPercent"
              :current="row.vehicle.currentFuelLiters" :capacity="row.vehicle.tankCapacityLiters" :low="row.vehicle.lowFuel" />
            <div v-for="alert in row.alerts" :key="alert" class="lobo-banner lobo-banner--warn q-mt-sm"><q-icon name="warning" /> {{ alert }}</div>
          </article>
        </div>
        <div v-if="!shifts.length" class="col-12 lobo-muted text-center q-pa-lg">Sin turnos en el rango</div>
      </div>
    </StateView>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, apiErrorMessage, fmtDate, fmtNum } from 'src/services/api'
import StateView from 'components/StateView.vue'
import FuelBar from 'components/FuelBar.vue'

interface EmployeeRow {
  employeeId: number | null
  employee: { id: number; fullName: string | null; email: string } | null
  deliveredOrders: number
  avgInvoiceToDeliveryMinutes: number | null
  avgClaimToDeliveryMinutes: number | null
  vehiclesUsed: { id: number; code: string; name: string }[]
  materials: { category: string; orders: number; items: number; quantity: number }[]
  reactions: { positive: number; negative: number; neutral: number }
  performanceScore: number
  performanceScoreComponents: { formula: string }
}
interface VehicleRow {
  vehicleId: number; code: string; name: string; deliveredOrders: number
  estimatedDistanceKm: number; fuelConsumedLiters: number; fuelRefilledLiters: number
  fuelPercent: number | null; currentFuelLiters: number; tankCapacityLiters: number; lowFuel: boolean
  expensesTotal: number
}
interface ShiftRow {
  shiftId: number
  employee: { id: number; fullName?: string | null; email?: string }
  vehicle: { id: number; code?: string; name?: string; fuelPercent?: number | null; currentFuelLiters?: number; tankCapacityLiters?: number; lowFuel?: boolean }
  startedAt: string; endedAt: string | null; deliveredOrders: number
  avgInvoiceToDeliveryMinutes: number | null; avgClaimToDeliveryMinutes: number | null
  alerts: string[]
}

const tab = ref('employees')
const loading = ref(false)
const error = ref<string | null>(null)
const employees = ref<EmployeeRow[]>([])
const vehicles = ref<VehicleRow[]>([])
const shifts = ref<ShiftRow[]>([])
const vehicleOptions = ref<{ label: string; value: number }[]>([])
const vehicleId = ref<number | null>(null)
const employeeId = ref<number | null>(null)

const today = new Date()
const monthAgo = new Date(today.getTime() - 29 * 86400000)
const to = ref(today.toISOString().slice(0, 10))
const from = ref(monthAgo.toISOString().slice(0, 10))

const employeeOptions = computed(() =>
  employees.value
    .filter((e) => e.employee)
    .map((e) => ({ label: e.employee!.fullName || e.employee!.email, value: e.employee!.id })),
)

const vehicleColumns = [
  { name: 'code', label: 'Vehículo', field: (r: VehicleRow) => `${r.code} ${r.name}`, align: 'left' as const },
  { name: 'deliveredOrders', label: 'Entregas', field: 'deliveredOrders', align: 'right' as const },
  { name: 'distance', label: 'Distancia est. (km)', field: (r: VehicleRow) => fmtNum(r.estimatedDistanceKm), align: 'right' as const },
  { name: 'consumed', label: 'Consumido (L)', field: (r: VehicleRow) => fmtNum(r.fuelConsumedLiters, 2), align: 'right' as const },
  { name: 'refilled', label: 'Recargado (L)', field: (r: VehicleRow) => fmtNum(r.fuelRefilledLiters, 2), align: 'right' as const },
  { name: 'expenses', label: 'Gastos', field: (r: VehicleRow) => fmtNum(r.expensesTotal, 2), align: 'right' as const },
  { name: 'fuel', label: 'Combustible actual', field: 'fuelPercent', align: 'left' as const },
]

function fmtMinutes(v: number | null) {
  if (v == null) return '—'
  if (v < 60) return `${fmtNum(v, 0)} min`
  return `${fmtNum(v / 60)} h`
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const params: Record<string, string | number> = {
      from: new Date(`${from.value}T00:00:00`).toISOString(),
      to: new Date(`${to.value}T23:59:59`).toISOString(),
    }
    if (vehicleId.value) params.vehicle_id = vehicleId.value
    if (employeeId.value) params.employee_id = employeeId.value
    const [emp, veh, shi, stats] = await Promise.all([
      api.get('/admin/reports/employees', { params }),
      api.get('/admin/reports/vehicles', { params }),
      api.get('/admin/reports/shifts', { params }),
      api.get('/fleet/stats'),
    ])
    employees.value = emp.data.data.employees ?? []
    vehicles.value = veh.data.data.vehicles ?? []
    shifts.value = shi.data.data.shifts ?? []
    vehicleOptions.value = (stats.data.vehicles ?? []).map((v: { id: number; code: string; name: string }) => ({
      label: `${v.code} ${v.name}`,
      value: v.id,
    }))
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>
