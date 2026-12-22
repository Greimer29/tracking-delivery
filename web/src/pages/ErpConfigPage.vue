<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner">
      <div class="fleet-page-head">
        <div>
          <h1 class="fleet-page-title">Configurar ERP<span class="fleet-page-title-dot">.</span></h1>
          <p class="fleet-page-sub">Standalone por defecto, o Saint ERP por Bridge Local / directo.</p>
        </div>
      </div>
    <StateView :loading="loading" :error="error" @retry="load">
      <section class="fleet-glass-panel">
        <h2 class="fleet-section-title">Modo de operación<span class="fleet-page-title-dot">.</span></h2>
        <q-option-group v-model="form.mode" :options="modeOptions" type="radio" />
        <div class="lobo-muted text-caption q-mt-sm">
          Standalone funciona sin Saint ERP. Bridge (recomendado) sincroniza desde la red local con clave rotativa.
          Direct conecta SQL Server por VPN/Tailscale.
        </div>
        <div class="row q-col-gutter-md q-mt-md">
          <q-input v-model="form.deliveryServiceCode" label="Código/filtro servicio delivery" outlined dense class="col-12 col-sm-6" />
        </div>
        <template v-if="form.mode === 'direct'">
          <div class="row q-col-gutter-md q-mt-sm">
            <q-input v-model="form.directHost" label="Host SQL Server" outlined dense class="col-12 col-sm-6" />
            <q-input v-model.number="form.directPort" label="Puerto" type="number" outlined dense class="col-6 col-sm-2" />
            <q-input v-model="form.directDatabase" label="Base de datos" outlined dense class="col-6 col-sm-4" />
            <q-input v-model="form.directUsername" label="Usuario" outlined dense class="col-12 col-sm-6" />
            <q-input v-model="form.directPassword" label="Contraseña" type="password" outlined dense class="col-12 col-sm-6"
              :hint="config?.direct.hasPassword ? 'Ya hay una guardada (cifrada); déjala vacía para conservarla' : 'Se guarda cifrada, nunca se muestra'" />
          </div>
        </template>
        <div class="row q-gutter-sm q-mt-md">
          <q-btn color="primary" icon="save" label="Guardar" :loading="busy === 'save'" @click="save" />
          <q-btn outline color="secondary" icon="cable" label="Probar conexión" :loading="busy === 'test'" @click="testConnection" />
        </div>
        <div v-if="testResult" class="lobo-banner q-mt-md" :class="testResult.ok ? 'lobo-banner--success' : 'lobo-banner--warn'">
          {{ testResult.message }}
        </div>
      </section>

      <section class="fleet-glass-panel">
        <h2 class="fleet-section-title">Clave del Bridge Local<span class="fleet-page-title-dot">.</span></h2>
        <div class="lobo-muted text-caption">
          <template v-if="config?.hasBridgeKey">
            Clave activa desde {{ fmtDate(config.bridgeKeyRotatedAt || config.bridgeKeyCreatedAt) }}.
            Rotarla invalida la anterior al instante y activa el modo bridge.
          </template>
          <template v-else>Aún no hay clave: genera una para conectar el Bridge Local.</template>
        </div>
        <div v-if="newBridgeKey" class="lobo-banner lobo-banner--warn q-mt-md">
          <div class="lobo-title">Guarda esta clave ahora: no se volverá a mostrar.</div>
          <div class="row items-center q-gutter-sm q-mt-sm">
            <q-input :model-value="newBridgeKey" readonly outlined dense class="col" />
            <button type="button" class="owc__btn owc__btn--take" @click="copyKey">
              <q-icon name="content_copy" /> Copiar
            </button>
          </div>
        </div>
        <q-btn color="primary" outline icon="key" class="q-mt-md"
          :label="config?.hasBridgeKey ? 'Rotar clave bridge' : 'Generar clave bridge'"
          :loading="busy === 'rotate'" @click="rotate" />
      </section>

      <section class="fleet-glass-panel">
        <h2 class="fleet-section-title">Estado de sincronización<span class="fleet-page-title-dot">.</span></h2>
        <q-list dense>
          <q-item><q-item-section>Última sincronización</q-item-section><q-item-section side>{{ fmtDate(config?.lastSyncAt) }}</q-item-section></q-item>
          <q-item><q-item-section>Estado</q-item-section><q-item-section side>{{ config?.syncStatus || '—' }}</q-item-section></q-item>
          <q-item><q-item-section>Pedidos sincronizados</q-item-section><q-item-section side>{{ config?.syncCount ?? 0 }}</q-item-section></q-item>
          <q-item v-if="config?.lastError"><q-item-section class="text-negative">Último error</q-item-section><q-item-section side class="text-negative">{{ config.lastError }}</q-item-section></q-item>
        </q-list>
      </section>
    </StateView>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useQuasar } from 'quasar'
import { api, apiErrorMessage, copyText, fmtDate } from 'src/services/api'
import StateView from 'components/StateView.vue'

interface ErpConfig {
  mode: 'standalone' | 'bridge' | 'direct'
  deliveryServiceCode: string | null
  hasBridgeKey: boolean
  bridgeKeyCreatedAt: string | null
  bridgeKeyRotatedAt: string | null
  lastSyncAt: string | null
  lastError: string | null
  syncStatus: string | null
  syncCount: number
  direct: { host: string | null; port: number | null; database: string | null; username: string | null; hasPassword: boolean }
}

const $q = useQuasar()
const loading = ref(false)
const busy = ref<string | null>(null)
const error = ref<string | null>(null)
const config = ref<ErpConfig | null>(null)
const newBridgeKey = ref<string | null>(null)
const testResult = ref<{ ok: boolean; message: string } | null>(null)

const modeOptions = [
  { label: 'Standalone (sin ERP, por defecto)', value: 'standalone' },
  { label: 'Bridge Local (recomendado)', value: 'bridge' },
  { label: 'Directo SQL Server (VPN/Tailscale)', value: 'direct' },
]

const form = reactive({
  mode: 'standalone' as ErpConfig['mode'],
  deliveryServiceCode: '',
  directHost: '',
  directPort: null as number | null,
  directDatabase: '',
  directUsername: '',
  directPassword: '',
})

function applyConfig(cfg: ErpConfig) {
  config.value = cfg
  form.mode = cfg.mode
  form.deliveryServiceCode = cfg.deliveryServiceCode ?? ''
  form.directHost = cfg.direct.host ?? ''
  form.directPort = cfg.direct.port
  form.directDatabase = cfg.direct.database ?? ''
  form.directUsername = cfg.direct.username ?? ''
  form.directPassword = ''
}

async function load() {
  loading.value = true
  error.value = null
  try {
    const { data } = await api.get('/admin/erp-config')
    applyConfig(data.data)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function save() {
  busy.value = 'save'
  try {
    const { data } = await api.put('/admin/erp-config', {
      mode: form.mode,
      deliveryServiceCode: form.deliveryServiceCode.trim() || null,
      directHost: form.directHost.trim() || null,
      directPort: form.directPort ?? null,
      directDatabase: form.directDatabase.trim() || null,
      directUsername: form.directUsername.trim() || null,
      directPassword: form.directPassword || undefined,
    })
    applyConfig(data.data)
    $q.notify({ type: 'positive', message: 'Configuración ERP guardada' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    busy.value = null
  }
}

async function rotate() {
  busy.value = 'rotate'
  try {
    const { data } = await api.post('/admin/erp-config/rotate-bridge-key')
    newBridgeKey.value = data.bridgeKey
    applyConfig(data.data)
    $q.notify({ type: 'warning', message: 'Clave rotada: la anterior ya no sirve' })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    busy.value = null
  }
}

async function copyKey() {
  if (newBridgeKey.value && (await copyText(newBridgeKey.value))) {
    $q.notify({ type: 'positive', message: 'Clave copiada' })
  }
}

async function testConnection() {
  busy.value = 'test'
  testResult.value = null
  try {
    const { data } = await api.post('/admin/erp-config/test-connection')
    testResult.value = data.data
  } catch (e) {
    testResult.value = { ok: false, message: apiErrorMessage(e) }
  } finally {
    busy.value = null
  }
}

onMounted(load)
</script>
