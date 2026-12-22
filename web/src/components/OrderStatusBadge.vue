<template>
  <span class="fleet-status" :class="cls">{{ label }}</span>
</template>
<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ status: number }>()
const label = computed(() => ({ 0: 'Pendiente', 1: 'En camino', 2: 'Entregado' })[props.status] ?? `Estado ${props.status}`)
const cls = computed(
  () => ({ 0: 'fleet-status--pending', 1: 'fleet-status--trip', 2: 'fleet-status--ok' })[props.status] ?? 'fleet-status--trip',
)
</script>
