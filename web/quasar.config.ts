// Configuración Quasar (app-vite) de LoboGo — Fase 4.
// SPA servida por nginx (Docker) con proxy /api/ y /ws/; en Android
// Capacitor empaqueta dist/spa y la API se apunta con VITE_API_URL.
import { defineConfig } from '@quasar/app-vite'

export default defineConfig(() => {
  return {
    boot: ['axios', 'auth'],

    css: ['app.scss'],

    extras: ['material-icons'],

    build: {
      target: {
        browser: ['es2022', 'edge88', 'firefox78', 'chrome87', 'safari14'],
        node: 'node20',
      },
      vueRouterMode: 'history',
      typescript: {
        strict: true,
        vueShim: true,
      },
    },

    devServer: {
      port: 5173,
      open: false,
      proxy: {
        '/api': {
          target: process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:3333',
          changeOrigin: true,
        },
        '/ws': {
          target: process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:3333',
          ws: true,
          changeOrigin: true,
        },
      },
    },

    framework: {
      config: {
        dark: true,
        brand: {
          primary: '#2196f3',
          secondary: '#16181f',
          accent: '#38bdf8',
          dark: '#14161d',
          'dark-page': '#14161d',
          positive: '#22c55e',
          negative: '#f87171',
          info: '#38bdf8',
          warning: '#fbbf24',
        },
      },
      plugins: ['Notify', 'Dialog', 'Loading'],
    },

    animations: [],
  }
})
