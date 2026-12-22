<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
      <div class="fleet-page-head">
        <div class="row items-center q-gutter-md">
          <div class="profile-avatar">{{ initials }}</div>
          <div>
            <h1 class="fleet-page-title">Mi perfil<span class="fleet-page-title-dot">.</span></h1>
            <p class="fleet-page-sub">
              {{ auth.user?.email }} ·
              <span class="profile-badge profile-badge--role">{{ roleLabel }}</span>
              <span class="profile-badge profile-badge--ok q-ml-xs">{{ approvalLabel }}</span>
            </p>
          </div>
        </div>
        <div v-if="auth.isAdmin" class="fleet-head-actions">
          <router-link :to="{ name: 'users' }" class="fleet-btn-refresh" style="text-decoration: none">
            <q-icon name="manage_accounts" /> Gestionar usuarios
          </router-link>
        </div>
      </div>

      <StateView :loading="loading" :error="error" @retry="load">
        <!-- Resumen de actividad -->
        <section v-if="metrics" class="profile-metrics-grid q-mb-md">
          <article class="profile-metric-card">
            <span class="profile-metric-label">Total pedidos</span>
            <strong class="profile-metric-val">{{ metrics.totalOrders }}</strong>
          </article>
          <article class="profile-metric-card">
            <span class="profile-metric-label">Pendientes</span>
            <strong class="profile-metric-val text-amber-4">{{ metrics.pendingOrders }}</strong>
          </article>
          <article class="profile-metric-card">
            <span class="profile-metric-label">En proceso</span>
            <strong class="profile-metric-val text-light-blue-4">{{ metrics.inProgressOrders }}</strong>
          </article>
          <article class="profile-metric-card">
            <span class="profile-metric-label">Completados</span>
            <strong class="profile-metric-val text-green-4">{{ metrics.completedOrders }}</strong>
          </article>
        </section>

        <!-- Grid principal: Datos de empleado + Contraseña -->
        <div class="row q-col-gutter-md">
          <div class="col-12 col-lg-7">
            <section class="fleet-glass-panel">
              <h2 class="fleet-section-title">
                Datos personales y de empleado<span class="fleet-page-title-dot">.</span>
              </h2>
              <p class="lobo-muted text-caption q-mb-md">
                Actualiza tu nombre, correo de acceso e información operativa de empleado.
              </p>

              <q-form @submit.prevent="saveProfile" class="q-gutter-sm">
                <div class="row q-col-gutter-sm">
                  <div class="col-12 col-sm-6">
                    <q-input v-model="profileForm.fullName" label="Nombre completo *" outlined dense hide-bottom-space />
                  </div>
                  <div class="col-12 col-sm-6">
                    <q-input v-model="profileForm.email" label="Correo electrónico *" type="email" outlined dense hide-bottom-space />
                  </div>
                  <div class="col-12 col-sm-6">
                    <q-input v-model="profileForm.phone" label="Teléfono" outlined dense hide-bottom-space placeholder="+58 412 0000000" />
                  </div>
                  <div class="col-12 col-sm-6">
                    <q-input v-model="profileForm.employeeCode" label="Código de empleado" outlined dense hide-bottom-space placeholder="EMP-001" />
                  </div>
                  <div class="col-12">
                    <q-input v-model="profileForm.position" label="Cargo / puesto" outlined dense hide-bottom-space placeholder="Ej. Gerente de Logística, Repartidor Senior" />
                  </div>
                  <div class="col-12">
                    <q-input v-model="profileForm.notes" label="Notas / observaciones" type="textarea" rows="2" outlined dense hide-bottom-space />
                  </div>
                </div>

                <div v-if="profileOk" class="lobo-banner lobo-banner--ok q-mt-sm">{{ profileOk }}</div>
                <div v-if="profileErr" class="lobo-banner lobo-banner--error q-mt-sm">{{ profileErr }}</div>

                <div class="row justify-end q-mt-md">
                  <button type="submit" class="fleet-btn-new" :disabled="savingProfile">
                    <q-icon name="save" /> {{ savingProfile ? 'Guardando…' : 'Guardar cambios' }}
                  </button>
                </div>
              </q-form>
            </section>
          </div>

          <div class="col-12 col-lg-5">
            <section class="fleet-glass-panel">
              <h2 class="fleet-section-title">
                Cambiar contraseña<span class="fleet-page-title-dot">.</span>
              </h2>
              <p class="lobo-muted text-caption q-mb-md">
                Usa una contraseña de al menos 8 caracteres para proteger tu cuenta.
              </p>

              <q-form @submit.prevent="savePassword" class="q-gutter-sm">
                <q-input
                  v-model="pwdForm.currentPassword"
                  label="Contraseña actual *"
                  :type="showPwd ? 'text' : 'password'"
                  outlined
                  dense
                  hide-bottom-space
                />
                <q-input
                  v-model="pwdForm.newPassword"
                  label="Nueva contraseña *"
                  :type="showPwd ? 'text' : 'password'"
                  outlined
                  dense
                  hide-bottom-space
                />
                <q-input
                  v-model="pwdForm.newPasswordConfirmation"
                  label="Confirmar nueva contraseña *"
                  :type="showPwd ? 'text' : 'password'"
                  outlined
                  dense
                  hide-bottom-space
                />
                <q-checkbox v-model="showPwd" label="Mostrar contraseñas" dense class="lobo-muted text-caption" />

                <div v-if="pwdOk" class="lobo-banner lobo-banner--ok q-mt-sm">{{ pwdOk }}</div>
                <div v-if="pwdErr" class="lobo-banner lobo-banner--error q-mt-sm">{{ pwdErr }}</div>

                <div class="row justify-end q-mt-md">
                  <button type="submit" class="fleet-btn-new" :disabled="savingPwd">
                    <q-icon name="lock_reset" /> {{ savingPwd ? 'Actualizando…' : 'Actualizar contraseña' }}
                  </button>
                </div>
              </q-form>
            </section>
          </div>
        </div>

        <!-- Zona de peligro -->
        <section class="fleet-glass-panel profile-danger-zone q-mt-md">
          <div class="row items-center justify-between q-col-gutter-md">
            <div class="col-12 col-md-8">
              <h2 class="fleet-section-title" style="color: #fca5a5">
                Eliminar o desactivar cuenta<span class="fleet-page-title-dot" style="color: #ef4444">.</span>
              </h2>
              <p class="lobo-muted text-caption q-mb-none">
                Esta acción cierra tu sesión y revoca el acceso inmediatamente. Si tu cuenta tiene pedidos o turnos registrados, se desactivará y anonimizará para conservar el historial operativo; de lo contrario se eliminará de forma permanente.
              </p>
            </div>
            <div class="col-12 col-md-4 row justify-md-end">
              <button type="button" class="profile-danger-btn" @click="openDeleteDialog">
                <q-icon name="delete_forever" /> Eliminar mi cuenta
              </button>
            </div>
          </div>
        </section>
      </StateView>
    </div>

    <!-- Confirmación de eliminación -->
    <q-dialog v-model="deleteOpen" persistent>
      <q-card class="fleet-modal-panel" style="width: 440px; max-width: 94vw">
        <q-card-section>
          <div class="fleet-modal-title" style="color: #fca5a5">
            Confirmar eliminación<span class="fleet-modal-title-dot" style="color: #ef4444">.</span>
          </div>
        </q-card-section>
        <q-card-section>
          <p class="lobo-muted text-caption q-mb-md">
            Ingresa tu contraseña actual para confirmar que deseas eliminar o desactivar tu cuenta.
          </p>
          <q-form @submit.prevent="confirmDelete" class="q-gutter-md">
            <q-input
              v-model="deletePassword"
              label="Contraseña actual *"
              type="password"
              outlined
              dense
              hide-bottom-space
              autofocus
            />
            <div v-if="deleteErr" class="lobo-banner lobo-banner--error">{{ deleteErr }}</div>
            <div class="row justify-end q-gutter-sm">
              <q-btn flat label="Cancelar" v-close-popup />
              <q-btn type="submit" color="negative" label="Confirmar eliminación" :loading="deleting" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, apiErrorMessage } from 'src/services/api'
import { useAuthStore, type User } from 'stores/auth'
import StateView from 'components/StateView.vue'

interface ProfileMetrics {
  totalOrders: number
  pendingOrders: number
  inProgressOrders: number
  completedOrders: number
}

const auth = useAuthStore()
const router = useRouter()

const loading = ref(true)
const error = ref('')
const metrics = ref<ProfileMetrics | null>(null)

const profileForm = reactive({
  fullName: '',
  email: '',
  phone: '',
  employeeCode: '',
  position: '',
  notes: '',
})
const savingProfile = ref(false)
const profileOk = ref('')
const profileErr = ref('')

const pwdForm = reactive({
  currentPassword: '',
  newPassword: '',
  newPasswordConfirmation: '',
})
const showPwd = ref(false)
const savingPwd = ref(false)
const pwdOk = ref('')
const pwdErr = ref('')

const deleteOpen = ref(false)
const deletePassword = ref('')
const deleting = ref(false)
const deleteErr = ref('')

const roleLabel = computed(
  () => ({ admin: 'Administrador', supervisor: 'Supervisor', driver: 'Conductor' })[auth.role ?? 'driver'],
)
const approvalLabel = computed(() => {
  const s = auth.user?.approvalStatus
  return s === 'approved' ? 'Activa' : s === 'pending' ? 'Pendiente' : 'Inactiva'
})
const initials = computed(() => {
  if (auth.user?.initials) return auth.user.initials
  const name = auth.user?.fullName || auth.user?.email || 'US'
  return name.slice(0, 2).toUpperCase()
})

function syncFormFromUser(u: User | null) {
  if (!u) return
  profileForm.fullName = u.fullName ?? ''
  profileForm.email = u.email ?? ''
  profileForm.phone = u.phone ?? ''
  profileForm.employeeCode = u.employeeCode ?? ''
  profileForm.position = u.position ?? ''
  profileForm.notes = u.notes ?? ''
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const payload = await auth.refreshProfile()
    metrics.value = payload.metrics ?? null
    syncFormFromUser(auth.user)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function saveProfile() {
  profileOk.value = ''
  profileErr.value = ''
  if (!profileForm.fullName.trim() || !profileForm.email.trim()) {
    profileErr.value = 'Nombre completo y correo son obligatorios.'
    return
  }
  savingProfile.value = true
  try {
    const { data } = await api.patch('/account/profile', {
      fullName: profileForm.fullName.trim(),
      email: profileForm.email.trim(),
      phone: profileForm.phone.trim() || null,
      employeeCode: profileForm.employeeCode.trim() || null,
      position: profileForm.position.trim() || null,
      notes: profileForm.notes.trim() || null,
    })
    const updated = data?.data?.user ?? data?.user
    if (updated) auth.setUser(updated as User)
    profileOk.value = data?.message || 'Perfil actualizado correctamente.'
  } catch (e) {
    profileErr.value = apiErrorMessage(e)
  } finally {
    savingProfile.value = false
  }
}

async function savePassword() {
  pwdOk.value = ''
  pwdErr.value = ''
  if (!pwdForm.currentPassword || !pwdForm.newPassword) {
    pwdErr.value = 'Completa tu contraseña actual y la nueva contraseña.'
    return
  }
  if (pwdForm.newPassword.length < 8) {
    pwdErr.value = 'La nueva contraseña debe tener al menos 8 caracteres.'
    return
  }
  if (pwdForm.newPassword !== pwdForm.newPasswordConfirmation) {
    pwdErr.value = 'La confirmación de contraseña no coincide.'
    return
  }
  savingPwd.value = true
  try {
    const { data } = await api.patch('/account/password', {
      currentPassword: pwdForm.currentPassword,
      newPassword: pwdForm.newPassword,
      newPasswordConfirmation: pwdForm.newPasswordConfirmation,
    })
    pwdOk.value = data?.message || 'Contraseña actualizada correctamente.'
    pwdForm.currentPassword = ''
    pwdForm.newPassword = ''
    pwdForm.newPasswordConfirmation = ''
  } catch (e) {
    pwdErr.value = apiErrorMessage(e)
  } finally {
    savingPwd.value = false
  }
}

function openDeleteDialog() {
  deletePassword.value = ''
  deleteErr.value = ''
  deleteOpen.value = true
}

async function confirmDelete() {
  deleteErr.value = ''
  if (!deletePassword.value) {
    deleteErr.value = 'Ingresa tu contraseña para confirmar.'
    return
  }
  deleting.value = true
  try {
    await api.delete('/account', { data: { password: deletePassword.value } })
    deleteOpen.value = false
    auth.clear()
    await router.push({ name: 'login' })
  } catch (e) {
    deleteErr.value = apiErrorMessage(e)
  } finally {
    deleting.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.profile-avatar {
  width: 54px;
  height: 54px;
  border-radius: 16px;
  background: linear-gradient(135deg, #2196f3, #1565c0);
  color: #fff;
  font-weight: 800;
  font-size: 1.15rem;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 24px rgba(33, 150, 243, 0.35);
  flex-shrink: 0;
}
.profile-badge {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
}
.profile-badge--role {
  background: rgba(33, 150, 243, 0.2);
  color: #90caf9;
  border: 1px solid rgba(33, 150, 243, 0.38);
}
.profile-badge--ok {
  background: rgba(74, 222, 128, 0.16);
  color: #86efac;
  border: 1px solid rgba(74, 222, 128, 0.35);
}
.profile-metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 767px) {
  .profile-metrics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.profile-metric-card {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 14px;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.profile-metric-label {
  font-size: 0.76rem;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.profile-metric-val {
  font-size: 1.5rem;
  font-weight: 800;
  color: #f8fafc;
}
.profile-danger-zone {
  border-color: rgba(239, 68, 68, 0.35) !important;
  background: rgba(239, 68, 68, 0.06) !important;
}
.profile-danger-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 12px;
  border: 1px solid rgba(239, 68, 68, 0.55);
  background: rgba(239, 68, 68, 0.16);
  color: #fecaca;
  font-weight: 700;
  font-size: 0.86rem;
  cursor: pointer;
  transition: background 0.18s ease;
}
.profile-danger-btn:hover {
  background: rgba(239, 68, 68, 0.28);
}
</style>
