import { defineRouter } from '@quasar/app-vite'
import { createMemoryHistory, createRouter, createWebHistory } from 'vue-router'
import routes from './routes'
import { useAuthStore } from 'stores/auth'
import type { Role } from 'src/types/api'

export default defineRouter(() => {
  const createHistory = process.env.SERVER ? createMemoryHistory : createWebHistory
  const router = createRouter({
    history: createHistory(process.env.VUE_ROUTER_BASE),
    routes,
    scrollBehavior: () => ({ left: 0, top: 0 }),
  })

  router.beforeEach((to) => {
    const auth = useAuthStore()
    const defaultRoute = auth.isManager ? { name: 'dashboard' } : { name: 'orders' }
    if (to.meta.public) {
      if (to.name === 'login' && auth.isAuthenticated) return defaultRoute
      return true
    }
    if (!auth.isAuthenticated) {
      return { name: 'login', query: { redirect: to.fullPath } }
    }
    if (to.path === '/' || to.name === 'home') {
      return defaultRoute
    }
    const roles = to.meta.roles as Role[] | undefined
    if (roles && auth.role && !roles.includes(auth.role)) {
      return { name: 'orders' }
    }
    return true
  })

  return router
})
