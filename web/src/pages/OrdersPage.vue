<template>
  <q-page padding>
    <div class="row items-center q-mb-md">
      <div>
        <div class="text-h5 lobo-title">Pedidos</div>
        <div class="lobo-muted text-caption">Standalone y ERP · actualiza para ver cambios</div>
      </div>
      <q-space />
      <q-btn flat round icon="refresh" :loading="loading" @click="load" aria-label="Actualizar" />
      <q-btn v-if="auth.isManager" color="primary" icon="add" label="Pedido manual" class="q-ml-sm"
        @click="manualOpen = true" />
    </div>

    <div class="row q-col-gutter-sm q-mb-md">
      <div v-for="card in cards" :key="card.label" class="col-6 col-sm-3">
        <q-card class="lobo-card q-pa-md text-center">
          <div class="text-h5 lobo-title">{{ card.value }}</div>
          <div class="lobo-muted text-caption">{{ card.label }}</div>
        </q-card>
      </div>
    </div>

    <div class="row q-col-gutter-sm q-mb-md items-center">
      <q-input v-model="search" label="Buscar por código o cliente" outlined dense clearable class="col-12 col-sm-5" debounce="200">
        <template #prepend><q-icon name="search" /></template>
      </q-input>
      <q-btn-toggle v-model="filter" class="col-12 col-sm-auto" no-caps toggle-color="primary" :options="filterOptions" />
    </div>

    <StateView :loading="loading" :error="error" :empty="!filtered.length" empty-text="No hay pedidos con ese filtro" @retry="load">
      <div class="row q-col-gutter-md">
        <div v-for="order in filtered" :key="order.numeroDocumento" class="col-12 col-md-6">
          <q-card class="lobo-card">
            <q-card-section>
              <div class="row items-center q-gutter-sm">
                <span class="lobo-title">{{ order.numeroDocumento }}</span>
                <OrderStatusBadge :status="order.status" />
                <q-badge outline color="secondary" :label="order.source === 'manual' ? 'Manual' : 'ERP'" />
                <q-space />
                <span v-if="order.adminReaction" class="text-h6">{{ reactionEmoji(order.adminReaction) }}</span>
              </div>
              <div class="q-mt-sm">
                <div><q-icon name="person" /> {{ order.customerName || 'Sin cliente' }}</div>
                <div class="lobo-muted text-caption">
                  <q-icon name="place" /> {{ order.destinationAddress || 'Sin dirección' }}
                </div>
                <div class="lobo-muted text-caption">
                  Facturado: {{ fmtDate(order.invoicedAt) }} · {{ order.items?.length ?? 0 }} ítems
                  <template v-if="order.vehicle"> · {{ order.vehicle.code }} {{ order.vehicle.name }}</template>
                  <template v-if="order.claimedBy"> · {{ order.claimedBy.fullName || order.claimedBy.email }}</template>
                </div>
              </div>
            </q-card-section>
            <q-card-actions align="right">
              <q-btn flat color="primary" label="Detalle" :to="{ name: 'order-detail', params: { numeroDocumento: order.numeroDocumento } }" />
              <q-btn v-if="auth.isDriver && order.status === 0" color="primary" label="Reclamar" icon="pan_tool"
                :loading="claiming === order.numeroDocumento" @click="claim(order)" />
            </q-card-actions>
          </q-card>
        </div>
      </div>
    </StateView>

    <ManualOrderDialog v-model="manualOpen" @created="load" />
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { api, apiErrorMessage, apiStatus, fmtDate } from 'src/services/api'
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
const filter = ref<'all' | 'available' | 'mine' | 'delivered'>('all')
const manualOpen = ref(false)
const claiming = ref<string | null>(null)

const filterOptions = [
  { label: 'Todos', value: 'all' },
  { label: 'Disponibles', value: 'available' },
  { label: 'Míos', value: 'mine' },
  { label: 'Entregados', value: 'delivered' },
]

const cards = computed(() => [
  { label: 'Pendientes', value: orders.value.filter((o) => o.status === 0).length },
  { label: 'En camino', value: orders.value.filter((o) => o.status === 1).length },
  { label: 'Entregados', value: orders.value.filter((o) => o.status === 2).length },
  { label: 'Total cargado', value: orders.value.length },
])

const filtered = computed(() => {
  const q = (search.value || '').toLowerCase()
  return orders.value.filter((o) => {
    if (filter.value === 'available' && o.status !== 0) return false
    if (filter.value === 'delivered' && o.status !== 2) return false
    if (filter.value === 'mine' && o.claimedByUserId !== auth.user?.id) return false
    if (q && !`${o.numeroDocumento} ${o.customerName ?? ''}`.toLowerCase().includes(q)) return false
    return true
  })
})

function reactionEmoji(r: string) {
  return ({ like: '👍', love: '❤️', care: '🤗', haha: '😂', wow: '😮', sad: '😢', angry: '😠' })[r] ?? ''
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

onMounted(load)
</script>
