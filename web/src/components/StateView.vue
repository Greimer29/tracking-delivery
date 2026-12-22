<template>
  <!-- Skeleton con la geometría de tarjetas/paneles (skeleton.css original) -->
  <div v-if="loading" class="state-skeleton" aria-busy="true" aria-label="Cargando">
    <div class="fleet-pedidos-kpi-grid state-skeleton__kpis">
      <div v-for="i in 4" :key="i" class="fleet-pedidos-kpi-card state-skeleton__card">
        <div class="fleet-pedidos-kpi-card__main">
          <div class="fleet-pedidos-kpi-card__copy" style="flex: 1">
            <span class="sk sk-line sk-w-55" />
            <span class="sk sk-line sk-line--xl sk-w-40" />
            <span class="sk sk-line sk-w-70" />
          </div>
          <span class="sk sk-donut" />
        </div>
      </div>
    </div>
    <div v-for="i in 3" :key="`row-${i}`" class="owc state-skeleton__row">
      <div class="owc__header-row">
        <span class="sk sk-circle" />
        <div style="flex: 1; display: flex; flex-direction: column; gap: 0.5rem">
          <span class="sk sk-line sk-line--lg sk-w-55" />
          <span class="sk sk-line sk-w-85" />
          <span class="sk sk-pill" />
        </div>
      </div>
    </div>
    <div class="lobo-muted text-center q-mt-md">Cargando…</div>
  </div>
  <div v-else-if="error" class="lobo-banner lobo-banner--error row items-center q-gutter-sm">
    <q-icon name="error_outline" size="22px" />
    <span class="col">{{ error }}</span>
    <button type="button" class="owc__btn owc__btn--route-missing" @click="$emit('retry')">Reintentar</button>
  </div>
  <div v-else-if="empty" class="fleet-glass-panel text-center lobo-muted" style="padding: 2.5rem 1.5rem">
    <q-icon :name="emptyIcon" size="48px" color="primary" />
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

<style scoped>
.state-skeleton__card {
  pointer-events: none;
  cursor: default;
  animation: none;
}
.state-skeleton__card::before {
  opacity: 0 !important;
}
.state-skeleton__row {
  margin-bottom: 1rem;
  pointer-events: none;
}
@media (max-width: 520px) {
  .state-skeleton__kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
