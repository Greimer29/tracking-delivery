<template>
  <div>
    <div class="row items-center q-gutter-xs">
      <q-icon name="local_gas_station" size="18px" :color="barColor" />
      <span class="text-caption">
        <template v-if="percent == null">Combustible sin configurar</template>
        <template v-else>{{ percent }}% · {{ fmtNum(current) }}/{{ fmtNum(capacity) }} L</template>
      </span>
      <q-badge v-if="low" color="negative" label="Nivel bajo" />
    </div>
    <q-linear-progress
      v-if="percent != null"
      :value="percent / 100"
      :color="barColor"
      rounded
      size="8px"
      class="q-mt-xs"
    />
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
const barColor = computed(() =>
  props.percent == null ? 'grey' : props.low || props.percent <= 20 ? 'negative' : props.percent <= 40 ? 'warning' : 'positive',
)
</script>
