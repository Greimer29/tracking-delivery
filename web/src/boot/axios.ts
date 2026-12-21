import { defineBoot } from '@quasar/app-vite'
import { api } from 'src/services/api'

export default defineBoot(({ app }) => {
  app.config.globalProperties.$api = api
})
