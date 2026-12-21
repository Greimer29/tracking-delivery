import { defineStore } from 'pinia'
import { api, TOKEN_KEY, USER_KEY } from 'src/services/api'
import type { Role, User } from 'src/types/api'

interface AuthState {
  token: string | null
  user: User | null
}

function loadUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    token: localStorage.getItem(TOKEN_KEY),
    user: loadUser(),
  }),
  getters: {
    isAuthenticated: (s) => !!s.token && !!s.user,
    role: (s): Role | null => s.user?.role ?? null,
    isAdmin: (s) => s.user?.role === 'admin',
    isManager: (s) => s.user?.role === 'admin' || s.user?.role === 'supervisor',
    isDriver: (s) => s.user?.role === 'driver',
  },
  actions: {
    async login(email: string, password: string) {
      const { data } = await api.post('/auth/login', { email, password })
      const payload = data.data ?? data
      // Adonis devuelve el AccessToken serializado; normalizar a string.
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
        this.user = payload.user as User
        localStorage.setItem(USER_KEY, JSON.stringify(this.user))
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
