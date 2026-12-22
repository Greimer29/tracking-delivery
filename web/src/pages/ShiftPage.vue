<template>
  <q-page padding>
    <div class="text-h5 lobo-title q-mb-md">Mi turno</div>
    <StateView :loading="loading" :error="error" @retry="load">
      <q-card v-if="shift" class="lobo-card q-pa-md q-mb-md">
        <div class="row items-center q-gutter-sm">
          <q-icon name="schedule" color="positive" size="28px" />
          <div>
            <div class="lobo-title">Turno activo desde {{ fmtDate(shift.startedAt) }}</div>
            <div class="lobo-muted">
              {{ shift.vehicle?.code }} · {{ shift.vehicle?.name }} ({{ statusLabel(shift.vehicle?.operationalStatus) }})
            </div>
          </div>
          <q-space />
          <q-btn color="negative" outline icon="stop_circle" label="Cerrar turno" :loading="busy" @click="endShift" />
        </div>
        <FuelBar v-if="shift.vehicle" class="q-mt-md" :percent="shift.vehicle.fuelPercent"
          :current="shift.vehicle.currentFuelLiters" :capacity="shift.vehicle.tankCapacityLiters" :low="shift.vehicle.lowFuel" />
        <q-banner v-if="shift.vehicle?.lowFuel" class="bg-red-1 text-negative q-mt-md" rounded>
          Combustible bajo: registra una recarga en Flota antes de salir.
        </q-banner>
      </q-card>

      <q-card v-else class="lobo-card q-pa-md">
        <div class="text-subtitle1 lobo-title q-mb-sm">Abrir turno</div>
        <div class="lobo-muted text-caption q-mb-md">
          Necesitas un turno abierto con vehículo para reclamar pedidos.
        </div>
        <StateView :empty="!vehicles.length" empty-text="No hay vehículos disponibles">
          <q-list separator>
            <q-item v-for="v in vehicles" :key="v.id" clickable :disable="v.operationalStatus === 'out_of_service'"
              @click="selected = v.id">
              <q-item-section avatar>
                <q-radio v-model="selected" :val="v.id" :disable="v.operationalStatus === 'out_of_service'" />
              </q-item-section>
              <q-item-section>
                <q-item-label>{{ v.code }} · {{ v.name }}</q-item-label>
                <q-item-label caption>{{ statusLabel(v.operationalStatus) }}</q-item-label>
                <FuelBar :percent="v.fuelPercent" :current="v.currentFuelLiters" :capacity="v.tankCapacityLiters" :low="v.lowFuel" />
              </q-item-section>
            </q-item>
          </q-list>
        </StateView>
        <q-btn color="primary" icon="play_circle" label="Abrir turno" class="q-mt-md" :disable="!selected"
          :loading="busy" @click="startShift" />
      </q-card>
    </StateView>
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
