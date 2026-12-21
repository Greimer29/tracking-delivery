<template>
  <q-layout view="lHh Lpr lFf">
    <q-header elevated class="bg-secondary text-white">
      <q-toolbar>
        <q-btn flat dense round icon="menu" aria-label="Menú" @click="drawer = !drawer" class="lt-md" />
        <q-avatar square size="34px" class="q-mr-sm">
          <img src="/assets/lobo-wolf.png" alt="LoboGo" />
        </q-avatar>
        <q-toolbar-title class="lobo-title">LoboGo</q-toolbar-title>
        <div class="gt-xs text-caption q-mr-md">
          {{ auth.user?.fullName || auth.user?.email }} · {{ roleLabel }}
        </div>
        <q-btn flat dense round icon="logout" aria-label="Cerrar sesión" @click="logout">
          <q-tooltip>Cerrar sesión</q-tooltip>
        </q-btn>
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" show-if-above bordered :width="240">
      <q-list padding>
        <q-item-label header>Operación</q-item-label>
        <q-item v-for="item in navItems" :key="item.name" clickable :to="{ name: item.name }" exact>
          <q-item-section avatar><q-icon :name="item.icon" /></q-item-section>
          <q-item-section>{{ item.label }}</q-item-section>
        </q-item>
      </q-list>
      <div class="absolute-bottom q-pa-md lobo-muted text-caption">
        {{ auth.user?.email }}<br />Rol: {{ roleLabel }}
      </div>
    </q-drawer>

    <q-page-container>
      <router-view />
    </q-page-container>

    <!-- Navegación móvil -->
    <q-footer class="lt-md bg-white text-secondary shadow-up-2">
      <q-tabs dense no-caps active-color="primary" indicator-color="transparent">
        <q-route-tab v-for="item in navItems" :key="item.name" :to="{ name: item.name }" :icon="item.icon" :label="item.short" />
      </q-tabs>
    </q-footer>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from 'stores/auth'

const auth = useAuthStore()
const router = useRouter()
const drawer = ref(false)

const roleLabel = computed(
  () => ({ admin: 'Administrador', supervisor: 'Supervisor', driver: 'Conductor' })[auth.role ?? 'driver'],
)

const navItems = computed(() => {
  const items = [{ name: 'orders', label: 'Pedidos', short: 'Pedidos', icon: 'local_shipping' }]
  if (auth.isDriver) items.push({ name: 'shift', label: 'Mi turno', short: 'Turno', icon: 'schedule' })
  items.push({ name: 'fleet', label: 'Flota y combustible', short: 'Flota', icon: 'directions_car' })
  if (auth.isManager) items.push({ name: 'reports', label: 'Reportes', short: 'Reportes', icon: 'assessment' })
  if (auth.isAdmin) items.push({ name: 'erp-config', label: 'Configurar ERP', short: 'ERP', icon: 'settings' })
  return items
})

async function logout() {
  await auth.logout()
  await router.push({ name: 'login' })
}
</script>
