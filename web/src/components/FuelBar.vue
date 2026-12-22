<template>
  <div>
    <div class="row items-center q-gutter-xs">
      <q-icon name="local_gas_station" size="18px" :style="{ color: barHex }" />
      <span class="text-caption" style="color: #cbd5e1">
        <template v-if="percent == null">Combustible sin configurar</template>
        <template v-else>{{ percent }}% · {{ fmtNum(current) }}/{{ fmtNum(capacity) }} L</template>
      </span>
      <span v-if="low" class="fleet-status fleet-status--off">Nivel bajo</span>
    </div>
    <div v-if="percent != null" class="fuel-track q-mt-xs" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100">
      <div class="fuel-fill" :style="{ width: `${Math.min(100, Math.max(0, percent))}%`, background: barGradient }" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { fmtNum } from 'src/services/api'

const props = defineProps<{
  percent: number | null | undefined
  current?: number | null | undefined
  capacity?: number | null | undefined
  low?: boolean | undefined
}>()
// Tonos originales sobre pista oscura: verde / ámbar / rojo.
const barHex = computed(() =>
  props.percent == null ? '#64748b' : props.low || props.percent <= 20 ? '#f87171' : props.percent <= 40 ? '#fbbf24' : '#4ade80',
)
const barGradient = computed(() =>
  props.percent == null
    ? '#64748b'
    : props.low || props.percent <= 20
      ? 'linear-gradient(90deg, #f87171, #ef4444)'
      : props.percent <= 40
        ? 'linear-gradient(90deg, #fbbf24, #fb923c)'
        : 'linear-gradient(90deg, #4ade80, #22c55e)',
)
</script>

<style scoped>
.fuel-track {
  height: 8px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
  overflow: hidden;
}
.fuel-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}
@media (prefers-reduced-motion: reduce) {
  .fuel-fill {
    transition: none;
  }
}
</style>
