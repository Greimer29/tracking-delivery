<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner">
      <div class="fleet-page-head">
        <div>
          <h1 class="fleet-page-title">Mi turno<span class="fleet-page-title-dot">.</span></h1>
          <p class="fleet-page-sub">Necesitas un turno abierto con vehículo para reclamar pedidos.</p>
        </div>
      </div>
      <StateView :loading="loading" :error="error" @retry="load">
        <section v-if="shift" class="dsm-panel" style="width: 100%">
          <div class="row items-center q-gutter-sm">
            <q-icon name="schedule" color="positive" size="28px" />
            <div>
              <h2 class="dsm-title" style="margin: 0">Turno activo</h2>
              <div class="dsm-desc" style="margin: 0">
                Desde {{ fmtDate(shift.startedAt) }} ·
                <span class="dsm-unit-code">{{ shift.vehicle?.code }}</span>
                {{ shift.vehicle?.name }} ({{ statusLabel(shift.vehicle?.operationalStatus) }})
              </div>
            </div>
            <q-space />
            <button type="button" class="dsm-btn-secondary" :disabled="busy" @click="endShift">
              <q-icon name="stop_circle" /> Cerrar turno
            </button>
          </div>
          <FuelBar v-if="shift.vehicle" class="q-mt-md" :percent="shift.vehicle.fuelPercent"
            :current="shift.vehicle.currentFuelLiters" :capacity="shift.vehicle.tankCapacityLiters" :low="shift.vehicle.lowFuel" />
          <div v-if="shift.vehicle?.lowFuel" class="lobo-banner lobo-banner--error q-mt-md">
            Combustible bajo: registra una recarga en Vehículos antes de salir.
          </div>
        </section>

        <section v-else class="dsm-panel" style="width: 100%">
          <h2 class="dsm-title">Abrir turno<span class="fleet-page-title-dot">.</span></h2>
          <p class="dsm-desc">Selecciona la unidad con la que vas a repartir. Revisa el nivel de combustible antes de salir.</p>
          <StateView :empty="!vehicles.length" empty-text="No hay vehículos disponibles">
            <div class="dsm-list" role="radiogroup" aria-label="Vehículo del turno">
              <button
                v-for="v in vehicles"
                :key="v.id"
                type="button"
                class="dsm-unit"
                :class="{ 'dsm-unit--selected': selected === v.id }"
                :disabled="v.operationalStatus === 'out_of_service'"
                role="radio"
                :aria-checked="selected === v.id"
                @click="selected = v.id"
              >
                <span class="dsm-unit-img">
                  <img v-if="v.imageUrl" :src="v.imageUrl" alt="" />
                  <q-icon v-else name="directions_car" size="26px" />
                </span>
                <span class="col" style="min-width: 0">
                  <span class="dsm-unit-code">{{ v.code }}</span>
                  <span class="dsm-unit-name" style="display: block">{{ v.name }} · {{ statusLabel(v.operationalStatus) }}</span>
                  <FuelBar :percent="v.fuelPercent" :current="v.currentFuelLiters" :capacity="v.tankCapacityLiters" :low="v.lowFuel" />
                </span>
                <q-icon v-if="selected === v.id" name="check_circle" color="accent" size="24px" />
              </button>
            </div>
          </StateView>
          <div class="row justify-end q-mt-md">
            <button type="button" class="dsm-btn-primary" :disabled="!selected || busy" @click="startShift">
              <q-icon name="play_circle" /> {{ busy ? 'Abriendo…' : 'Abrir turno' }}
            </button>
          </div>
        </section>
      </StateView>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { api, apiErrorMessage, fmtDate } from 'src/services/api'
import type { Shift, Vehicle } from 'src/types/api'
import { driverLocationService } from 'src/services/driverLocationService'
import StateView from 'components/StateView.vue'
import FuelBar from 'components/FuelBar.vue'

const $q = useQuasar()
const loading = ref(false)
const busy = ref(false)
const error = ref<string | null>(null)
const shift = ref<Shift | null>(null)
const vehicles = ref<Vehicle[]>([])
const selected = ref<number | null>(null)

function statusLabel(s?: string) {
  return ({ active: 'Activo', en_viaje: 'En viaje', out_of_service: 'Fuera de servicio' })[s ?? ''] ?? s ?? '—'
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const [current, stats] = await Promise.all([
      api.get('/fleet/shifts/current'),
      api.get('/fleet/stats'),
    ])
    shift.value = current.data.shift ?? null
    vehicles.value = stats.data.vehicles ?? []
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function startShift() {
  if (!selected.value) return
  busy.value = true
  try {
    await api.post('/fleet/shifts/start', { vehicleId: selected.value })
    $q.notify({ type: 'positive', message: 'Turno abierto' })
    await load()
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    busy.value = false
  }
}

async function endShift() {
  busy.value = true
  try {
    await api.post('/fleet/shifts/end')
    await driverLocationService.stop()
    $q.notify({ type: 'positive', message: 'Turno cerrado' })
    await load()
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>
