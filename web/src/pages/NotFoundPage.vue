<template>
  <div class="fleet-shell">
    <div class="fleet-shell-inner flex flex-center column q-gutter-md" style="min-height: 70dvh">
      <div class="fleet-page-title" style="font-size: clamp(3rem, 10vw, 5rem)">
        404<span class="fleet-page-title-dot">.</span>
      </div>
      <div class="lobo-muted">Esta página no existe.</div>
      <button type="button" class="fleet-btn-new" @click="$router.push({ name: 'orders' })">
        <q-icon name="local_shipping" /> Ir a pedidos
      </button>
    </div>
  </div>
</template>
<script setup lang="ts"></script>
