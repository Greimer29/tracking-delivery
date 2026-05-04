# Monorepo cleanup — 2026-05-04

Rama: `chore/cleanup-monorepo-environment`  
Alcance: compose, workspaces, backups, `web/.env*`, `vite.config.js`, scripts raíz (ver secciones finales).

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

## 4. TAREA F — Scripts `package.json` raíz (**aplicada** — ver §8)

Resumen de decisiones: sin `dev` / `dev:ui`; sin mobile/integrator; sin `docker:db:*` ni `dev:docker:*`; añadidos `logs`, `test:api`; se mantienen `dev:api`, `dev:bridge`, `dev:web`.

Backup antes de TAREA F: `_legacy_backup/cleanup_2026_05_04/package_json_pre_task_f.json`.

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

## 7. Pendientes (histórico)

- Tareas I/J y F quedaron aplicadas en repo (véase commits y §8).

---

## 8. Cierre — scripts antes/después, commits, pendientes

### 8.1 Tabla scripts `package.json` raíz

| Script | Antes (pre–TAREA F) | Después (aprobadas) |
|--------|----------------------|---------------------|
| `bootstrap` | incluía `bootstrap:mobile` | solo `bootstrap:api` + `bootstrap:web` |
| `bootstrap:mobile` | existía | **eliminado** |
| `dev`, `dev:ui` | existían (concurrently + wait-on) | **eliminados** |
| `up`, `down` | igual | igual |
| `logs` | no existía | `docker compose logs -f bridge` |
| `docker:db:migrate`, `docker:db:seed` | existían | **eliminados** |
| `dev:api`, `dev:web`, `dev:bridge` | existían | **mantenidos** |
| `dev:mobile`, `dev:integrator` | existían | **eliminados** |
| `dev:docker:*` | existían | **eliminados** |
| `test:api` | no existía | `npm --workspace api run test` |
| `build:*`, `open:web:android`, `lint`, `docker:api`, `docker:web` | existían | **mantenidos** |

### 8.2 Commits de esta limpieza (orden reciente)

Último commit de esta tarea: ver `git log -1 --oneline` (mensaje: `chore: limpiar scripts del package.json (eliminar referencias a mobile, integrator, docker dev)`).

Ejemplo de historial reciente a partir del merge de limpieza:

```
git log --oneline -5
```

### 8.3 Pendientes

1. **Push** al remoto cuando el usuario lo indique.
2. **Bridge en Docker:** diagnosticar `AggregateError` / `internalConnectMultiple` en logs del servicio `bridge` (no tratado en esta limpieza).
3. **Entregable B:** cuando corresponda, añadir servicio `web` al `docker-compose.yml` raíz.

### 8.4 Verificación TAREA F

- `npm run` lista los 17 scripts del set aprobado.
- `npm run logs --dry-run`: en npm actual **no** evita ejecutar el script; la comprobación segura del valor es `npm pkg get scripts.logs` → `"docker compose logs -f bridge"`.
