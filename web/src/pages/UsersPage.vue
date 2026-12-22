<template>
  <q-page class="fleet-shell">
    <div class="fleet-shell-inner fleet-shell-inner--wide">
      <div class="fleet-page-head">
        <div>
          <h1 class="fleet-page-title">Usuarios<span class="fleet-page-title-dot">.</span></h1>
          <p class="fleet-page-sub">
            {{ users.length }} cuentas · {{ pendingCount }} pendientes de aprobación
          </p>
        </div>
        <div class="fleet-head-actions">
          <q-input v-model="search" placeholder="Buscar nombre o correo…" outlined dense hide-bottom-space style="min-width: 220px" />
          <button type="button" class="fleet-btn-refresh" :disabled="loading" @click="load">
            <q-icon name="refresh" /> Actualizar
          </button>
          <button type="button" class="fleet-btn-new" @click="openCreate">
            <q-icon name="person_add" /> Nuevo usuario
          </button>
        </div>
      </div>

      <StateView :loading="loading" :error="error" :empty="!filteredUsers.length" empty-text="Sin usuarios" @retry="load">
        <q-table
          flat
          class="fleet-table-wrap"
          :rows="filteredUsers"
          :columns="columns"
          row-key="id"
          :pagination="{ rowsPerPage: 20 }"
        >
          <template #body-cell-user="props">
            <q-td :props="props">
              <div class="text-weight-bold text-white">{{ props.row.fullName || '—' }}</div>
              <div class="lobo-muted text-caption">{{ props.row.email }}</div>
            </q-td>
          </template>
          <template #body-cell-employee="props">
            <q-td :props="props">
              <div class="text-caption">{{ props.row.position || '—' }}</div>
              <div class="lobo-muted text-caption">
                <template v-if="props.row.employeeCode">{{ props.row.employeeCode }}</template>
                <template v-if="props.row.employeeCode && props.row.phone"> · </template>
                <template v-if="props.row.phone">{{ props.row.phone }}</template>
              </div>
            </q-td>
          </template>
          <template #body-cell-role="props">
            <q-td :props="props">
              <q-chip dense size="sm" :color="roleColor(props.row.role)" text-color="white">
                {{ roleLabel(props.row.role) }}
              </q-chip>
            </q-td>
          </template>
          <template #body-cell-status="props">
            <q-td :props="props">
              <span
                class="fleet-status"
                :class="props.row.approvalStatus === 'approved' ? 'fleet-status--active' : props.row.approvalStatus === 'pending' ? 'fleet-status--trip' : 'fleet-status--off'"
              >
                {{ statusLabel(props.row.approvalStatus) }}
              </span>
            </q-td>
          </template>
          <template #body-cell-actions="props">
            <q-td :props="props" class="text-right">
              <div class="row justify-end q-gutter-xs no-wrap">
                <q-btn v-if="props.row.approvalStatus !== 'approved'" flat dense size="sm" color="positive" icon="check_circle" @click="approveUser(props.row)">
                  <q-tooltip>Aprobar</q-tooltip>
                </q-btn>
                <q-btn flat dense size="sm" color="primary" icon="edit" @click="openEdit(props.row)">
                  <q-tooltip>Editar</q-tooltip>
                </q-btn>
                <q-btn v-if="props.row.id !== auth.user?.id" flat dense size="sm" color="negative" icon="delete" @click="openDelete(props.row)">
                  <q-tooltip>Eliminar / desactivar</q-tooltip>
                </q-btn>
              </div>
            </q-td>
          </template>
        </q-table>
      </StateView>
    </div>

    <!-- Crear / Editar usuario -->
    <q-dialog v-model="dialogOpen" persistent>
      <q-card class="fleet-modal-panel" style="width: 540px; max-width: 94vw">
        <q-card-section>
          <div class="fleet-modal-title">
            {{ editingUser ? 'Editar usuario' : 'Nuevo usuario' }}<span class="fleet-modal-title-dot">.</span>
          </div>
        </q-card-section>
        <q-card-section>
          <q-form @submit.prevent="saveUser" class="q-gutter-sm">
            <div class="row q-col-gutter-sm">
              <div class="col-12 col-sm-6">
                <q-input v-model="form.fullName" label="Nombre completo *" outlined dense hide-bottom-space />
              </div>
              <div class="col-12 col-sm-6">
                <q-input v-model="form.email" label="Correo electrónico *" type="email" outlined dense hide-bottom-space />
              </div>
              <div class="col-12 col-sm-6">
                <q-select v-model="form.role" label="Rol" outlined dense hide-bottom-space :options="roleOptions" emit-value map-options />
              </div>
              <div v-if="editingUser" class="col-12 col-sm-6">
                <q-select v-model="form.approvalStatus" label="Estado" outlined dense hide-bottom-space :options="statusOptions" emit-value map-options />
              </div>
              <div class="col-12 col-sm-6">
                <q-input v-model="form.phone" label="Teléfono" outlined dense hide-bottom-space />
              </div>
              <div class="col-12 col-sm-6">
                <q-input v-model="form.employeeCode" label="Código de empleado" outlined dense hide-bottom-space />
              </div>
              <div class="col-12">
                <q-input v-model="form.position" label="Cargo / puesto" outlined dense hide-bottom-space />
              </div>
              <div class="col-12">
                <q-input v-model="form.notes" label="Notas" outlined dense hide-bottom-space />
              </div>
              <div class="col-12 col-sm-6">
                <q-input
                  v-model="form.password"
                  :label="editingUser ? 'Nueva contraseña (opcional)' : 'Contraseña *'"
                  type="password"
                  outlined
                  dense
                  hide-bottom-space
                />
              </div>
              <div v-if="!editingUser" class="col-12 col-sm-6">
                <q-input v-model="form.passwordConfirmation" label="Confirmar contraseña *" type="password" outlined dense hide-bottom-space />
              </div>
            </div>
            <div v-if="dialogErr" class="lobo-banner lobo-banner--error q-mt-sm">{{ dialogErr }}</div>
            <div class="row justify-end q-gutter-sm q-mt-md">
              <q-btn flat label="Cancelar" v-close-popup />
              <q-btn type="submit" color="primary" label="Guardar" :loading="busy" />
            </div>
          </q-form>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Confirmar eliminación -->
    <q-dialog v-model="deleteOpen" persistent>
      <q-card class="fleet-modal-panel" style="width: 420px; max-width: 94vw">
        <q-card-section>
          <div class="fleet-modal-title" style="color: #fca5a5">
            Eliminar usuario<span class="fleet-modal-title-dot" style="color: #ef4444">.</span>
          </div>
        </q-card-section>
        <q-card-section>
          <p class="lobo-muted text-caption">
            ¿Deseas eliminar o desactivar a <strong>{{ deletingUser?.fullName || deletingUser?.email }}</strong>?
            Si tiene pedidos o turnos registrados, se desactivará y anonimizará para conservar el historial.
          </p>
          <div v-if="dialogErr" class="lobo-banner lobo-banner--error q-mt-sm">{{ dialogErr }}</div>
          <div class="row justify-end q-gutter-sm q-mt-md">
            <q-btn flat label="Cancelar" v-close-popup />
            <q-btn color="negative" label="Eliminar" :loading="busy" @click="confirmDelete" />
          </div>
        </q-card-section>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { api, apiErrorMessage, fmtDate } from 'src/services/api'
import { useAuthStore, type User } from 'stores/auth'
import StateView from 'components/StateView.vue'

const auth = useAuthStore()
const loading = ref(true)
const error = ref('')
const users = ref<User[]>([])
const search = ref('')
const pendingCount = computed(() => users.value.filter((u) => u.approvalStatus === 'pending').length)

const filteredUsers = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return users.value
  return users.value.filter(
    (u) =>
      (u.fullName ?? '').toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.employeeCode ?? '').toLowerCase().includes(q),
  )
})

const columns = [
  { name: 'user', label: 'Usuario', field: 'email', align: 'left' as const },
  { name: 'employee', label: 'Empleado', field: 'position', align: 'left' as const },
  { name: 'role', label: 'Rol', field: 'role', align: 'left' as const },
  { name: 'status', label: 'Estado', field: 'approvalStatus', align: 'left' as const },
  { name: 'createdAt', label: 'Alta', field: (r: User) => fmtDate(r.createdAt), align: 'left' as const },
  { name: 'actions', label: 'Acciones', field: 'id', align: 'right' as const },
]

const roleOptions = [
  { label: 'Administrador', value: 'admin' },
  { label: 'Supervisor', value: 'supervisor' },
  { label: 'Conductor', value: 'driver' },
]
const statusOptions = [
  { label: 'Aprobado', value: 'approved' },
  { label: 'Pendiente', value: 'pending' },
  { label: 'Rechazado / Inactivo', value: 'rejected' },
]

const roleLabel = (r: string) => ({ admin: 'Admin', supervisor: 'Supervisor', driver: 'Conductor' })[r] ?? r
const roleColor = (r: string) => (r === 'admin' ? 'primary' : r === 'supervisor' ? 'indigo' : 'teal')
const statusLabel = (s: string) => ({ approved: 'Aprobado', pending: 'Pendiente', rejected: 'Inactivo' })[s] ?? s

const dialogOpen = ref(false)
const editingUser = ref<User | null>(null)
const deleteOpen = ref(false)
const deletingUser = ref<User | null>(null)
const busy = ref(false)
const dialogErr = ref('')

const form = reactive({
  fullName: '',
  email: '',
  role: 'driver',
  approvalStatus: 'approved',
  phone: '',
  employeeCode: '',
  position: '',
  notes: '',
  password: '',
  passwordConfirmation: '',
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get('/admin/users')
    users.value = data.data ?? []
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingUser.value = null
  dialogErr.value = ''
  Object.assign(form, {
    fullName: '',
    email: '',
    role: 'driver',
    approvalStatus: 'approved',
    phone: '',
    employeeCode: '',
    position: '',
    notes: '',
    password: '',
    passwordConfirmation: '',
  })
  dialogOpen.value = true
}

function openEdit(u: User) {
  editingUser.value = u
  dialogErr.value = ''
  Object.assign(form, {
    fullName: u.fullName ?? '',
    email: u.email,
    role: u.role,
    approvalStatus: u.approvalStatus,
    phone: u.phone ?? '',
    employeeCode: u.employeeCode ?? '',
    position: u.position ?? '',
    notes: u.notes ?? '',
    password: '',
    passwordConfirmation: '',
  })
  dialogOpen.value = true
}

async function saveUser() {
  dialogErr.value = ''
  busy.value = true
  try {
    if (editingUser.value) {
      const body: Record<string, unknown> = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        role: form.role,
        approvalStatus: form.approvalStatus,
        phone: form.phone.trim() || null,
        employeeCode: form.employeeCode.trim() || null,
        position: form.position.trim() || null,
        notes: form.notes.trim() || null,
      }
      if (form.password) body.password = form.password
      await api.patch(`/admin/users/${editingUser.value.id}`, body)
    } else {
      await api.post('/admin/users', {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        role: form.role,
        phone: form.phone.trim() || null,
        employeeCode: form.employeeCode.trim() || null,
        position: form.position.trim() || null,
        notes: form.notes.trim() || null,
        password: form.password,
        passwordConfirmation: form.passwordConfirmation,
      })
    }
    dialogOpen.value = false
    await load()
  } catch (e) {
    dialogErr.value = apiErrorMessage(e)
  } finally {
    busy.value = false
  }
}

async function approveUser(u: User) {
  try {
    await api.post(`/admin/users/${u.id}/approve`)
    await load()
  } catch (e) {
    error.value = apiErrorMessage(e)
  }
}

function openDelete(u: User) {
  deletingUser.value = u
  dialogErr.value = ''
  deleteOpen.value = true
}

async function confirmDelete() {
  if (!deletingUser.value) return
  busy.value = true
  dialogErr.value = ''
  try {
    await api.delete(`/admin/users/${deletingUser.value.id}`)
    deleteOpen.value = false
    await load()
  } catch (e) {
    dialogErr.value = apiErrorMessage(e)
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>
