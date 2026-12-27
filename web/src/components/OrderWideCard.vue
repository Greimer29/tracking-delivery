<template>
  <article class="owc olc" :class="{ 'owc--expanded': expanded }">
    <!-- Fila superior: código · estado · total -->
    <header class="olc__top">
      <div class="olc__code" :title="order.numeroDocumento">
        <q-icon name="tag" size="14px" class="olc__code-icon" />
        <span class="olc__code-text">{{ order.numeroDocumento }}</span>
        <button
          type="button"
          class="olc__copy"
          :aria-label="`Copiar código ${order.numeroDocumento}`"
          title="Copiar código"
          @click.stop="copyCode"
        >
          <q-icon :name="copied ? 'check' : 'content_copy'" size="13px" />
        </button>
      </div>
      <div class="olc__top-end">
        <OrderStatusBadge :status="order.status" />
        <span class="olc__amount">{{ fmtCurrency(amount) }}</span>
      </div>
    </header>

    <!-- Detalle estructurado -->
    <div class="olc__body">
      <div class="olc__customer">{{ order.customerName || order.descripcionPedido || 'Sin cliente' }}</div>
      <div
        v-if="order.descripcionPedido && order.customerName && order.descripcionPedido !== order.customerName"
        class="olc__desc"
      >
        {{ order.descripcionPedido }}
      </div>
      <div class="olc__addr" :title="order.destinationAddress || ''">
        <q-icon name="place" size="15px" />
        <span>{{ order.destinationAddress || 'Sin dirección' }}</span>
      </div>

      <div class="olc__chips">
        <span class="olc__chip" :class="order.source === 'manual' ? 'olc__chip--manual' : ''">
          {{ order.source === 'manual' ? 'Manual' : 'ERP' }}
        </span>
        <span v-if="order.items?.length" class="olc__chip">
          {{ order.items.length }} {{ order.items.length === 1 ? 'ítem' : 'ítems' }}
        </span>
        <span v-if="order.adminReaction" class="olc__chip olc__chip--reaction">{{ reactionEmoji(order.adminReaction) }}</span>
        <span v-if="order.transportObservationsCount" class="olc__chip">💬 {{ order.transportObservationsCount }}</span>
        <span class="olc__chip olc__chip--assignee" :class="{ 'olc__chip--unassigned': !order.claimedBy && !order.vehicle }">
          <q-icon :name="order.vehicle ? 'two_wheeler' : 'person'" size="13px" />
          <span>{{ assigneeText }}</span>
        </span>
      </div>

      <div class="olc__time" :class="timeClass">
        <q-icon name="schedule" size="14px" />
        <span class="olc__time-label">{{ order.status === 2 ? 'Facturado' : 'Desde factura' }}:</span>
        <span class="olc__time-date">{{ fmtDate(order.invoicedAt || order.createdAt) }}</span>
        <span class="olc__time-sep">·</span>
        <strong class="olc__time-elapsed">{{ elapsedText }}</strong>
      </div>
    </div>

    <ul v-if="expanded && order.items?.length" class="owc__items">
      <li v-for="(item, i) in order.items" :key="item.id ?? i" class="owc__item-row">
        <span class="owc__cell--desc">
          {{ item.descripcionItem }}
          <span v-if="item.codigoItem" class="owc__cell--code"> · {{ item.codigoItem }}</span>
          <span v-if="item.materialCategory" class="lobo-muted"> · {{ item.materialCategory }}</span>
        </span>
        <span>
          <span class="owc__cell--qty">{{ fmtNum(item.cantidad, 2) }}</span>
          <span class="lobo-muted"> {{ item.codigoUnidadVenta || '' }}</span>
          <span v-if="item.precio" class="owc__cell--price"> · {{ fmtCurrency(item.precio) }}</span>
        </span>
      </li>
    </ul>

    <footer class="olc__actions">
      <button
        v-if="order.items?.length"
        type="button"
        class="owc__btn olc__btn"
        :aria-expanded="expanded"
        @click="$emit('toggle')"
      >
        <q-icon :name="expanded ? 'expand_less' : 'expand_more'" />
        {{ expanded ? 'Ocultar ítems' : 'Ver ítems' }}
      </button>
      <router-link
        class="owc__btn owc__btn--map olc__btn"
        :to="{ name: 'order-detail', params: { numeroDocumento: order.numeroDocumento } }"
      >
        <q-icon name="map" /> Detalle / mapa
      </router-link>
      <button
        v-if="isManager && order.status !== 2 && order.status !== 3"
        type="button"
        class="owc__btn olc__btn"
        title="Reasignar repartidor o vehículo"
        @click="$emit('assign')"
      >
        <q-icon name="swap_horiz" /> Reasignar
      </button>
      <button
        v-if="canClaim && order.status === 0 && !order.claimedBy"
        type="button"
        class="owc__btn owc__btn--take olc__btn olc__btn--take"
        :disabled="claiming"
        @click="$emit('claim')"
      >
        <q-icon name="pan_tool" />
        {{ claiming ? 'Reclamando…' : 'Tomar pedido' }}
      </button>
    </footer>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuasar } from 'quasar'
import { copyText, fmtCurrency, fmtDate, fmtNum } from 'src/services/api'
import type { Order } from 'src/types/api'
import OrderStatusBadge from 'components/OrderStatusBadge.vue'

const props = defineProps<{
  order: Order
  expanded: boolean
  elapsedText: string
  elapsedMinutes: number | null
  isManager: boolean
  canClaim: boolean
  claiming: boolean
}>()

defineEmits<{ (e: 'toggle'): void; (e: 'assign'): void; (e: 'claim'): void }>()

const $q = useQuasar()
const copied = ref(false)

const amount = computed(() => {
  const direct = Number(props.order.montoTotal ?? 0)
  if (Number.isFinite(direct) && direct > 0) return direct
  if (props.order.items?.length) {
    return props.order.items.reduce((sum, it) => sum + Number(it.cantidad ?? 0) * Number(it.precio ?? 0), 0)
  }
  return 0
})

const assigneeText = computed(() => {
  const driver = props.order.claimedBy?.fullName || props.order.claimedBy?.email || ''
  const veh = props.order.vehicle?.code || ''
  if (driver && veh) return driver + ' · ' + veh
  if (driver) return driver
  if (veh) return veh
  return 'Sin asignar'
})

const timeClass = computed(() => {
  if (props.order.status === 2) return 'is-done'
  const m = props.elapsedMinutes
  if (m != null && m >= 60) return 'is-danger'
  if (m != null && m >= 30) return 'is-warn'
  return 'is-ok'
})

function reactionEmoji(r: string) {
  return ({ like: '👍', love: '❤️', care: '🤗', haha: '😂', wow: '😮', sad: '😢', angry: '😠' })[r] ?? ''
}

async function copyCode() {
  const ok = await copyText(props.order.numeroDocumento)
  copied.value = ok
  $q.notify({ type: ok ? 'positive' : 'info', message: ok ? 'Código copiado' : props.order.numeroDocumento, timeout: 1400 })
  setTimeout(() => (copied.value = false), 1500)
}
</script>

<style scoped>
.olc {
  display: flex;
  flex-direction: column;
}
.olc__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.12);
  background: rgba(15, 23, 42, 0.35);
  min-width: 0;
}
.olc__code {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1 1 auto;
  padding: 4px 6px 4px 9px;
  border-radius: 8px;
  border: 1px solid rgba(167, 139, 250, 0.28);
  background: rgba(167, 139, 250, 0.1);
  color: #c4b5fd;
  max-width: max-content;
}
.olc__code-icon {
  opacity: 0.7;
  flex-shrink: 0;
}
.olc__code-text {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.olc__copy {
  flex-shrink: 0;
  border: 0;
  background: transparent;
  color: #a5b4fc;
  padding: 2px;
  border-radius: 5px;
  cursor: pointer;
  display: inline-flex;
}
.olc__copy:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.1);
}
.olc__top-end {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.olc__amount {
  font-size: 1.02rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: #4ade80;
  white-space: nowrap;
}
.olc__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 16px 10px;
  min-width: 0;
}
.olc__customer {
  font-size: 1.05rem;
  font-weight: 700;
  color: #f1f5f9;
  line-height: 1.3;
  word-break: break-word;
}
.olc__desc {
  font-size: 0.82rem;
  color: #cbd5e1;
  line-height: 1.35;
}
.olc__addr {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  font-size: 0.82rem;
  color: #94a3b8;
  line-height: 1.35;
  min-width: 0;
}
.olc__addr .q-icon {
  margin-top: 1px;
  flex-shrink: 0;
  color: #64748b;
}
.olc__addr span {
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  word-break: break-word;
}
.olc__chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}
.olc__chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(15, 23, 42, 0.5);
  color: #cbd5e1;
  white-space: nowrap;
  max-width: 100%;
}
.olc__chip--manual {
  color: #93c5fd;
  border-color: rgba(33, 150, 243, 0.4);
  background: rgba(33, 150, 243, 0.12);
}
.olc__chip--reaction {
  font-size: 0.82rem;
  padding: 1px 7px;
  border-color: rgba(167, 139, 250, 0.45);
}
.olc__chip--assignee {
  color: #e2e8f0;
  border-color: rgba(56, 189, 248, 0.3);
  min-width: 0;
}
.olc__chip--assignee span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.olc__chip--assignee .q-icon {
  color: #38bdf8;
  flex-shrink: 0;
}
.olc__chip--unassigned {
  color: #fbbf24;
  border-color: rgba(251, 191, 36, 0.35);
}
.olc__chip--unassigned .q-icon {
  color: #fbbf24;
}
.olc__time {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin-top: 4px;
  padding: 6px 10px;
  border-radius: 9px;
  background: rgba(15, 23, 42, 0.4);
  border: 1px solid rgba(148, 163, 184, 0.12);
  font-size: 0.78rem;
  color: #94a3b8;
  align-self: flex-start;
  max-width: 100%;
}
.olc__time-label {
  font-weight: 600;
}
.olc__time-date {
  color: #cbd5e1;
  font-variant-numeric: tabular-nums;
}
.olc__time-elapsed {
  font-variant-numeric: tabular-nums;
  color: #4ade80;
}
.olc__time.is-done .olc__time-elapsed { color: #cbd5e1; }
.olc__time.is-warn .olc__time-elapsed { color: #fbbf24; }
.olc__time.is-danger .olc__time-elapsed { color: #f87171; }
.olc__time .q-icon { color: #64748b; }

.olc__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 16px 14px;
  border-top: 1px solid rgba(148, 163, 184, 0.1);
}
.olc__btn {
  flex: 1 1 0;
  min-width: 120px;
  min-height: 40px;
  justify-content: center;
  white-space: nowrap;
}
.olc__btn--take {
  flex-basis: 100%;
}

@media (max-width: 420px) {
  .olc__top {
    flex-wrap: wrap;
    padding: 10px 12px;
  }
  .olc__code {
    flex: 1 1 100%;
    max-width: 100%;
  }
  .olc__top-end {
    width: 100%;
    justify-content: space-between;
  }
  .olc__body {
    padding: 10px 12px 8px;
  }
  .olc__actions {
    padding: 8px 12px 12px;
  }
  .olc__btn {
    min-width: calc(50% - 4px);
  }
}
</style>
