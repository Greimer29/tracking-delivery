<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
      <div class="fleet-page-head">
        <div>
          <h1 class="fleet-page-title">Flota y combustible<span class="fleet-page-title-dot">.</span></h1>
          <p class="fleet-page-sub">
            {{ stats?.totalVehicles ?? 0 }} máquinas · {{ stats?.outOfService ?? 0 }} fuera de servicio
          </p>
        </div>
        <div class="fleet-head-actions">
          <button type="button" class="fleet-btn-refresh" :disabled="loading" @click="load">
            <q-icon name="refresh" /> Actualizar
          </button>
          <button v-if="auth.isAdmin" type="button" class="fleet-btn-new" @click="openVehicle(null)">
            <q-icon name="add" /> Vehículo
          </button>
        </div>
      </div>

      <StateView :loading="loading" :error="error" :empty="!vehicles.length" empty-text="No hay vehículos registrados" @retry="load">
        <!-- Carrusel de unidades original -->
        <div class="fleet-carousel-rail">
          <div class="fleet-vehicle-strip" role="listbox" aria-label="Vehículos">
            <button
              v-for="(v, i) in vehicles"
              :key="v.id"
              type="button"
              class="fleet-vcard fleet-vcard--btn"
              :class="[`fleet-vcard--${i % 4}`, { 'fleet-vcard--selected': panelVehicle?.id === v.id }]"
              role="option"
              :aria-selected="panelVehicle?.id === v.id"
              :style="{ animationDelay: `${0.04 + i * 0.06}s` }"
              @click="panelVehicleId = v.id"
            >
              <span
                class="fleet-vcard-pill"
                :class="v.operationalStatus === 'en_viaje' ? 'fleet-vcard-pill--trip' : v.operationalStatus === 'out_of_service' ? 'fleet-vcard-pill--off' : 'fleet-vcard-pill--active'"
              >
                {{ statusLabel(v.operationalStatus) }}
              </span>
              <span class="fleet-vcard-image">
                <img v-if="v.imageUrl" :src="v.imageUrl" alt="" />
                <q-icon v-else name="directions_car" size="44px" />
              </span>
              <span class="fleet-vcard-body" style="display: block">
                <span class="fleet-vcard-code" style="display: block">{{ v.code }}</span>
                <span class="fleet-vcard-name">{{ v.name }}</span>
                <FuelBar class="q-mt-sm" :percent="v.fuelPercent" :current="v.currentFuelLiters"
                  :capacity="v.tankCapacityLiters" :low="v.lowFuel" />
              </span>
            </button>
          </div>
        </div>

        <!-- Paneles glass de la unidad seleccionada -->
        <div v-if="panelVehicle" class="fleet-panel-grid">
          <section class="fleet-glass-panel">
            <h2 class="fleet-section-title">
              {{ panelVehicle.code }} · {{ panelVehicle.name }}<span class="fleet-page-title-dot">.</span>
            </h2>
            <p class="lobo-muted text-caption">
              {{ statusLabel(panelVehicle.operationalStatus) }}
              <template v-if="panelVehicle.odometerKm != null"> · {{ fmtNum(panelVehicle.odometerKm, 0) }} km</template>
              <template v-if="panelVehicle.avgConsumptionKmPerLiter"> · {{ fmtNum(panelVehicle.avgConsumptionKmPerLiter) }} km/L</template>
            </p>
            <FuelBar class="q-my-md" :percent="panelVehicle.fuelPercent" :current="panelVehicle.currentFuelLiters"
              :capacity="panelVehicle.tankCapacityLiters" :low="panelVehicle.lowFuel" />
            <div v-if="panelVehicle.lowFuel" class="lobo-banner lobo-banner--error q-mb-md">
              Combustible bajo en esta unidad.
            </div>
            <div class="row q-gutter-sm">
              <button type="button" class="owc__btn owc__btn--take" @click="openExpense(panelVehicle)">
                <q-icon name="local_gas_station" /> Gasto / recarga
              </button>
              <button v-if="auth.isManager" type="button" class="owc__btn owc__btn--map" @click="openCalibration(panelVehicle)">
                <q-icon name="tune" /> Calibrar
              </button>
              <button type="button" class="owc__btn" @click="openPanel(panelVehicle)">
                <q-icon name="history" /> Historial
              </button>
              <button v-if="auth.isAdmin" type="button" class="owc__btn" @click="openVehicle(panelVehicle)">
                <q-icon name="edit" /> Editar
              </button>
            </div>
          </section>

          <section class="fleet-glass-panel">
            <h2 class="fleet-section-title">Gastos de la unidad<span class="fleet-page-title-dot">.</span></h2>
            <div v-if="panelVehicle.expenses" class="fleet-kpi-row q-mt-md">
              <span class="fleet-kpi-chip"><strong>{{ fmtNum(panelVehicle.expenses.overall, 2) }}</strong> total</span>
              <span class="fleet-kpi-chip"><strong>{{ fmtNum(panelVehicle.expenses.fuel, 2) }}</strong> gasolina</span>
              <span class="fleet-kpi-chip"><strong>{{ fmtNum(panelVehicle.expenses.parts, 2) }}</strong> piezas</span>
              <span class="fleet-kpi-chip"><strong>{{ fmtNum(panelVehicle.expenses.breakdown, 2) }}</strong> averías</span>
            </div>
            <p v-else class="lobo-muted">Sin gastos registrados para esta unidad.</p>
            <p class="lobo-muted text-caption">
              El historial completo de movimientos de combustible y gastos recientes está en «Historial».
            </p>
          </section>
        </div>
      </StateView>

    <!-- Vehículo -->
    <q-dialog v-model="vehicleOpen" persistent>
      <q-card class="fleet-modal-panel" style="width: 520px; max-width: 94vw">
        <q-card-section><div class="fleet-modal-title">{{ editing ? 'Editar vehículo' : 'Nuevo vehículo' }}<span class="fleet-modal-title-dot">.</span></div></q-card-section>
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
            <div v-if="dialogError" class="lobo-banner lobo-banner--error">{{ dialogError }}</div>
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
      <q-card class="fleet-modal-panel" style="width: 520px; max-width: 94vw">
        <q-card-section><div class="fleet-modal-title">Gasto / recarga — {{ selectedVehicle?.code }}<span class="fleet-modal-title-dot">.</span></div></q-card-section>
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
            <div v-if="dialogError" class="lobo-banner lobo-banner--error">{{ dialogError }}</div>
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
      <q-card class="fleet-modal-panel" style="width: 440px; max-width: 94vw">
        <q-card-section><div class="fleet-modal-title">Calibrar combustible — {{ selectedVehicle?.code }}<span class="fleet-modal-title-dot">.</span></div></q-card-section>
        <q-card-section>
          <q-form @submit.prevent="saveCalibration" class="q-gutter-md">
            <q-input v-model.number="calibrationForm.fuelPercent" label="Nivel real (%)" type="number" min="0" max="100" outlined dense />
            <q-input v-model="calibrationForm.note" label="Nota" outlined dense />
            <div v-if="dialogError" class="lobo-banner lobo-banner--error">{{ dialogError }}</div>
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
      <q-card class="fleet-modal-panel" style="width: 720px; max-width: 96vw">
        <q-card-section class="row items-center">
          <div class="fleet-modal-title">Historial — {{ selectedVehicle?.code }} {{ selectedVehicle?.name }}<span class="fleet-modal-title-dot">.</span></div>
          <q-space /><q-btn flat round dense icon="close" v-close-popup />
        </q-card-section>
        <q-card-section>
          <StateView :loading="panelLoading" :error="panelError" @retry="selectedVehicle && openPanel(selectedVehicle)">
            <h3 class="fleet-section-title">Movimientos de combustible</h3>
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
            <h3 class="fleet-section-title q-mt-md">Gastos recientes</h3>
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
    </div>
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
const panelVehicleId = ref<number | null>(null)
const panelVehicle = computed(
  () => vehicles.value.find((v) => v.id === panelVehicleId.value) ?? vehicles.value[0] ?? null,
)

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
