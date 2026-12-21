<template>
  <q-page padding>
    <div class="row items-center q-mb-md">
      <div>
        <div class="text-h5 lobo-title">Flota y combustible</div>
        <div class="lobo-muted text-caption">{{ stats?.totalVehicles ?? 0 }} máquinas · {{ stats?.outOfService ?? 0 }} fuera de servicio</div>
      </div>
      <q-space />
      <q-btn flat round icon="refresh" :loading="loading" @click="load" aria-label="Actualizar" />
      <q-btn v-if="auth.isAdmin" color="primary" icon="add" label="Vehículo" class="q-ml-sm" @click="openVehicle(null)" />
    </div>

    <StateView :loading="loading" :error="error" :empty="!vehicles.length" empty-text="No hay vehículos registrados" @retry="load">
      <div class="row q-col-gutter-md">
        <div v-for="v in vehicles" :key="v.id" class="col-12 col-sm-6 col-lg-4">
          <q-card class="lobo-card">
            <q-card-section>
              <div class="row items-center q-gutter-sm">
                <q-avatar rounded color="secondary" text-color="white" icon="directions_car" />
                <div>
                  <div class="lobo-title">{{ v.code }} · {{ v.name }}</div>
                  <div class="lobo-muted text-caption">
                    {{ statusLabel(v.operationalStatus) }}
                    <template v-if="v.odometerKm != null"> · {{ fmtNum(v.odometerKm, 0) }} km</template>
                    <template v-if="v.avgConsumptionKmPerLiter"> · {{ fmtNum(v.avgConsumptionKmPerLiter) }} km/L</template>
                  </div>
                </div>
              </div>
              <FuelBar class="q-mt-md" :percent="v.fuelPercent" :current="v.currentFuelLiters"
                :capacity="v.tankCapacityLiters" :low="v.lowFuel" />
              <div v-if="v.expenses" class="lobo-muted text-caption q-mt-sm">
                Gastos: {{ fmtNum(v.expenses.overall, 2) }} (gasolina {{ fmtNum(v.expenses.fuel, 2) }},
                piezas {{ fmtNum(v.expenses.parts, 2) }}, averías {{ fmtNum(v.expenses.breakdown, 2) }})
              </div>
            </q-card-section>
            <q-card-actions align="right">
              <q-btn flat dense color="primary" label="Historial" @click="openPanel(v)" />
              <q-btn v-if="auth.isManager" flat dense color="primary" label="Calibrar" @click="openCalibration(v)" />
              <q-btn flat dense color="primary" label="Gasto / recarga" @click="openExpense(v)" />
              <q-btn v-if="auth.isAdmin" flat dense icon="edit" aria-label="Editar" @click="openVehicle(v)" />
            </q-card-actions>
          </q-card>
        </div>
      </div>
    </StateView>

    <!-- Vehículo -->
    <q-dialog v-model="vehicleOpen" persistent>
      <q-card style="width: 520px; max-width: 94vw">
        <q-card-section class="text-h6 lobo-title">{{ editing ? 'Editar vehículo' : 'Nuevo vehículo' }}</q-card-section>
        <q-card-section>
          <q-form @submit.prevent="saveVehicle" class="q-gutter-md">
            <div class="row q-col-gutter-md">
              <q-input v-model="vehicleForm.code" label="Código *" outlined dense class="col-6" :disable="!!editing" />
              <q-input v-model="vehicleForm.name" label="Nombre *" outlined dense class="col-6" />
              <q-select v-model="vehicleForm.operationalStatus" label="Estado" outlined dense class="col-6"
                :options="statusOptions" emit-value map-options />
              <q-input v-model.number="vehicleForm.odometerKm" label="Odómetro (km)" type="number" min="0" outlined dense class="col-6" />
              <q-input v-model.number="vehicleForm.tankCapacityLiters" label="Capacidad tanque (L)" type="number" min="0" step="any" outlined dense class="col-4" />
              <q-input v-model.number="vehicleForm.currentFuelLiters" label="Nivel actual (L)" type="number" min="0" step="any" outlined dense class="col-4" />
              <q-input v-model.number="vehicleForm.avgConsumptionKmPerLiter" label="Rendimiento (km/L)" type="number" min="0" step="any" outlined dense class="col-4" />
            </div>
            <q-banner v-if="dialogError" class="bg-red-1 text-negative" rounded>{{ dialogError }}</q-banner>
            <div class="row justify-end q-gutter-sm">
              <q-btn flat label="Cancelar" v-close-popup />
              <q-btn type="submit" color="primary" label="Guardar" :loading="busy" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Gasto / recarga -->
    <q-dialog v-model="expenseOpen" persistent>
      <q-card style="width: 520px; max-width: 94vw">
        <q-card-section class="text-h6 lobo-title">Gasto / recarga — {{ selectedVehicle?.code }}</q-card-section>
        <q-card-section>
          <q-form @submit.prevent="saveExpense" class="q-gutter-md">
            <q-select v-model="expenseForm.expenseType" label="Tipo" outlined dense :options="expenseOptions" emit-value map-options />
            <div class="row q-col-gutter-md">
              <q-input v-model.number="expenseForm.amount" label="Monto *" type="number" min="0" step="any" outlined dense class="col-6" />
              <q-input v-model="expenseForm.currency" label="Moneda" outlined dense class="col-6" />
            </div>
            <template v-if="expenseForm.expenseType === 'gasolina'">
              <div class="row q-col-gutter-md">
                <q-input v-model.number="expenseForm.litersAdded" label="Litros agregados" type="number" min="0" step="any" outlined dense class="col-6" />
                <q-input v-model.number="expenseForm.pricePerLiter" label="O precio por litro" type="number" min="0" step="any" outlined dense class="col-6" />
              </div>
              <q-toggle v-model="expenseForm.fullTankReset" label="Tanque lleno (calibrar al 100%)" />
              <div class="lobo-muted text-caption">Sin litros, precio ni tanque lleno, el nivel no se mueve.</div>
            </template>
            <q-input v-model="expenseForm.notes" label="Notas" outlined dense autogrow />
            <q-banner v-if="dialogError" class="bg-red-1 text-negative" rounded>{{ dialogError }}</q-banner>
            <div class="row justify-end q-gutter-sm">
              <q-btn flat label="Cancelar" v-close-popup />
              <q-btn type="submit" color="primary" label="Registrar" :loading="busy" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Calibración -->
    <q-dialog v-model="calibrationOpen" persistent>
      <q-card style="width: 440px; max-width: 94vw">
        <q-card-section class="text-h6 lobo-title">Calibrar combustible — {{ selectedVehicle?.code }}</q-card-section>
        <q-card-section>
          <q-form @submit.prevent="saveCalibration" class="q-gutter-md">
            <q-input v-model.number="calibrationForm.fuelPercent" label="Nivel real (%)" type="number" min="0" max="100" outlined dense />
            <q-input v-model="calibrationForm.note" label="Nota" outlined dense />
            <q-banner v-if="dialogError" class="bg-red-1 text-negative" rounded>{{ dialogError }}</q-banner>
            <div class="row justify-end q-gutter-sm">
              <q-btn flat label="Cancelar" v-close-popup />
              <q-btn type="submit" color="primary" label="Calibrar" :loading="busy" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Panel / historial -->
    <q-dialog v-model="panelOpen">
      <q-card style="width: 720px; max-width: 96vw">
        <q-card-section class="row items-center">
          <div class="text-h6 lobo-title">Historial — {{ selectedVehicle?.code }} {{ selectedVehicle?.name }}</div>
          <q-space /><q-btn flat round dense icon="close" v-close-popup />
        </q-card-section>
        <q-card-section>
          <StateView :loading="panelLoading" :error="panelError" @retry="selectedVehicle && openPanel(selectedVehicle)">
            <div class="text-subtitle2 lobo-title q-mb-sm">Movimientos de combustible</div>
            <q-list separator dense>
              <q-item v-for="log in fuelLogs" :key="log.id">
                <q-item-section>
                  <q-item-label>{{ fuelLogLabel(log.type) }} · {{ fmtNum(log.litersDelta, 2) }} L
                    ({{ fmtNum(log.litersBefore, 1) }} → {{ fmtNum(log.litersAfter, 1) }} L)</q-item-label>
                  <q-item-label caption>
                    {{ fmtDate(log.createdAt) }}
                    <template v-if="log.distanceKm"> · {{ fmtNum(log.distanceKm) }} km</template>
                    <template v-if="log.note"> · {{ log.note }}</template>
                  </q-item-label>
                </q-item-section>
              </q-item>
              <q-item v-if="!fuelLogs.length"><q-item-section class="lobo-muted">Sin movimientos</q-item-section></q-item>
            </q-list>
            <div class="text-subtitle2 lobo-title q-mt-md q-mb-sm">Gastos recientes</div>
            <q-list separator dense>
              <q-item v-for="exp in panelExpenses" :key="exp.id">
                <q-item-section>
                  <q-item-label>{{ expenseLabel(exp.expenseType) }} · {{ fmtNum(exp.amount, 2) }} {{ exp.currency }}</q-item-label>
                  <q-item-label caption>{{ fmtDate(exp.expenseDate) }}<template v-if="exp.notes"> · {{ exp.notes }}</template></q-item-label>
                </q-item-section>
              </q-item>
              <q-item v-if="!panelExpenses.length"><q-item-section class="lobo-muted">Sin gastos</q-item-section></q-item>
            </q-list>
          </StateView>
        </q-card-section>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useQuasar } from 'quasar'
import { api, apiErrorMessage, fmtDate, fmtNum } from 'src/services/api'
import { useAuthStore } from 'stores/auth'
import type { Vehicle } from 'src/types/api'
import StateView from 'components/StateView.vue'
import FuelBar from 'components/FuelBar.vue'

interface FuelLog { id: number; type: string; litersDelta: number; litersBefore: number; litersAfter: number; distanceKm: number | null; note: string | null; createdAt: string }
interface PanelExpense { id: number; expenseType: string; amount: number; currency: string; expenseDate: string; notes: string | null }

const auth = useAuthStore()
const $q = useQuasar()
const loading = ref(false)
const busy = ref(false)
const error = ref<string | null>(null)
const dialogError = ref<string | null>(null)
const stats = ref<{ totalVehicles: number; outOfService: number; vehicles: Vehicle[] } | null>(null)
const vehicles = computed(() => stats.value?.vehicles ?? [])

const statusOptions = [
  { label: 'Activo', value: 'active' },
  { label: 'En viaje', value: 'en_viaje' },
  { label: 'Fuera de servicio', value: 'out_of_service' },
]
const expenseOptions = [
  { label: 'Gasolina', value: 'gasolina' },
  { label: 'Pieza / repuesto', value: 'pieza' },
  { label: 'Avería / reparación', value: 'averia' },
]
function statusLabel(s?: string) { return statusOptions.find((o) => o.value === s)?.label ?? s ?? '—' }
function expenseLabel(s: string) { return expenseOptions.find((o) => o.value === s)?.label ?? s }
function fuelLogLabel(s: string) {
  return ({ refill: 'Recarga', consumption: 'Consumo por entrega', calibration: 'Calibración', initial: 'Nivel inicial' })[s] ?? s
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const { data } = await api.get('/fleet/stats')
    stats.value = data
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

// Vehículo
const vehicleOpen = ref(false)
const editing = ref<Vehicle | null>(null)
const vehicleForm = reactive({ code: '', name: '', operationalStatus: 'active', odometerKm: null as number | null, tankCapacityLiters: null as number | null, currentFuelLiters: null as number | null, avgConsumptionKmPerLiter: null as number | null })
function openVehicle(v: Vehicle | null) {
  editing.value = v
  dialogError.value = null
  Object.assign(vehicleForm, {
    code: v?.code ?? '', name: v?.name ?? '', operationalStatus: v?.operationalStatus ?? 'active',
    odometerKm: v?.odometerKm ?? null, tankCapacityLiters: v?.tankCapacityLiters ?? null,
    currentFuelLiters: v?.currentFuelLiters ?? null, avgConsumptionKmPerLiter: v?.avgConsumptionKmPerLiter ?? null,
  })
  vehicleOpen.value = true
}
async function saveVehicle() {
  busy.value = true
  dialogError.value = null
  try {
    const payload = {
      name: vehicleForm.name.trim(),
      operationalStatus: vehicleForm.operationalStatus,
      odometerKm: vehicleForm.odometerKm ?? undefined,
      tankCapacityLiters: vehicleForm.tankCapacityLiters ?? undefined,
      currentFuelLiters: vehicleForm.currentFuelLiters ?? undefined,
      avgConsumptionKmPerLiter: vehicleForm.avgConsumptionKmPerLiter ?? undefined,
    }
    if (editing.value) await api.patch(`/fleet/vehicles/${editing.value.id}`, payload)
    else await api.post('/fleet/vehicles', { code: vehicleForm.code.trim(), ...payload })
    vehicleOpen.value = false
    $q.notify({ type: 'positive', message: 'Vehículo guardado' })
    await load()
  } catch (e) {
    dialogError.value = apiErrorMessage(e)
  } finally {
    busy.value = false
  }
}

// Gasto / calibración / panel
const selectedVehicle = ref<Vehicle | null>(null)
const expenseOpen = ref(false)
const expenseForm = reactive({ expenseType: 'gasolina', amount: null as number | null, currency: 'USD', litersAdded: null as number | null, pricePerLiter: null as number | null, fullTankReset: false, notes: '' })
function openExpense(v: Vehicle) {
  selectedVehicle.value = v
  dialogError.value = null
  Object.assign(expenseForm, { expenseType: 'gasolina', amount: null, currency: 'USD', litersAdded: null, pricePerLiter: null, fullTankReset: false, notes: '' })
  expenseOpen.value = true
}
async function saveExpense() {
  if (!selectedVehicle.value || !expenseForm.amount) { dialogError.value = 'Ingresa el monto.'; return }
  busy.value = true
  dialogError.value = null
  try {
    const { data } = await api.post('/fleet/expenses', {
      vehicleId: selectedVehicle.value.id,
      expenseType: expenseForm.expenseType,
      amount: Number(expenseForm.amount),
      currency: expenseForm.currency || undefined,
      litersAdded: expenseForm.expenseType === 'gasolina' ? (expenseForm.litersAdded ?? undefined) : undefined,
      pricePerLiter: expenseForm.expenseType === 'gasolina' ? (expenseForm.pricePerLiter ?? undefined) : undefined,
      fullTankReset: expenseForm.expenseType === 'gasolina' ? expenseForm.fullTankReset : undefined,
      notes: expenseForm.notes.trim() || undefined,
    })
    expenseOpen.value = false
    $q.notify({ type: 'positive', message: data.fuel ? `Registrado · tanque al ${data.fuel.fuelPercent ?? '—'}%` : 'Gasto registrado' })
    await load()
  } catch (e) {
    dialogError.value = apiErrorMessage(e)
  } finally {
    busy.value = false
  }
}

const calibrationOpen = ref(false)
const calibrationForm = reactive({ fuelPercent: null as number | null, note: '' })
function openCalibration(v: Vehicle) {
  selectedVehicle.value = v
  dialogError.value = null
  Object.assign(calibrationForm, { fuelPercent: v.fuelPercent ?? null, note: '' })
  calibrationOpen.value = true
}
async function saveCalibration() {
  if (!selectedVehicle.value || calibrationForm.fuelPercent == null) { dialogError.value = 'Ingresa el nivel real.'; return }
  busy.value = true
  dialogError.value = null
  try {
    await api.post(`/fleet/vehicles/${selectedVehicle.value.id}/fuel-calibration`, {
      fuelPercent: Number(calibrationForm.fuelPercent),
      note: calibrationForm.note.trim() || undefined,
    })
    calibrationOpen.value = false
    $q.notify({ type: 'positive', message: 'Combustible calibrado' })
    await load()
  } catch (e) {
    dialogError.value = apiErrorMessage(e)
  } finally {
    busy.value = false
  }
}

const panelOpen = ref(false)
const panelLoading = ref(false)
const panelError = ref<string | null>(null)
const fuelLogs = ref<FuelLog[]>([])
const panelExpenses = ref<PanelExpense[]>([])
async function openPanel(v: Vehicle) {
  selectedVehicle.value = v
  panelOpen.value = true
  panelLoading.value = true
  panelError.value = null
  try {
    const [logs, panel] = await Promise.all([
      api.get(`/fleet/vehicles/${v.id}/fuel-logs`, { params: { limit: 50 } }),
      api.get(`/fleet/vehicles/${v.id}/panel`),
    ])
    fuelLogs.value = logs.data.logs ?? []
    panelExpenses.value = (panel.data.expensesByMonth ?? []).flatMap((m: { items: PanelExpense[] }) => m.items).slice(0, 30)
  } catch (e) {
    panelError.value = apiErrorMessage(e)
  } finally {
    panelLoading.value = false
  }
}

onMounted(load)
</script>
