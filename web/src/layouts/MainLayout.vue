<template>
  <q-layout view="hHh Lpr lFf">
    <q-header class="app-topbar">
      <q-toolbar class="app-topbar-toolbar" style="min-height: var(--app-topbar-h); padding: 0.4rem 0.65rem">
        <button
          type="button"
          class="app-sidebar-toggle"
          :class="{ 'app-sidebar-toggle--open': drawer }"
          :aria-expanded="drawer"
          aria-label="Menú"
          @click="drawer = !drawer"
        >
          <span class="app-sidebar-toggle-burger" aria-hidden="true"><span /><span /><span /></span>
        </button>
        <router-link :to="{ name: 'orders' }" class="app-topbar-brand q-ml-sm">
          <img src="/favicon.png" alt="" class="app-topbar-logo" />
          <span class="app-topbar-brand-text">Lobo<span class="app-topbar-company-dot">.</span>Go</span>
        </router-link>
        <q-space />
        <!-- Buscador rápido global: código, factura, cliente, hash/token o enlace /track/... -->
        <OrderLookup variant="topbar" />
        <div class="app-topbar-user-text gt-sm q-mr-sm">
          <span class="app-topbar-name">{{ auth.user?.fullName || auth.user?.email }}</span>
          <span class="app-topbar-role">{{ roleLabel }}</span>
        </div>
        <q-btn
          flat
          round
          icon="account_circle"
          class="app-profile-trigger"
          aria-label="Perfil"
        >
          <q-menu anchor="bottom right" self="top right" :offset="[0, 8]">
            <div class="app-profile-dropdown">
              <div class="q-px-sm q-py-xs">
                <div class="app-topbar-name">{{ auth.user?.fullName || auth.user?.email }}</div>
                <div class="app-topbar-role">{{ roleLabel }} · {{ auth.user?.email }}</div>
              </div>
              <router-link
                :to="{ name: 'profile' }"
                class="app-profile-dropdown-item"
                v-close-popup
              >
                <q-icon name="person" /> Mi perfil
              </router-link>
              <router-link
                v-if="auth.isDriver"
                :to="{ name: 'shift' }"
                class="app-profile-dropdown-item"
                v-close-popup
              >
                <q-icon name="schedule" /> Mi turno
              </router-link>
              <router-link
                v-if="auth.isAdmin"
                :to="{ name: 'users' }"
                class="app-profile-dropdown-item"
                v-close-popup
              >
                <q-icon name="manage_accounts" /> Usuarios
              </router-link>
              <router-link
                v-if="auth.isAdmin"
                :to="{ name: 'erp-config' }"
                class="app-profile-dropdown-item"
                v-close-popup
              >
                <q-icon name="settings" /> Configuraciones
              </router-link>
              <button type="button" class="app-profile-dropdown-item app-profile-dropdown-item--danger" @click="logout">
                <q-icon name="logout" /> Cerrar sesión
              </button>
            </div>
          </q-menu>
        </q-btn>
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" show-if-above :width="252" :breakpoint="1024" class="app-sidebar">
      <nav class="app-sidebar-inner" aria-label="Principal">
        <router-link
          v-for="item in navItems"
          :key="item.name"
          :to="{ name: item.name }"
          class="app-sidebar-link"
          :class="{ active: isActive(item.name) }"
          @click="closeOnMobile"
        >
          <q-icon :name="item.icon" size="20px" />
          <span>{{ item.label }}</span>
        </router-link>
      </nav>
      <div class="absolute-bottom q-pa-md lobo-muted text-caption">
        {{ auth.user?.email }}<br />Rol: {{ roleLabel }}
      </div>
    </q-drawer>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useAuthStore } from 'stores/auth'
import OrderLookup from 'components/OrderLookup.vue'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const $q = useQuasar()
const drawer = ref(false)

const roleLabel = computed(
  () => ({ admin: 'Administrador', supervisor: 'Supervisor', driver: 'Conductor' })[auth.role ?? 'driver'],
)

const navItems = computed(() => {
  const items = [{ name: 'orders', label: 'Pedidos', icon: 'local_shipping' }]
  if (auth.isDriver) items.push({ name: 'shift', label: 'Mi turno', icon: 'schedule' })
  items.push({ name: 'fleet', label: 'Vehículos', icon: 'directions_car' })
  if (auth.isManager) items.push({ name: 'reports', label: 'Reportes', icon: 'assessment' })
  if (auth.isAdmin) items.push({ name: 'users', label: 'Usuarios', icon: 'manage_accounts' })
  if (auth.isAdmin) items.push({ name: 'erp-config', label: 'Configurar ERP', icon: 'settings' })
  items.push({ name: 'profile', label: 'Mi perfil', icon: 'person' })
  return items
})

function isActive(name: string) {
  if (name === 'orders') return route.name === 'orders' || route.name === 'order-detail'
  return route.name === name
}

function closeOnMobile() {
  if ($q.screen.width < 1024) drawer.value = false
}

async function logout() {
  await auth.logout()
  await router.push({ name: 'login' })
}
</script>

<style scoped>
.app-topbar-toolbar {
  position: relative;
}
.app-sidebar-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 44px;
  min-height: 44px;
  padding: 0.45rem;
  border: 1px solid rgba(148, 163, 184, 0.35);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  cursor: pointer;
}
.app-sidebar-toggle-burger {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 20px;
}
.app-sidebar-toggle-burger span {
  display: block;
  height: 2px;
  border-radius: 99px;
  background: currentColor;
  transition: transform 0.2s ease, opacity 0.2s ease;
}
.app-sidebar-toggle--open .app-sidebar-toggle-burger span:nth-child(1) {
  transform: translateY(7px) rotate(45deg);
}
.app-sidebar-toggle--open .app-sidebar-toggle-burger span:nth-child(2) {
  opacity: 0;
}
.app-sidebar-toggle--open .app-sidebar-toggle-burger span:nth-child(3) {
  transform: translateY(-7px) rotate(-45deg);
}
@media (min-width: 1024px) {
  .app-sidebar-toggle {
    display: none;
  }
}
.app-profile-trigger {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
}
.app-profile-trigger:hover {
  background: rgba(255, 255, 255, 0.12);
}
@media (prefers-reduced-motion: reduce) {
  .app-sidebar-toggle-burger span {
    transition: none;
  }
}
</style>

