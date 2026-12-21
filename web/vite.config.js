import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // API local por defecto; sobrescribible con VITE_PROXY_TARGET en web/.env.
  const apiTarget = env.VITE_PROXY_TARGET || 'http://127.0.0.1:3333'

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: Number(process.env.VITE_DEV_PORT || 5173),
      strictPort: true,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true },
        '/ws': { target: apiTarget, ws: true },
      },
    },
    preview: {
      host: '0.0.0.0',
      port: Number(process.env.VITE_PREVIEW_PORT || 4173),
      strictPort: true,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true },
        '/ws': { target: apiTarget, ws: true },
      },
    },
  }
})
