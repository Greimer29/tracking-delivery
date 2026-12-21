<template>
  <q-layout view="lHh Lpr lFf">
    <q-page-container>
      <q-page class="flex flex-center q-pa-md login-bg">
        <q-card class="lobo-card login-card q-pa-lg">
          <div class="text-center q-mb-md">
            <q-avatar square size="72px"><img src="/assets/lobo-wolf.png" alt="LoboGo" /></q-avatar>
            <div class="text-h5 lobo-title q-mt-sm">LoboGo</div>
            <div class="lobo-muted">Tracking y gestión de entregas</div>
          </div>
          <q-banner v-if="expired" class="bg-amber-1 text-amber-10 q-mb-md" rounded>
            Tu sesión expiró. Inicia sesión de nuevo.
          </q-banner>
          <q-form @submit.prevent="submit" class="q-gutter-md">
            <q-input v-model="email" label="Correo" type="email" outlined dense autocomplete="username"
              :rules="[(v) => !!v || 'Ingresa tu correo']" />
            <q-input v-model="password" label="Contraseña" :type="show ? 'text' : 'password'" outlined dense
              autocomplete="current-password" :rules="[(v) => !!v || 'Ingresa tu contraseña']">
              <template #append>
                <q-icon :name="show ? 'visibility_off' : 'visibility'" class="cursor-pointer" @click="show = !show" />
              </template>
            </q-input>
            <q-banner v-if="error" class="bg-red-1 text-negative" rounded>{{ error }}</q-banner>
            <q-btn type="submit" color="primary" label="Iniciar sesión" class="full-width" size="lg" :loading="loading" />
          </q-form>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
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
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/pedidos'
    await router.push(redirect)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-bg { background: linear-gradient(160deg, #1c1c1e 0%, #2a2416 55%, #b8860b 130%); }
.login-card { width: 100%; max-width: 400px; }
</style>
