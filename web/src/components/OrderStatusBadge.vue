<template>
  <q-badge :color="color" :label="label" />
</template>
<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ status: number }>()
const label = computed(() => ({ 0: 'Pendiente', 1: 'En camino', 2: 'Entregado' })[props.status] ?? `Estado ${props.status}`)
const color = computed(() => ({ 0: 'warning', 1: 'info', 2: 'positive' })[props.status] ?? 'grey')
</script>
