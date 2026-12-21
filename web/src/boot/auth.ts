import { defineBoot } from '@quasar/app-vite'
import { setUnauthorizedHandler } from 'src/services/api'
import { useAuthStore } from 'stores/auth'

export default defineBoot(({ router }) => {
  setUnauthorizedHandler(() => {
    const auth = useAuthStore()
    if (auth.isAuthenticated) {
      auth.clear()
      void router.push({ name: 'login', query: { expired: '1' } })
    }
  })
})
