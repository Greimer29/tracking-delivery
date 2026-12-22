import { defineStore } from 'pinia'
import { api, TOKEN_KEY, USER_KEY } from 'src/services/api'

export type Role = 'admin' | 'supervisor' | 'driver'

export interface User {
  id: number
  fullName: string | null
  email: string
  role: Role
  approvalStatus: string
  avatarUrl?: string | null
  phone?: string | null
  employeeCode?: string | null
  position?: string | null
  notes?: string | null
  initials?: string
  createdAt?: string | null
}

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem(TOKEN_KEY) as string | null,
    user: readStoredUser(),
  }),
  getters: {
    isAuthenticated: (s) => Boolean(s.token && s.user),
    role: (s): Role | null => s.user?.role ?? null,
    isAdmin: (s) => s.user?.role === 'admin',
    isManager: (s) => s.user?.role === 'admin' || s.user?.role === 'supervisor',
    isDriver: (s) => s.user?.role === 'driver',
  },
  actions: {
    setUser(user: User) {
      this.user = user
      localStorage.setItem(USER_KEY, JSON.stringify(user))
    },
    async login(email: string, password: string) {
      const { data } = await api.post('/auth/login', { email, password })
      const payload = data.data ?? data
      const token = typeof payload.token === 'string' ? payload.token : payload.token?.token
      if (!token || !payload.user) throw new Error('Respuesta de login inesperada')
      this.token = token
      this.user = payload.user as User
      localStorage.setItem(TOKEN_KEY, token)
      localStorage.setItem(USER_KEY, JSON.stringify(this.user))
    },
    async refreshProfile() {
      const { data } = await api.get('/account/profile')
      const payload = data.data ?? data
      if (payload.user) {
        this.setUser(payload.user as User)
      }
      return payload
    },
    async logout() {
      try {
        await api.post('/auth/logout')
      } catch {
        // La sesión local se limpia igual.
      }
      this.clear()
    },
    clear() {
      this.token = null
      this.user = null
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
    },
  },
})
