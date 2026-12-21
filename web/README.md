# LoboGo Web / Android

Vue 3 (`<script setup lang="ts">`) + Quasar v2 (`@quasar/app-vite`) + Pinia +
Vue Router + Axios, empaquetado para Android con Capacitor 8
(`appId: com.lobo.trackingdelivery`).

## Desarrollo

Desde la raíz del monorepo (recomendado, levanta API + web):

```bash
npm install
npm run dev          # API :3333 + web :5173 (proxy /api y /ws)
```

Solo web: `npm run dev:web` (necesita la API aparte en :3333).

## Build

```bash
npm run build:web    # genera web/dist/spa
npm run preview --workspace=web   # sirve dist/spa con fallback SPA
```

En Docker, `web/Dockerfile` construye el SPA y nginx lo sirve con proxy
`/api/` y `/ws/` hacia la API y fallback a `index.html` (rutas como
`/track/:token` funcionan al recargar).

## Variables

Ver `web/.env.example`. Resumen:

- `VITE_API_URL`: origen de la API sin `/api/v1`. Vacío = mismo origen
  (proxy nginx/Vite). En Android debe ser un host alcanzable, p. ej.
  `http://192.168.1.10:3333`.
- `VITE_PUBLIC_TRACKING_WS_URL`: opcional; por defecto el WebSocket se
  deriva del origen/API (`/ws/public-tracking`).
- `VITE_PROXY_TARGET`: destino del proxy de Vite en desarrollo.

## Android (Capacitor 8)

```bash
VITE_API_URL=http://TU_HOST:3333 npm run build:web
npm run cap:sync --workspace=web     # copia dist/spa a android/
npm run open:web:android             # abre Android Studio
# o todo junto: npm run build:web:android
```

APK debug: en Android Studio, Build → Build APK(s), o
`cd web/android && ./gradlew assembleDebug`. Nunca commitees keystores ni
`keystore.properties`. El GPS en segundo plano (`@capgo/background-geolocation`)
y el mapa MapLibre/ORS son Fase 5; hoy la ubicación se comparte con la app
abierta desde el detalle del pedido.

## Pantallas

Login con guards por rol, Pedidos (disponibles/míos, claim con feedback 409,
detalle, pedido manual standalone, enlace público, reacción del gerente),
Mi turno (conductor), Flota y combustible (CRUD, recargas, calibración,
historial), Reportes (admin/supervisor), Configurar ERP (admin) y
seguimiento público `/track/:token` sin login (tiempo real por WebSocket,
contenedor de mapa listo para Fase 5).
