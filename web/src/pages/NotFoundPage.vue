<template>
  <div class="fullscreen flex flex-center column q-gutter-md">
    <div class="text-h2 lobo-title">404</div>
    <div class="lobo-muted">Esta página no existe.</div>
    <q-btn color="primary" label="Ir a pedidos" :to="{ name: 'orders' }" />
  </div>
</template>
<script setup lang="ts"></script>
