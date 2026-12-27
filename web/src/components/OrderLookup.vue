<template>
  <div ref="root" class="olq" :class="[`olq--${variant}`, { 'olq--open': mobileOpen }]">
    <button
      v-if="variant === 'topbar' && !mobileOpen"
      type="button"
      class="olq__icon-btn"
      aria-label="Buscar pedido"
      title="Buscar pedido"
      @click="openMobile"
    >
      <q-icon name="search" size="20px" />
    </button>

    <form class="olq__form" role="search" @submit.prevent="submit">
      <q-icon name="search" size="18px" class="olq__lead" />
      <input
        ref="inputEl"
        v-model="text"
        type="search"
        class="olq__input"
        :placeholder="placeholder"
        aria-label="Buscador rápido de pedido"
        autocomplete="off"
        spellcheck="false"
        @focus="onFocus"
        @keydown.esc="closeAll"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @input="onInput"
      />
      <button v-if="text" type="button" class="olq__clear" aria-label="Limpiar" @click="clear">
        <q-icon name="close" size="15px" />
      </button>
      <button type="submit" class="olq__go" :disabled="loading || !text.trim()">
        <q-spinner v-if="loading" size="14px" />
        <span v-else>Ubicar</span>
      </button>
      <button
        v-if="variant === 'topbar'"
        type="button"
        class="olq__cancel"
        aria-label="Cerrar buscador"
        @click="closeAll"
      >
        <q-icon name="close" size="18px" />
      </button>
    </form>

    <div v-if="panelOpen" class="olq__panel" role="listbox">
      <div v-if="notFound" class="olq__empty">
        <q-icon name="search_off" size="18px" />
        <span>No se encontró ningún pedido con ese código o enlace</span>
      </div>
      <template v-else>
        <div class="olq__panel-head">{{ results.length }} resultado{{ results.length === 1 ? '' : 's' }}</div>
        <button
          v-for="(o, i) in results"
          :key="o.id"
          type="button"
          class="olq__result"
          :class="{ 'is-active': i === activeIdx }"
          role="option"
          @mouseenter="activeIdx = i"
          @click="go(o)"
        >
          <span class="olq__result-main">
            <span class="olq__result-code">{{ o.numeroDocumento }}</span>
            <span class="olq__result-cust">{{ o.customerName || 'Sin cliente' }}</span>
          </span>
          <span class="olq__result-side">
            <OrderStatusBadge :status="o.status" />
            <span class="olq__result-amount">{{ fmtCurrency(amountOf(o)) }}</span>
          </span>
        </button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { api, apiErrorMessage, fmtCurrency } from 'src/services/api'
import type { Order } from 'src/types/api'
import OrderStatusBadge from 'components/OrderStatusBadge.vue'

const props = withDefaults(
  defineProps<{
    variant?: 'topbar' | 'inline'
    modelValue?: string
    placeholder?: string
  }>(),
  {
    variant: 'topbar',
    modelValue: '',
    placeholder: 'Código, factura o pegar enlace /track/...',
  },
)
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

const router = useRouter()
const $q = useQuasar()
const root = ref<HTMLElement | null>(null)
const inputEl = ref<HTMLInputElement | null>(null)
const text = ref(props.modelValue || '')
const loading = ref(false)
const results = ref<Order[]>([])
const panelOpen = ref(false)
const notFound = ref(false)
const activeIdx = ref(0)
const mobileOpen = ref(false)
const lastFetchedQuery = ref('')

watch(
  () => props.modelValue,
  (val) => {
    const next = val ?? ''
    if (next !== text.value) {
      text.value = next
      if (!next.trim()) {
        results.value = []
        panelOpen.value = false
        notFound.value = false
        activeIdx.value = 0
        lastFetchedQuery.value = ''
      }
    }
  },
)

function amountOf(o: Order) {
  const direct = Number(o.montoTotal ?? 0)
  if (Number.isFinite(direct) && direct > 0) return direct
  if (o.items?.length) return o.items.reduce((s, it) => s + Number(it.cantidad ?? 0) * Number(it.precio ?? 0), 0)
  return 0
}

function onInput() {
  emit('update:modelValue', text.value)
  const trimmed = text.value.trim()
  if (!trimmed) {
    results.value = []
    panelOpen.value = false
    notFound.value = false
    activeIdx.value = 0
    lastFetchedQuery.value = ''
    return
  }
  if (trimmed !== lastFetchedQuery.value) {
    panelOpen.value = false
    notFound.value = false
    activeIdx.value = 0
  }
}

function onFocus() {
  const trimmed = text.value.trim()
  if (trimmed && trimmed === lastFetchedQuery.value && (results.value.length || notFound.value)) {
    panelOpen.value = true
  }
}

async function openMobile() {
  mobileOpen.value = true
  await nextTick()
  inputEl.value?.focus()
}

function closeAll() {
  panelOpen.value = false
  if (props.variant === 'topbar') mobileOpen.value = false
}

function clear() {
  text.value = ''
  emit('update:modelValue', '')
  results.value = []
  panelOpen.value = false
  notFound.value = false
  activeIdx.value = 0
  lastFetchedQuery.value = ''
  inputEl.value?.focus()
}

function move(d: number) {
  if (!panelOpen.value || !results.value.length) return
  activeIdx.value = (activeIdx.value + d + results.value.length) % results.value.length
}

async function go(o: Order) {
  panelOpen.value = false
  mobileOpen.value = false
  await router.push({ name: 'order-detail', params: { numeroDocumento: o.numeroDocumento } })
}

async function submit() {
  if (loading.value) return
  const q = text.value.trim()
  if (!q) return

  const picked = results.value[activeIdx.value]
  if (panelOpen.value && picked && activeIdx.value > 0 && q === lastFetchedQuery.value) {
    await go(picked)
    return
  }

  loading.value = true
  notFound.value = false
  try {
    const { data } = await api.post('/tracking-orders/lookup', { q })
    // Si el usuario modificó el texto mientras la petición estaba en vuelo, descartar resultado obsoleto.
    if (text.value.trim() !== q) return
    const exact = (data?.exactMatch ?? null) as Order | null
    const matches = (data?.matches ?? []) as Order[]
    lastFetchedQuery.value = q
    results.value = matches
    activeIdx.value = 0
    if (exact) {
      panelOpen.value = false
      mobileOpen.value = false
      $q.notify({ type: 'positive', message: `Pedido ubicado: ${exact.numeroDocumento}`, timeout: 2200, icon: 'my_location' })
      await router.push({ name: 'order-detail', params: { numeroDocumento: exact.numeroDocumento } })
      return
    }
    if (matches.length) {
      panelOpen.value = true
      return
    }
    notFound.value = true
    panelOpen.value = true
    $q.notify({ type: 'warning', message: 'No se encontró ningún pedido con ese código o enlace', timeout: 2600 })
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  } finally {
    loading.value = false
  }
}

function onDocClick(ev: MouseEvent) {
  if (root.value && !root.value.contains(ev.target as Node)) {
    panelOpen.value = false
  }
}

onMounted(() => document.addEventListener('mousedown', onDocClick))
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocClick))

defineExpose({ submit })
</script>

<style scoped>
.olq {
  position: relative;
  min-width: 0;
}
.olq__form {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 4px 0 12px;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(255, 255, 255, 0.05);
  transition: border-color 0.2s ease, background 0.2s ease;
}
.olq__form:focus-within {
  border-color: rgba(33, 150, 243, 0.7);
  background: rgba(33, 150, 243, 0.07);
}
.olq__lead {
  color: #94a3b8;
  flex-shrink: 0;
}
.olq__input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: #f1f5f9;
  font-size: 0.84rem;
  height: 100%;
}
.olq__input::placeholder {
  color: #64748b;
}
.olq__input::-webkit-search-cancel-button {
  display: none;
}
.olq__clear,
.olq__cancel {
  border: 0;
  background: transparent;
  color: #94a3b8;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  border-radius: 6px;
  flex-shrink: 0;
}
.olq__clear:hover,
.olq__cancel:hover {
  color: #fff;
}
.olq__go {
  flex-shrink: 0;
  height: 32px;
  min-width: 62px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid rgba(33, 150, 243, 0.5);
  background: rgba(33, 150, 243, 0.2);
  color: #bfdbfe;
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.olq__go:hover:not(:disabled) {
  background: #2196f3;
  color: #fff;
}
.olq__go:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.olq__icon-btn {
  display: none;
}

/* Topbar desktop */
.olq--topbar {
  width: clamp(260px, 34vw, 460px);
  margin: 0 12px;
}
.olq--topbar .olq__cancel {
  display: none;
}

.olq__panel {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 3000;
  min-width: 300px;
  max-height: 60vh;
  overflow: auto;
  padding: 6px;
  border-radius: 14px;
  background: #14161d;
  border: 1px solid rgba(148, 163, 184, 0.25);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
}
.olq__panel-head {
  padding: 4px 8px 6px;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #64748b;
}
.olq__result {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #e2e8f0;
  text-align: left;
  cursor: pointer;
}
.olq__result.is-active,
.olq__result:hover {
  background: rgba(33, 150, 243, 0.14);
}
.olq__result-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.olq__result-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.78rem;
  font-weight: 700;
  color: #c4b5fd;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.olq__result-cust {
  font-size: 0.8rem;
  color: #cbd5e1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.olq__result-side {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.olq__result-amount {
  font-weight: 800;
  color: #4ade80;
  font-variant-numeric: tabular-nums;
  font-size: 0.84rem;
}
.olq__empty {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px;
  color: #fbbf24;
  font-size: 0.82rem;
}

.olq--inline {
  width: 100%;
}

/* Topbar móvil: icono que expande el buscador */
@media (max-width: 767px) {
  .olq--topbar {
    width: auto;
    margin: 0 4px 0 auto;
  }
  .olq--topbar .olq__form {
    display: none;
  }
  .olq--topbar .olq__icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    border: 1px solid rgba(148, 163, 184, 0.35);
    background: rgba(255, 255, 255, 0.08);
    color: #e2e8f0;
    cursor: pointer;
  }
  .olq--topbar.olq--open {
    position: absolute;
    left: 8px;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 3100;
    margin: 0;
  }
  .olq--topbar.olq--open .olq__form {
    display: flex;
    background: #14161d;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5);
  }
  .olq--topbar.olq--open .olq__cancel {
    display: inline-flex;
  }
  .olq__panel {
    min-width: 0;
  }
}
</style>
