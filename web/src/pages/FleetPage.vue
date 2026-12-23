<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
      <div class="fleet-page-head">
        <div>
          <h1 class="fleet-page-title">Vehículos<span class="fleet-page-title-dot">.</span></h1>
          <p class="fleet-page-sub">
            {{ stats?.totalVehicles ?? 0 }} máquinas · {{ stats?.outOfService ?? 0 }} fuera de servicio
          </p>
        </div>
        <div class="fleet-head-actions">
          <button type="button" class="fleet-btn-refresh" :disabled="loading" @click="load">
            <q-icon name="refresh" /> Actualizar
          </button>
          <button v-if="auth.isAdmin" type="button" class="fleet-btn-new" @click="openVehicle(null)">
            <q-icon name="add" /> Nuevo vehículo
          </button>
        </div>
      </div>

      <StateView :loading="loading" :error="error" :empty="!vehicles.length" empty-text="No hay vehículos registrados" @retry="load">
        <!-- Carrusel de unidades -->
        <div class="fleet-carousel-rail">
          <div class="fleet-vehicle-strip" role="listbox" aria-label="Vehículos">
            <div
              v-for="(v, i) in vehicles"
              :key="v.id"
              class="fleet-vcard fleet-vcard--btn"
              :class="[`fleet-vcard--${i % 4}`, { 'fleet-vcard--selected': panelVehicle?.id === v.id }]"
              role="option"
              tabindex="0"
              :aria-selected="panelVehicle?.id === v.id"
              :style="{ animationDelay: `${0.04 + i * 0.06}s` }"
              @click="panelVehicleId = v.id"
              @keydown.enter="panelVehicleId = v.id"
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
                <FuelBar
                  v-if="v.fuelPercent != null"
                  class="q-mt-sm"
                  :percent="v.fuelPercent"
                  :current="v.currentFuelLiters"
                  :capacity="v.tankCapacityLiters"
                  :low="v.lowFuel"
                />
                <div v-else class="fleet-fuel-muted q-mt-sm">Sin datos de combustible</div>
              </span>
            </div>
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
            <FuelBar
              class="q-my-md"
              :percent="panelVehicle.fuelPercent"
              :current="panelVehicle.currentFuelLiters"
              :capacity="panelVehicle.tankCapacityLiters"
              :low="panelVehicle.lowFuel"
            />
            <div class="row q-gutter-sm">
              <button type="button" class="owc__btn owc__btn--take" @click="openExpense(panelVehicle)">
                <q-icon name="receipt_long" /> Gasto / recarga
              </button>
              <button v-if="auth.isManager && panelVehicle.fuelPercent != null" type="button" class="owc__btn" @click="openCalibration(panelVehicle)">
                <q-icon name="tune" /> Calibrar %
              </button>
              <button type="button" class="owc__btn" @click="openPanel(panelVehicle)">
                <q-icon name="history" /> Historial
              </button>
              <button v-if="auth.isManager" type="button" class="owc__btn" @click="openVehicle(panelVehicle)">
                <q-icon name="edit" /> Editar
              </button>
            </div>
          </section>

          <section class="fleet-glass-panel">
            <h2 class="fleet-section-title">Gastos de la unidad<span class="fleet-page-title-dot">.</span></h2>
            <div v-if="panelVehicle.expenses" class="fleet-kpi-row q-mt-md">
              <span class="fleet-kpi-chip"><strong>{{ fmtCurrency(panelVehicle.expenses.overall) }}</strong> total</span>
              <span class="fleet-kpi-chip"><strong>{{ fmtCurrency(panelVehicle.expenses.fuel) }}</strong> gasolina</span>
              <span class="fleet-kpi-chip"><strong>{{ fmtCurrency(panelVehicle.expenses.parts) }}</strong> piezas</span>
              <span class="fleet-kpi-chip"><strong>{{ fmtCurrency(panelVehicle.expenses.breakdown) }}</strong> averías</span>
            </div>
            <p v-else class="lobo-muted">Sin gastos registrados para esta unidad.</p>
            <p class="lobo-muted text-caption">
              El historial completo de movimientos de combustible y gastos recientes está en «Historial».
            </p>
          </section>
        </div>
      </StateView>

      <!-- Nuevo / Editar vehículo -->
      <q-dialog v-model="vehicleOpen" persistent>
        <q-card class="fleet-modal-panel" style="width: 540px; max-width: 94vw">
          <q-card-section>
            <div class="fleet-modal-title">
              {{ editing ? 'Editar vehículo' : 'Nuevo vehículo' }}<span class="fleet-modal-title-dot">.</span>
            </div>
          </q-card-section>
          <q-card-section>
            <q-form @submit.prevent="saveVehicle" class="q-gutter-md">
              <div class="row q-col-gutter-sm">
                <div class="col-6">
                  <q-input v-model="vehicleForm.code" label="Código *" outlined dense hide-bottom-space :disable="!!editing" />
                </div>
                <div class="col-6">
                  <q-input v-model="vehicleForm.name" label="Nombre *" outlined dense hide-bottom-space />
                </div>
                <div class="col-6">
                  <q-select
                    v-model="vehicleForm.operationalStatus"
                    label="Estado"
                    outlined
                    dense
                    hide-bottom-space
                    :options="statusOptions"
                    emit-value
                    map-options
                  />
                </div>
                <div class="col-6">
                  <q-input v-model.number="vehicleForm.odometerKm" label="Odómetro (km)" type="number" min="0" outlined dense hide-bottom-space />
                </div>
              </div>

              <div class="row q-col-gutter-sm">
                <div class="col-12 col-sm-6">
                  <q-input v-model.number="vehicleForm.tankCapacityLiters" label="Capacidad del tanque (L)" type="number" min="0" step="any" outlined dense hide-bottom-space />
                </div>
                <div class="col-12 col-sm-6">
                  <q-input v-model.number="vehicleForm.currentFuelLiters" label="Combustible actual (L)" type="number" min="0" step="any" outlined dense hide-bottom-space />
                </div>
                <div class="col-12 col-sm-6">
                  <q-input v-model.number="vehicleForm.avgConsumptionKmPerLiter" label="Rendimiento (km/L)" type="number" min="0" step="any" outlined dense hide-bottom-space />
                </div>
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
          <q-card-section>
            <div class="fleet-modal-title">
              Gasto / recarga — {{ selectedVehicle?.code }}<span class="fleet-modal-title-dot">.</span>
            </div>
          </q-card-section>
          <q-card-section>
            <q-form @submit.prevent="saveExpense" class="q-gutter-md">
              <q-select v-model="expenseForm.expenseType" label="Tipo" outlined dense hide-bottom-space :options="expenseOptions" emit-value map-options />
              <div class="row q-col-gutter-sm">
                <div class="col-6">
                  <q-input v-model.number="expenseForm.amount" label="Monto *" type="number" min="0" step="any" outlined dense hide-bottom-space />
                </div>
                <div class="col-6">
                  <q-input v-model="expenseForm.currency" label="Moneda" outlined dense hide-bottom-space />
                </div>
              </div>
              <template v-if="expenseForm.expenseType === 'gasolina'">
                <div class="row q-col-gutter-sm">
                  <div class="col-6">
                    <q-input v-model.number="expenseForm.litersAdded" label="Litros agregados" type="number" min="0" step="any" outlined dense hide-bottom-space />
                  </div>
                  <div class="col-6">
                    <q-input v-model.number="expenseForm.pricePerLiter" label="O precio por litro" type="number" min="0" step="any" outlined dense hide-bottom-space />
                  </div>
                </div>
                <q-toggle v-model="expenseForm.fullTankReset" label="Tanque lleno (calibrar al 100%)" />
                <div class="lobo-muted text-caption">Sin litros, precio ni tanque lleno, el nivel no se mueve.</div>
              </template>
              <q-input v-model="expenseForm.notes" label="Notas" outlined dense hide-bottom-space autogrow />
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
          <q-card-section>
            <div class="fleet-modal-title">
              Calibrar combustible — {{ selectedVehicle?.code }}<span class="fleet-modal-title-dot">.</span>
            </div>
          </q-card-section>
          <q-card-section>
            <q-form @submit.prevent="saveCalibration" class="q-gutter-md">
              <q-input v-model.number="calibrationForm.fuelPercent" label="Nivel real (%)" type="number" min="0" max="100" outlined dense hide-bottom-space />
              <q-input v-model="calibrationForm.note" label="Nota" outlined dense hide-bottom-space />
              <div v-if="dialogError" class="lobo-banner lobo-banner--error">{{ dialogError }}</div>
              <div class="row justify-end q-gutter-sm">
                <q-btn flat label="Cancelar" v-close-popup />
                <q-btn type="submit" color="primary" label="Calibrar" :loading="busy" />
              </div>
            </q-form>
          </q-card-section>
        </q-card>
      </q-dialog>

      <!-- Historial de combustible y gastos -->
      <q-dialog v-model="panelOpen">
        <q-card class="fleet-modal-panel vh">
          <!-- Cabecera -->
          <header class="vh__head">
            <div class="vh__head-icon"><q-icon name="history" size="22px" /></div>
            <div class="vh__head-text">
              <div class="vh__title">
                <span class="vh__code">{{ selectedVehicle?.code }}</span>
                <span class="vh__dot">·</span>
                <span class="vh__name">{{ selectedVehicle?.name }}</span>
              </div>
              <div class="vh__sub">Historial de combustible y gastos</div>
            </div>
            <span
              v-if="selectedVehicle"
              class="fleet-vcard-pill vh__status"
              :class="selectedVehicle.operationalStatus === 'en_viaje' ? 'fleet-vcard-pill--trip' : selectedVehicle.operationalStatus === 'out_of_service' ? 'fleet-vcard-pill--off' : 'fleet-vcard-pill--active'"
            >
              {{ statusLabel(selectedVehicle.operationalStatus) }}
            </span>
            <q-btn flat round dense icon="close" color="grey-4" aria-label="Cerrar" v-close-popup />
          </header>

          <StateView :loading="panelLoading" :error="panelError" @retry="selectedVehicle && openPanel(selectedVehicle)">
            <!-- KPIs resumen -->
            <div class="vh__kpis">
              <div class="vh__kpi">
                <div class="vh__kpi-label">Nivel actual</div>
                <div class="vh__kpi-value">
                  <template v-if="selectedVehicle?.fuelPercent != null">
                    {{ selectedVehicle.fuelPercent }}%
                    <small>· {{ fmtNum(selectedVehicle.currentFuelLiters) }}/{{ fmtNum(selectedVehicle.tankCapacityLiters) }} L</small>
                  </template>
                  <template v-else><small class="vh__muted">Sin datos</small></template>
                </div>
                <FuelBar
                  v-if="selectedVehicle?.fuelPercent != null"
                  class="vh__kpi-bar"
                  :percent="selectedVehicle.fuelPercent"
                  :current="selectedVehicle.currentFuelLiters"
                  :capacity="selectedVehicle.tankCapacityLiters"
                  :low="selectedVehicle.lowFuel"
                />
              </div>
              <div class="vh__kpi">
                <div class="vh__kpi-label">Total recargado</div>
                <div class="vh__kpi-value vh__pos">+{{ fmtNum(totalRefilled) }} L</div>
                <div class="vh__kpi-meta">{{ refillCount }} recarga{{ refillCount === 1 ? '' : 's' }}</div>
              </div>
              <div class="vh__kpi">
                <div class="vh__kpi-label">Total consumido</div>
                <div class="vh__kpi-value vh__neg">-{{ fmtNum(totalConsumed) }} L</div>
                <div class="vh__kpi-meta">{{ consumptionCount }} entrega{{ consumptionCount === 1 ? '' : 's' }}</div>
              </div>
              <div class="vh__kpi">
                <div class="vh__kpi-label">Total gastos</div>
                <div class="vh__kpi-value">{{ fmtCurrency(totalExpenses) }}</div>
                <div class="vh__kpi-meta">{{ panelExpenses.length }} registro{{ panelExpenses.length === 1 ? '' : 's' }}</div>
              </div>
            </div>

            <!-- Pestañas -->
            <div class="vh__tabs" role="tablist">
              <button
                type="button"
                role="tab"
                class="vh__tab"
                :class="{ 'is-active': historyTab === 'fuel' }"
                :aria-selected="historyTab === 'fuel'"
                @click="historyTab = 'fuel'"
              >
                <q-icon name="local_gas_station" size="16px" /> Combustible <span class="vh__tab-count">{{ fuelLogs.length }}</span>
              </button>
              <button
                type="button"
                role="tab"
                class="vh__tab"
                :class="{ 'is-active': historyTab === 'expenses' }"
                :aria-selected="historyTab === 'expenses'"
                @click="historyTab = 'expenses'"
              >
                <q-icon name="receipt_long" size="16px" /> Gastos <span class="vh__tab-count">{{ panelExpenses.length }}</span>
              </button>
            </div>

            <!-- Listas -->
            <div class="vh__list">
              <template v-if="historyTab === 'fuel'">
                <article v-for="log in fuelRows" :key="log.id" class="vh__row">
                  <div class="vh__row-top">
                    <div class="vh__row-left">
                      <span class="vh__pill" :class="`vh__pill--${log.type}`">{{ fuelLogLabel(log.type) }}</span>
                      <span class="vh__delta" :class="log.litersDelta > 0 ? 'vh__pos' : log.litersDelta < 0 ? 'vh__neg' : ''">
                        {{ log.litersDelta > 0 ? '+' : log.litersDelta < 0 ? '-' : '' }}{{ fmtNum(Math.abs(log.litersDelta)) }} L
                      </span>
                    </div>
                    <time class="vh__date">{{ fmtDate(log.createdAt) }}</time>
                  </div>
                  <div class="vh__row-chips">
                    <span class="vh__chip vh__chip--level">
                      {{ fmtNum(log.litersBefore) }} L <q-icon name="arrow_forward" size="12px" /> {{ fmtNum(log.litersAfter) }} L
                    </span>
                    <span v-if="log.distanceKm" class="vh__chip">
                      <q-icon name="route" size="12px" /> {{ fmtNum(log.distanceKm) }} km
                    </span>
                    <router-link
                      v-if="log.orderCode"
                      class="vh__chip vh__chip--order"
                      :to="{ name: 'order-detail', params: { numeroDocumento: log.orderCode } }"
                      @click="panelOpen = false"
                    >
                      <q-icon name="receipt" size="12px" /> {{ log.orderCode }}
                    </router-link>
                    <span v-if="log.cleanNote" class="vh__note">{{ log.cleanNote }}</span>
                  </div>
                </article>
                <div v-if="!fuelLogs.length" class="vh__empty">
                  <q-icon name="local_gas_station" size="28px" />
                  <span>Sin movimientos de combustible registrados</span>
                </div>
              </template>

              <template v-else>
                <article v-for="exp in panelExpenses" :key="exp.id" class="vh__row">
                  <div class="vh__row-top">
                    <div class="vh__row-left">
                      <span class="vh__pill" :class="`vh__pill--exp-${exp.expenseType}`">{{ expenseLabel(exp.expenseType) }}</span>
                      <span class="vh__delta">{{ fmtCurrency(exp.amount) }}</span>
                    </div>
                    <time class="vh__date">{{ fmtDate(exp.expenseDate) }}</time>
                  </div>
                  <div v-if="exp.notes" class="vh__row-chips">
                    <span class="vh__note">{{ exp.notes }}</span>
                  </div>
                </article>
                <div v-if="!panelExpenses.length" class="vh__empty">
                  <q-icon name="receipt_long" size="28px" />
                  <span>Sin gastos registrados para esta unidad</span>
                </div>
              </template>
            </div>
          </StateView>
        </q-card>
      </q-dialog>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { api, apiErrorMessage, fmtCurrency, fmtDate, fmtNum } from 'src/services/api'
import { useAuthStore } from 'stores/auth'
import type { Vehicle } from 'src/types/api'
import StateView from 'components/StateView.vue'
import FuelBar from 'components/FuelBar.vue'

interface FuelLog {
  id: number
  type: string
  litersDelta: number
  litersBefore: number
  litersAfter: number
  distanceKm: number | null
  orderId?: number | null
  note: string | null
  createdAt: string
}
interface PanelExpense {
  id: number
  expenseType: string
  amount: number
  currency: string
  expenseDate: string
  notes: string | null
}

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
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
function statusLabel(s?: string) {
  return statusOptions.find((o) => o.value === s)?.label ?? s ?? '—'
}
function expenseLabel(s: string) {
  const map: Record<string, string> = {
    gasolina: 'Gasolina',
    fuel: 'Gasolina',
    pieza: 'Repuesto',
    parts: 'Repuesto',
    averia: 'Reparación',
    breakdown: 'Reparación',
    mantenimiento: 'Mantenimiento',
    maintenance: 'Mantenimiento',
    otro: 'Otro',
    other: 'Otro',
  }
  return map[s] ?? expenseOptions.find((o) => o.value === s)?.label ?? s
}
function fuelLogLabel(s: string) {
  return (
    ({ refill: 'Recarga', consumption: 'Consumo', calibration: 'Calibración', initial: 'Inicial' } as Record<string, string>)[s] ??
    s
  )
}

function handleConfigureVehicleQuery() {
  const raw = route.query.configureVehicle
  if (!raw || !vehicles.value.length) return
  const targetId = Number(raw)
  const found = vehicles.value.find((v) => v.id === targetId)
  if (found) {
    panelVehicleId.value = found.id
    if (auth.isManager) openVehicle(found)
    void router.replace({ name: 'fleet', query: {} })
  }
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const { data } = await api.get('/fleet/stats')
    stats.value = data
    handleConfigureVehicleQuery()
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

watch(
  () => route.query.configureVehicle,
  () => handleConfigureVehicleQuery(),
)

// Vehículo
const vehicleOpen = ref(false)
const editing = ref<Vehicle | null>(null)
const vehicleForm = reactive({
  code: '',
  name: '',
  operationalStatus: 'active',
  odometerKm: null as number | null,
  tankCapacityLiters: null as number | null,
  currentFuelLiters: null as number | null,
  avgConsumptionKmPerLiter: null as number | null,
})
function openVehicle(v: Vehicle | null) {
  editing.value = v
  dialogError.value = null
  Object.assign(vehicleForm, {
    code: v?.code ?? '',
    name: v?.name ?? '',
    operationalStatus: v?.operationalStatus ?? 'active',
    odometerKm: v?.odometerKm ?? null,
    tankCapacityLiters: v?.tankCapacityLiters ?? null,
    currentFuelLiters: v?.currentFuelLiters ?? null,
    avgConsumptionKmPerLiter: v?.avgConsumptionKmPerLiter ?? null,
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
const expenseForm = reactive({
  expenseType: 'gasolina',
  amount: null as number | null,
  currency: 'USD',
  litersAdded: null as number | null,
  pricePerLiter: null as number | null,
  fullTankReset: false,
  notes: '',
})
function openExpense(v: Vehicle) {
  selectedVehicle.value = v
  dialogError.value = null
  Object.assign(expenseForm, {
    expenseType: 'gasolina',
    amount: null,
    currency: 'USD',
    litersAdded: null,
    pricePerLiter: null,
    fullTankReset: false,
    notes: '',
  })
  expenseOpen.value = true
}
async function saveExpense() {
  if (!selectedVehicle.value || !expenseForm.amount) {
    dialogError.value = 'Ingresa el monto.'
    return
  }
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
    $q.notify({
      type: 'positive',
      message: data.fuel ? `Registrado · tanque al ${data.fuel.fuelPercent ?? '—'}%` : 'Gasto registrado',
    })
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
  if (!selectedVehicle.value || calibrationForm.fuelPercent == null) {
    dialogError.value = 'Ingresa el nivel real.'
    return
  }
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
const historyTab = ref<'fuel' | 'expenses'>('fuel')

/** Código de pedido dentro de notas técnicas: "Consumo delivery MAN-...: 3.3 km (gps) / 30 km/L = 0.1 L" */
const ORDER_CODE_RE = /\b([A-Z]{2,5}-[A-Z0-9][A-Z0-9-]{2,})\b/

function parseFuelNote(log: FuelLog): { orderCode: string | null; cleanNote: string | null } {
  const note = (log.note ?? '').trim()
  if (!note) return { orderCode: null, cleanNote: null }
  const m = note.match(ORDER_CODE_RE)
  const orderCode: string | null = m?.[1] ?? null
  // Notas técnicas generadas por el sistema: se ocultan (el dato ya está en chips).
  if (/^(consumo delivery|delivery)\b/i.test(note)) return { orderCode, cleanNote: null }
  if (/^nivel inicial al registrar/i.test(note)) return { orderCode, cleanNote: null }
  let clean = note
  if (orderCode) clean = clean.replace(orderCode, '').replace(/\s{2,}/g, ' ').replace(/^[\s:·-]+|[\s:·-]+$/g, '')
  return { orderCode, cleanNote: clean || null }
}

const fuelRows = computed(() => fuelLogs.value.map((log) => ({ ...log, ...parseFuelNote(log) })))
const totalRefilled = computed(() =>
  fuelLogs.value.filter((l) => l.litersDelta > 0 && l.type !== 'initial').reduce((s, l) => s + Number(l.litersDelta || 0), 0),
)
const refillCount = computed(() => fuelLogs.value.filter((l) => l.type === 'refill').length)
const totalConsumed = computed(() =>
  fuelLogs.value.filter((l) => l.litersDelta < 0).reduce((s, l) => s + Math.abs(Number(l.litersDelta || 0)), 0),
)
const consumptionCount = computed(() => fuelLogs.value.filter((l) => l.type === 'consumption').length)
const totalExpenses = computed(() => panelExpenses.value.reduce((s, e) => s + Number(e.amount || 0), 0))

async function openPanel(v: Vehicle) {
  selectedVehicle.value = v
  historyTab.value = 'fuel'
  panelOpen.value = true
  panelLoading.value = true
  panelError.value = null
  try {
    const [logs, panel] = await Promise.all([
      api.get(`/fleet/vehicles/${v.id}/fuel-logs`, { params: { limit: 50 } }),
      api.get(`/fleet/vehicles/${v.id}/panel`),
    ])
    fuelLogs.value = logs.data.logs ?? []
    panelExpenses.value = (panel.data.expensesByMonth ?? [])
      .flatMap((m: { items: PanelExpense[] }) => m.items)
      .slice(0, 30)
  } catch (e) {
    panelError.value = apiErrorMessage(e)
  } finally {
    panelLoading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
/* ---------- Historial del vehículo (modal rediseñado) ---------- */
.vh {
  width: 760px;
  max-width: 96vw;
  display: flex;
  flex-direction: column;
  max-height: 90vh;
  background: #14161d;
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 18px;
  overflow: hidden;
}
.vh__head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 18px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(255, 255, 255, 0.02);
}
.vh__head-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  color: #93c5fd;
  background: rgba(33, 150, 243, 0.16);
  border: 1px solid rgba(33, 150, 243, 0.35);
}
.vh__head-text {
  flex: 1 1 auto;
  min-width: 0;
}
.vh__title {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  font-size: 1.1rem;
  font-weight: 800;
  color: #f8fafc;
}
.vh__code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: nowrap;
}
.vh__dot { color: #64748b; }
.vh__name {
  font-weight: 600;
  color: #cbd5e1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.vh__sub {
  font-size: 0.76rem;
  color: #94a3b8;
  margin-top: 1px;
}
.vh__status {
  position: static !important;
  flex-shrink: 0;
}

.vh__kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding: 14px 18px 6px;
}
.vh__kpi {
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(148, 163, 184, 0.16);
  min-width: 0;
}
.vh__kpi-label {
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #94a3b8;
}
.vh__kpi-value {
  margin-top: 3px;
  font-size: 1.12rem;
  font-weight: 800;
  color: #f8fafc;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.vh__kpi-value small {
  font-size: 0.74rem;
  font-weight: 600;
  color: #94a3b8;
}
.vh__kpi-meta {
  margin-top: 2px;
  font-size: 0.72rem;
  color: #64748b;
}
.vh__kpi-bar { margin-top: 6px; }
.vh__kpi-bar :deep(.row) { display: none; }
.vh__muted { color: #64748b; }
.vh__pos { color: #4ade80 !important; }
.vh__neg { color: #fbbf24 !important; }

.vh__tabs {
  display: flex;
  gap: 6px;
  padding: 10px 18px 0;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
}
.vh__tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #94a3b8;
  font-size: 0.84rem;
  font-weight: 700;
  cursor: pointer;
  margin-bottom: -1px;
}
.vh__tab:hover { color: #e2e8f0; }
.vh__tab.is-active {
  color: #f8fafc;
  border-bottom-color: #2196f3;
}
.vh__tab-count {
  font-size: 0.7rem;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
  color: #cbd5e1;
}
.vh__tab.is-active .vh__tab-count {
  background: rgba(33, 150, 243, 0.25);
  color: #bfdbfe;
}

.vh__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 18px 18px;
  overflow: auto;
  max-height: 46vh;
  min-height: 140px;
}
.vh__row {
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(148, 163, 184, 0.14);
}
.vh__row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.vh__row-left {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.vh__pill {
  display: inline-flex;
  align-items: center;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: rgba(148, 163, 184, 0.12);
  color: #cbd5e1;
  white-space: nowrap;
}
.vh__pill--consumption { color: #fcd34d; border-color: rgba(251, 191, 36, 0.4); background: rgba(251, 191, 36, 0.12); }
.vh__pill--refill { color: #86efac; border-color: rgba(74, 222, 128, 0.4); background: rgba(74, 222, 128, 0.12); }
.vh__pill--initial { color: #93c5fd; border-color: rgba(33, 150, 243, 0.4); background: rgba(33, 150, 243, 0.12); }
.vh__pill--calibration { color: #c4b5fd; border-color: rgba(167, 139, 250, 0.45); background: rgba(167, 139, 250, 0.12); }
.vh__pill--exp-gasolina, .vh__pill--exp-fuel { color: #86efac; border-color: rgba(74, 222, 128, 0.4); background: rgba(74, 222, 128, 0.12); }
.vh__pill--exp-pieza, .vh__pill--exp-parts { color: #93c5fd; border-color: rgba(33, 150, 243, 0.4); background: rgba(33, 150, 243, 0.12); }
.vh__pill--exp-averia, .vh__pill--exp-breakdown { color: #fca5a5; border-color: rgba(248, 113, 113, 0.45); background: rgba(248, 113, 113, 0.12); }
.vh__pill--exp-mantenimiento, .vh__pill--exp-maintenance { color: #c4b5fd; border-color: rgba(167, 139, 250, 0.45); background: rgba(167, 139, 250, 0.12); }
.vh__delta {
  font-size: 0.98rem;
  font-weight: 800;
  color: #f8fafc;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.vh__date {
  font-size: 0.74rem;
  color: #94a3b8;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.vh__row-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}
.vh__chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.2);
  color: #cbd5e1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.vh__chip--level { color: #e2e8f0; }
.vh__chip--order {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: #c4b5fd;
  border-color: rgba(167, 139, 250, 0.35);
  text-decoration: none;
}
.vh__chip--order:hover { background: rgba(167, 139, 250, 0.16); }
.vh__note {
  font-size: 0.76rem;
  color: #94a3b8;
  min-width: 0;
  overflow-wrap: anywhere;
}
.vh__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 28px 12px;
  color: #64748b;
  font-size: 0.84rem;
  border: 1px dashed rgba(148, 163, 184, 0.22);
  border-radius: 12px;
}

@media (max-width: 599px) {
  .vh__head { padding: 12px; gap: 10px; }
  .vh__title { font-size: 0.98rem; flex-wrap: wrap; }
  .vh__status { display: none; }
  .vh__kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 12px 12px 4px; gap: 8px; }
  .vh__tabs { padding: 8px 12px 0; }
  .vh__list { padding: 10px 12px 14px; max-height: 50vh; }
  .vh__row-top { flex-wrap: wrap; }
}

.fleet-fuel-muted {
  color: #64748b;
  font-size: 0.72rem;
  font-weight: 500;
}
</style>
