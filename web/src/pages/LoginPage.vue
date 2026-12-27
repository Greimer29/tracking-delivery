<template>
  <div class="lobo-auth">
    <header class="lobo-auth-header">
      <span class="lobo-auth-brand">Lobo<span class="lobo-auth-title-dot">.</span>Go</span>
    </header>
    <main class="lobo-auth-main">
      <div class="lobo-auth-shell">
        <!-- Panel visual: lobo (a la derecha en login, como el original) -->
        <section class="lobo-auth-panel lobo-auth-panel--visual" aria-hidden="true">
          <div class="lobo-auth-visual">
            <img src="/assets/lobo-wolf.png" alt="" class="lobo-auth-visual-img" />
            <div class="lobo-auth-visual-scrim" />
          </div>
        </section>
        <section class="lobo-auth-panel lobo-auth-panel--form">
          <div class="lobo-auth-form-anim">
            <div class="lobo-auth-form">
              <h1 class="lobo-auth-title">Iniciar sesión<span class="lobo-auth-title-dot">.</span></h1>
              <p class="lobo-auth-sub">Tracking y gestión de entregas en tiempo real.</p>
              <div v-if="expired" class="lobo-banner lobo-banner--warn q-mb-md">
                Tu sesión expiró. Inicia sesión de nuevo.
              </div>
              <q-form @submit.prevent="submit" class="q-gutter-md">
                <q-input
                  v-model="email"
                  label="Correo"
                  type="email"
                  outlined
                  autocomplete="username"
                  :rules="[(v) => !!v || 'Ingresa tu correo']"
                >
                  <template #append><q-icon name="mail_outline" color="grey-6" /></template>
                </q-input>
                <q-input
                  v-model="password"
                  label="Contraseña"
                  :type="show ? 'text' : 'password'"
                  outlined
                  autocomplete="current-password"
                  :rules="[(v) => !!v || 'Ingresa tu contraseña']"
                >
                  <template #append>
                    <q-icon
                      :name="show ? 'visibility_off' : 'visibility'"
                      class="cursor-pointer"
                      color="grey-6"
                      @click="show = !show"
                    />
                  </template>
                </q-input>
                <div v-if="error" class="lobo-banner lobo-banner--error">{{ error }}</div>
                <q-btn
                  type="submit"
                  color="primary"
                  label="Iniciar sesión"
                  class="full-width login-submit"
                  size="lg"
                  no-caps
                  :loading="loading"
                />
              </q-form>
            </div>
          </div>
        </section>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from 'stores/auth'
import { apiErrorMessage } from 'src/services/api'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const email = ref('')
const password = ref('')
const show = ref(false)
const loading = ref(false)
const error = ref<string | null>(null)
const expired = computed(() => route.query.expired === '1')

async function submit() {
  loading.value = true
  error.value = null
  try {
    await auth.login(email.value.trim(), password.value)
    const defaultPath = auth.isManager ? '/dashboard' : '/pedidos'
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect !== '/' ? route.query.redirect : defaultPath
    await router.push(redirect)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-submit {
  min-height: 48px;
  border-radius: 10px;
  font-weight: 600;
  background: #2196f3;
}
.login-submit:hover {
  background: #1e88e5;
}
:deep(.q-field--outlined .q-field__control) {
  background: #222631;
  min-height: 44px;
}
</style>

