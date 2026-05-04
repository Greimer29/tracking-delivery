# Monorepo cleanup — 2026-05-04

Rama: `chore/cleanup-monorepo-environment`  
Alcance: configuración, compose, backups; **sin** cambios aún en `web/.env`, `web/.env.production`, `web/.env.example` ni `web/vite.config.js` (pendiente de aprobación tras tabla de variables TAREA C).

## 1. Eliminado / movido a backup

| Elemento | Destino |
|----------|---------|
| `integrator/` | `_legacy_backup/cleanup_2026_05_04/integrator_backup/integrator` |
| `docker-compose.dev.yml` | `_legacy_backup/cleanup_2026_05_04/docker_backup/docker-compose.dev.yml` |
| `docker-compose.internal.yml` | `_legacy_backup/cleanup_2026_05_04/docker_backup/docker-compose.internal.yml` |
| `docker-compose.yml` (anterior) | `_legacy_backup/cleanup_2026_05_04/docker_backup/docker-compose-pre-cleanup.yml` |
| `package.json` (pre-cambio workspaces) | `_legacy_backup/cleanup_2026_05_04/package_json_pre_cleanup.json` |

## 2. Workspace `package.json`

- **Antes:** `["api", "web", "mobile", "integrator"]`
- **Después:** `["api", "web"]`

## 3. TAREA C — Tabla de variables Vite (grep en `web/src`)

| Variable | ¿Usada en código? | Acción propuesta |
|----------|-------------------|------------------|
| `VITE_APP_ENV` | **No** (`import.meta.env` — 0 coincidencias en `web/src`) | Eliminar de `.env` / `.env.example`; en `.env.production` no estaba en el archivo leído salvo si se añadió aparte |
| `VITE_API_BASE_URL` | **Sí** (`web/src/lib/api.js`) | Mantener → `https://lobo-go-api-production.up.railway.app` |
| `VITE_CORPORATE_SYNC_ENABLED` | **Sí** (`web/src/pages/PedidosPage.jsx`) | Mantener → `false` |
| `VITE_PUBLIC_TRACKING_WS_URL` | **Sí** (`web/src/pages/OrderLiveMapPage.jsx`) | Mantener → `wss://lobo-go-api-production.up.railway.app/ws/public-tracking` |
| `VITE_PROXY_TARGET` | **No en `web/src`**. Usada en `web/vite.config.js` (`process.env.VITE_PROXY_TARGET`). Texto de ayuda en `api.js` menciona el nombre. | Quitar de archivos `.env`; decisión aparte sobre quitar proxy en Vite (TAREA J) |
| `VITE_WS_URL` | **No** (0 en `web/src`) | Eliminar de `.env*` |
| `VITE_GOOGLE_MAPS_API_KEY` | **Sí** (`web/src/lib/googleMapsLoader.js`) | Mantener valor actual |

**Extra (no estaba en la lista original):** `VITE_API_LOGS` se usa en `web/src/lib/api.js`. No aparece en `web/.env` actual; opcional documentar en `.env.example`.

## 4. TAREA F — Scripts `package.json` raíz (propuesta; **no aplicada** en este commit)

| Script actual | Propuesta |
|-----------------|-----------|
| `up`, `down` | Mantener; añadir `logs`: `docker compose logs -f bridge` |
| `dev:web` | Cambiar a `npm --workspace web run dev` o `cd web && npm run dev` según preferencia |
| `bootstrap:*`, `bootstrap:mobile` | Eliminar o acotar sin mobile |
| `dev`, `dev:ui`, `dev:api`, `dev:bridge` | Revisar: stack ya no es api+mysql local por defecto |
| `dev:mobile`, `dev:integrator` | Eliminar |
| `docker:db:migrate`, `docker:db:seed` | Eliminar (sin servicio `api` en compose raíz) |
| `dev:docker:*` | Eliminar (compose dev movido a backup) |
| `test:api` | Añadir: `npm --workspace api run test` (existe `test` en `api/package.json`) |

**Confirmación del usuario requerida** antes de editar la sección `scripts`.

## 5. `api/.env` (TAREA K)

Comando:

`Select-String -Path api\.env -Pattern "^(MYSQL_TRACKING|PUBLIC_SYNC|PUBLIC_TRACKING|SADEV_AUTO_SYNC|CORP_BRIDGE_API_KEY)"`

**Resultado:** ninguna línea (vacío).

## 6. Validación Docker (TAREA L)

### L.2 `docker compose build bridge`

Ver salida completa en terminal (éxito, imagen `tracking-delivery-bridge:latest`).

### L.3 `docker compose up -d bridge` / `ps` / `logs`

- Aviso de **contenedores huérfanos** del compose anterior (`api`, `mysql`, `web`). Se resolvió con `docker compose down --remove-orphans` (paró y eliminó esos contenedores).
- Logs recientes del `bridge`: `AggregateError` / `internalConnectMultiple` (fallo de red hacia SQL Server u otro host; no indica fallo del build de imagen).

### L.4 `docker compose down --remove-orphans`

Ejecutado; contenedores del proyecto eliminados.

## 7. Pendientes

- Aprobar tabla TAREA C → aplicar **TAREA I** (`.env` web) e **TAREA J** (`vite.config.js`).
- Aprobar **TAREA F** → actualizar scripts en `package.json` raíz.
- `git push` cuando el usuario ordene.
- Tras Entregable B: opcional servicio `web` en `docker-compose.yml`.
- Volver a levantar solo `bridge` cuando la red/SQL Server corporativo estén accibles desde Docker; si persisten `AggregateError`, revisar firewall, `host.docker.internal` y credenciales en `api/.env`.
