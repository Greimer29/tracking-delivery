<template>
  <q-dialog v-model="open" persistent>
    <q-card class="fleet-modal-panel" style="width: 640px; max-width: 94vw">
      <q-card-section class="row items-center">
        <div class="fleet-modal-title">Nuevo pedido manual<span class="fleet-modal-title-dot">.</span></div>
        <q-space />
        <q-btn flat round dense icon="close" v-close-popup />
      </q-card-section>
      <q-card-section>
        <q-form @submit.prevent="submit" class="q-gutter-md">
          <div class="row q-col-gutter-md">
            <q-input v-model="form.numeroDocumento" label="Nº factura/código (opcional)" outlined dense class="col-12 col-sm-6"
              hint="Vacío = se autogenera MAN-…" />
            <q-input v-model="form.customerName" label="Cliente *" outlined dense class="col-12 col-sm-6"
              :rules="[(v) => !!v || 'Cliente requerido']" />
            <q-input v-model="form.destinationAddress" label="Dirección destino" outlined dense class="col-12" />
            <q-input v-model.number="form.destinationLat" label="Latitud" type="number" step="any" outlined dense class="col-6" />
            <q-input v-model.number="form.destinationLng" label="Longitud" type="number" step="any" outlined dense class="col-6" />
            <q-input v-model="form.invoicedAt" label="Fecha/hora facturación" type="datetime-local" outlined dense class="col-12 col-sm-6" />
            <q-input v-model.number="form.montoTotal" label="Monto total (opcional)" type="number" min="0" step="any" outlined dense class="col-12 col-sm-6" />
          </div>

          <div class="text-subtitle2 lobo-title">Productos / materiales</div>
          <div v-for="(item, i) in form.items" :key="i" class="row q-col-gutter-sm items-start">
            <q-input v-model="item.descripcionItem" label="Descripción *" outlined dense class="col-12 col-sm-5" />
            <q-input v-model.number="item.cantidad" label="Cantidad *" type="number" min="0" step="any" outlined dense class="col-4 col-sm-2" />
            <q-input v-model="item.materialCategory" label="Tipo material" outlined dense class="col-5 col-sm-3" />
            <q-input v-model.number="item.precio" label="Precio" type="number" min="0" step="any" outlined dense class="col-2 col-sm-1" />
            <q-btn flat round dense icon="delete" color="negative" class="col-1" :disable="form.items.length === 1"
              @click="form.items.splice(i, 1)" />
          </div>
          <q-btn flat icon="add" label="Agregar ítem" color="primary"
            @click="form.items.push({ descripcionItem: '', cantidad: 1, materialCategory: '', precio: 0 })" />

          <div v-if="error" class="lobo-banner lobo-banner--error">{{ error }}</div>
          <div class="row justify-end q-gutter-sm">
            <q-btn flat label="Cancelar" v-close-popup />
            <q-btn type="submit" color="primary" label="Crear pedido" :loading="loading" />
          </div>
        </q-form>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useQuasar } from 'quasar'
import { api, apiErrorMessage } from 'src/services/api'

const open = defineModel<boolean>({ default: false })
const emit = defineEmits<{ created: [numeroDocumento: string] }>()
const $q = useQuasar()
const loading = ref(false)
const error = ref<string | null>(null)

const form = reactive({
  numeroDocumento: '',
  customerName: '',
  destinationAddress: '',
  destinationLat: null as number | null,
  destinationLng: null as number | null,
  invoicedAt: '',
  montoTotal: null as number | null,
  items: [{ descripcionItem: '', cantidad: 1, materialCategory: '', precio: 0 }],
})

async function submit() {
  error.value = null
  const items = form.items.filter((i) => i.descripcionItem.trim() && Number(i.cantidad) > 0)
  if (!items.length) {
    error.value = 'Agrega al menos un ítem con descripción y cantidad.'
    return
  }
  loading.value = true
  try {
    const { data } = await api.post('/tracking/pedidos', {
      numeroDocumento: form.numeroDocumento.trim() || undefined,
      customerName: form.customerName.trim(),
      destinationAddress: form.destinationAddress.trim() || undefined,
      destinationLat: form.destinationLat ?? undefined,
      destinationLng: form.destinationLng ?? undefined,
      invoicedAt: form.invoicedAt ? new Date(form.invoicedAt).toISOString() : undefined,
      montoTotal: form.montoTotal ?? undefined,
      items: items.map((i) => ({
        descripcionItem: i.descripcionItem.trim(),
        cantidad: Number(i.cantidad),
        precio: Number(i.precio) || 0,
        materialCategory: i.materialCategory.trim() || undefined,
      })),
    })
    const doc = (data.data ?? data).numeroDocumento as string
    $q.notify({ type: 'positive', message: `Pedido ${doc} creado` })
    open.value = false
    emit('created', doc)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>
