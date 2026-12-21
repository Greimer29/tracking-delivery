<template>
  <div v-if="loading" class="q-pa-xl text-center">
    <q-spinner-dots size="42px" color="primary" />
    <div class="lobo-muted q-mt-sm">Cargando…</div>
  </div>
  <q-banner v-else-if="error" class="bg-red-1 text-negative q-ma-md" rounded>
    <template #avatar><q-icon name="error_outline" color="negative" /></template>
    {{ error }}
    <template #action>
      <q-btn flat color="negative" label="Reintentar" @click="$emit('retry')" />
    </template>
  </q-banner>
  <div v-else-if="empty" class="q-pa-xl text-center lobo-muted">
    <q-icon :name="emptyIcon" size="48px" />
    <div class="q-mt-sm">{{ emptyText }}</div>
    <slot name="empty-action" />
  </div>
  <slot v-else />
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{ loading?: boolean; error?: string | null; empty?: boolean; emptyText?: string; emptyIcon?: string }>(),
  { emptyText: 'Sin datos', emptyIcon: 'inbox' },
)
defineEmits<{ retry: [] }>()
</script>
