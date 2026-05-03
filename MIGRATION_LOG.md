# MIGRATION_LOG

## 2026-05-03 16:48 (UTC-4) - Fase 0 iniciada

### Estado inicial de trabajo

- Rama activa: `refactor/single-source-of-truth`
- Workspace: `c:\gapg\Proyects\tracking-delivery`
- Objetivo: migrar a arquitectura con Railway como unica fuente de verdad y bridge local ETL.

### Mapa de estructura del proyecto

- `api/`: backend AdonisJS (modelos, servicios, comandos `ace`, scheduler, migraciones, rutas API).
- `web/`: frontend React + Vite + Capacitor (incluye carpeta `web/android` para build movil).
- `integrator/`: integrador adicional con variables de entorno SQL Server/MySQL.
- `docs/`: runbooks y documentos de despliegue.
- `docker-compose*.yml`: entornos local/dev/internal.

## Inventario tecnico (Fase 0)

### 1) Modelos/entidades de Adonis

Modelos en `api/app/models/`:

- `user.ts`
- `vehicle.ts`
- `vehicle_expense.ts`
- `driver_shift.ts`
- `tracking_order.ts`
- `tracking_order_item.ts`
- `tracking_order_observation.ts`
- `tracking_order_location.ts`
- `tracking_public_event.ts`

Entidad de schema tipado (sin archivo en `app/models`):

- `sync_job_leases` (definida en `api/database/schema.ts`, usada por `api/app/services/sadev_auto_sync_lease_service.ts`).

### 2) Comandos `ace` relacionados con sync

En `api/commands/`:

- `sync:sadev` -> `sync_sadev.ts`
- `sync:public-events` -> `sync_public_events.ts`
- `reconcile:public-tracking` -> `reconcile_public_tracking.ts`
- `repush:full-public` -> `repush_full_public.ts`
- `repush:order-public` -> `repush_order_public.ts`

Scheduler actual (`api/start/scheduler.ts`):

- Programa `sync:sadev` (SADEV -> MySQL)
- Programa `sync:public-events` (outbox local -> API publica)
- Programa `reconcile:public-tracking` (pull API publica -> local)

### 3) Endpoints actuales

Ruta base API: `/api/v1`

- `POST /api/v1/auth/signup`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/account/profile`
- `GET /api/v1/tracking/sadev`
- `GET /api/v1/tracking/sadev/pedidos`
- `POST /api/v1/tracking/pedidos/sync`
- `POST /api/v1/tracking/pedidos/claim`
- `POST /api/v1/tracking/pedidos/complete`
- `POST /api/v1/tracking/pedidos/:numeroDocumento/location`
- `PATCH /api/v1/tracking/pedidos/transport-reaction`
- `PATCH /api/v1/tracking/pedidos/:numeroDocumento/destination`
- `DELETE /api/v1/tracking/pedidos/transport-observations/:id`
- `GET /api/v1/tracking/pedidos/:numeroDocumento/transport-observations`
- `POST /api/v1/tracking/pedidos/:numeroDocumento/transport-observations`
- `GET /api/v1/tracking/pedidos/stored`
- `GET /api/v1/tracking/pedidos/dashboard`
- `GET /api/v1/tracking/pedidos/:numeroDocumento/destination-preview`
- `GET /api/v1/tracking/pedidos/:numeroDocumento/live-location`
- `GET /api/v1/admin/users`
- `POST /api/v1/admin/users`
- `POST /api/v1/admin/users/:id/approve`
- `POST /api/v1/admin/users/:id/reject`
- `GET /api/v1/admin/stats/users`
- `GET /api/v1/fleet/stats`
- `GET /api/v1/fleet/shifts/active`
- `GET /api/v1/fleet/shifts/current`
- `POST /api/v1/fleet/shifts/start`
- `POST /api/v1/fleet/shifts/end`
- `GET /api/v1/fleet/vehicles/:id/panel`
- `PATCH /api/v1/fleet/vehicles/:id/status`
- `POST /api/v1/fleet/vehicles`
- `POST /api/v1/fleet/expenses`
- `POST /api/v1/public/events`
- `GET /api/v1/public/orders/:numeroDocumento/location`
- `GET /api/v1/public/orders/:numeroDocumento/timeline`
- `GET /api/v1/public/orders/locations/changed`
- `GET /api/v1/public/events/changed`
- `GET /api/v1/public/events/changed-outbound`
- `GET /api/v1/public/metrics`

Endpoint adicional fuera de prefijo:

- `GET /`

### 4) Configuracion de base de datos (local y Railway)

Configuracion central:

- Archivo: `api/config/database.ts`
- Conexion por defecto: `mysql_tracking`
- Driver principal: `mysql2`
- Variables: `MYSQL_TRACKING_HOST`, `MYSQL_TRACKING_PORT`, `MYSQL_TRACKING_DATABASE`, `MYSQL_TRACKING_USER`, `MYSQL_TRACKING_PASSWORD`, `MYSQL_TRACKING_SSL`
- Conexion SQLite tambien esta declarada, pero no es default.

Observaciones de entorno:

- Entorno local (`api/.env`) apunta MySQL local `127.0.0.1:3306`.
- Plantilla Railway (`api/.env.railway.example`) confirma despliegue publico con MySQL en Railway y sync publico desactivable.

### 5) Variables de entorno usadas (`api/start/env.ts`)

Node/App/session/CORS:

- `NODE_ENV`, `PORT`, `HOST`, `LOG_LEVEL`
- `APP_KEY`, `APP_URL`
- `SESSION_DRIVER`
- `CORS_ORIGIN`, `CORS_ALLOW_LAN`

SQL Server corporativo:

- `SQLSERVER_HOST`, `SQLSERVER_PORT`, `SQLSERVER_DATABASE`, `SQLSERVER_USER`, `SQLSERVER_PASSWORD`, `SQLSERVER_ENCRYPT`
- `SQLSERVER_SCHEMA`
- `SQLSERVER_TABLE_SADEV`, `SQLSERVER_TABLE_SAFACT`, `SQLSERVER_TABLE_SAITEMFACT`, `SQLSERVER_TABLE_SADEPO`, `SQLSERVER_TABLE_SAPROD`
- `SQLSERVER_SKIP_SAPROD_JOIN`, `SQLSERVER_SKIP_ITEM_LINES`
- `SQLSERVER_SADEV_PUSH_COMPLETION_ENABLED`, `SQLSERVER_SADEV_DELIVERED_STATUS`
- `SQLSERVER_SADEV_SYNC_SKIP_DELIVERED`
- `SQLSERVER_SADEV_PUSH_SYNCED_STATUS_ENABLED`, `SQLSERVER_SADEV_SYNCED_STATUS`, `SQLSERVER_SADEV_SYNC_SKIP_HANDOFF`
- `SQLSERVER_SADEPO_COL_LATITUD`, `SQLSERVER_SADEPO_COL_LONGITUD`
- `SQLSERVER_SADEPO_OMIT_LATITUD`, `SQLSERVER_SADEPO_OMIT_LONGITUD`, `SQLSERVER_SADEPO_OMIT_COORDS`
- `SQLSERVER_SADEPO_COL_CODUBIC`, `SQLSERVER_SADEPO_COL_DESCRIP`, `SQLSERVER_SADEPO_COL_DIRECCION`
- `SQLSERVER_SADEPO_OMIT_DESCRIP`, `SQLSERVER_SADEPO_OMIT_DIRECCION`

Scheduler SADEV:

- `SADEV_AUTO_SYNC_ENABLED`, `SADEV_AUTO_SYNC_CRON`, `SADEV_AUTO_SYNC_LIMIT`
- `SADEV_AUTO_SYNC_PENDING_STATUSES`
- `SADEV_AUTO_SYNC_DISTRIBUTED_LOCK`, `SADEV_AUTO_SYNC_LEASE_TTL_SECONDS`

MySQL tracking:

- `MYSQL_TRACKING_HOST`, `MYSQL_TRACKING_PORT`, `MYSQL_TRACKING_DATABASE`, `MYSQL_TRACKING_USER`, `MYSQL_TRACKING_PASSWORD`, `MYSQL_TRACKING_SSL`

Sync/public tracking:

- `PUBLIC_TRACKING_BASE_URL`, `PUBLIC_TRACKING_API_KEY`, `PUBLIC_TRACKING_SIGNING_SECRET`, `PUBLIC_TRACKING_ACCEPT_UNSIGNED`, `PUBLIC_TRACKING_WS_PORT`
- `PUBLIC_SYNC_OUTBOUND_ENABLED`, `PUBLIC_SYNC_IMMEDIATE_FLUSH`, `PUBLIC_SYNC_IMMEDIATE_FLUSH_LIMIT`, `PUBLIC_SYNC_OUTBOUND_CRON`, `PUBLIC_SYNC_OUTBOUND_LIMIT`
- `PUBLIC_SYNC_RECONCILE_ENABLED`, `PUBLIC_SYNC_RECONCILE_CRON`, `PUBLIC_SYNC_RECONCILE_LOOKBACK_SECONDS`, `PUBLIC_SYNC_RECONCILE_LIMIT`
- `PUBLIC_SYNC_HTTP_TIMEOUT_MS`, `PUBLIC_SYNC_HTTP_RETRIES`, `PUBLIC_SYNC_HTTP_RETRY_BASE_MS`
- `GOOGLE_MAPS_GEOCODING_API_KEY`

### 6) Archivos relacionados a outbox/inbox, eventos, comandos, LWW, idempotencia

Outbox/inbox/eventos:

- `api/app/models/tracking_public_event.ts`
- `api/database/migrations/1770400000000_create_public_tracking_tables.ts`
- `api/app/services/tracking_public_event_service.ts`
- `api/app/services/tracking_public_event_contract.ts`
- `api/app/controllers/public_tracking_controller.ts`
- `api/app/services/tracking_public_sync_service.ts`
- `api/app/services/tracking_public_reconcile_service.ts`
- `api/app/services/tracking_public_signature_service.ts`
- `api/app/services/tracking_public_realtime_hub_service.ts`
- `api/tests/unit/tracking_public_event_contract.spec.ts`
- `api/app/services/tracking_order_sync_event_payload.ts`

Eventos mencionados (`order_synced`, `vehicle_upserted`, etc.):

- Tipos definidos en `api/app/services/tracking_public_event_contract.ts`
- Emision/consumo y estados en `api/app/services/tracking_public_event_service.ts`
- Endpoints de ingest/delta en `api/app/controllers/public_tracking_controller.ts`

Comandos de sync/repush:

- `api/commands/sync_public_events.ts`
- `api/commands/reconcile_public_tracking.ts`
- `api/commands/sync_sadev.ts`
- `api/commands/repush_full_public.ts`
- `api/commands/repush_order_public.ts`
- Programacion en `api/start/scheduler.ts`

Last-Write-Wins:

- Funcion `lwwShouldApply(...)` y su aplicacion en `api/app/services/tracking_public_event_service.ts`

Idempotencia:

- `event_id` unico en `tracking_public_events` (migracion `1770400000000_create_public_tracking_tables.ts`)
- Contrato y claves de idempotencia en `api/app/services/tracking_public_event_contract.ts`
- Controles en ingest/procesamiento dentro de `api/app/services/tracking_public_event_service.ts`

### 7) Estado de backups (Fase 0)

Carpeta de respaldo creada:

- `_legacy_backup/`

Backup MySQL local generado:

- `_legacy_backup/mysql_local_20260503_164738.sql` (286706 bytes)
- `_legacy_backup/mysql_local_20260503_164743.sql` (286706 bytes)

Backup MySQL Railway:

- Pendiente (no hay credenciales/host de MySQL Railway en repo local para ejecutar `mysqldump` de forma verificable).

## Checklist de verificacion Fase 0

- [x] Rama `refactor/single-source-of-truth` creada
- [x] `MIGRATION_LOG.md` creado con inventario
- [x] Backup de MySQL local generado y con tamano > 0 bytes
- [x] Excepcion aprobada por usuario: omitir backup Railway antiguo (entorno de pruebas descartado)
- [ ] Reporte final de Fase 0 aprobado para continuar a Fase 1

## 2026-05-03 16:58 (UTC-4) - Decision de entorno Railway

- Usuario confirma descartar Railway antiguo de pruebas.
- Usuario confirma que creara un proyecto nuevo (API + MySQL).
- Se registra excepcion formal: no se respalda Railway antiguo.
- Se crea `_legacy_backup/data_diff_report.md` con este contexto.

## 2026-05-03 17:04 (UTC-4) - Implementacion Fase 2/Fase 3

Cambios aplicados:

- Nuevo servicio bridge:
  - `api/app/services/bridge_service.ts`
  - Cola de fallos en `_bridge_queue/failed_invoices.json`
  - Estado de sync en `_bridge_queue/state.json`
  - Log en `storage/logs/bridge.log`
- Nuevo comando `ace bridge:run`:
  - `api/commands/bridge_run.ts`
- Nuevo endpoint idempotente para ingreso corporativo en Railway:
  - `POST /api/v1/internal/orders/from-corporate`
  - Controlador: `api/app/controllers/internal_corporate_orders_controller.ts`
  - Ruta agregada en `api/start/routes.ts`
- Variables nuevas de entorno bridge/internal:
  - `BRIDGE_RAILWAY_BASE_URL`
  - `BRIDGE_RAILWAY_API_KEY`
  - `BRIDGE_INTERVAL_SECONDS`
  - `BRIDGE_PULL_LIMIT`
  - `BRIDGE_MAX_RETRIES`
  - `CORP_BRIDGE_API_KEY`
- Scheduler legacy desactivado para sync bidireccional:
  - `api/start/scheduler.ts`
- Scripts actualizados:
  - `api/package.json` (`bridge`)
  - `package.json` raiz (`dev:bridge`)
- Docker Compose actualizado para servicio `bridge`:
  - `docker-compose.yml`
  - `docker-compose.dev.yml`
- Configuracion web orientada a Railway:
  - `web/.env`
  - `web/.env.production`
  - `web/.env.example`
- Plantillas env API actualizadas:
  - `api/.env.example`
  - `api/.env.railway.example`

Legacy movido a `_legacy_backup/api_commands/` y eliminado de `api/commands/`:

- `sync_sadev.ts`
- `sync_public_events.ts`
- `reconcile_public_tracking.ts`
- `repush_full_public.ts`
- `repush_order_public.ts`

## Verificaciones ejecutadas

- `npm run typecheck` en `api`: OK
- `npm run build` en `api`: OK
- `npm run build` en `web`: OK
- `npm test` en `api`: OK (8/8)

## 2026-05-03 17:16 (UTC-4) - Cierre de ejecución técnica

Resumen de estado por fase:

- Fase 0: completada con excepción aprobada para Railway antiguo de pruebas.
- Fase 1: documentada en `_legacy_backup/data_diff_report.md` para Railway nuevo (inicialización en limpio).
- Fase 2: frontend orientado a Railway (`web/.env.example`) y configuraciones locales ajustadas.
- Fase 3: bridge operativo implementado (`bridge:run`) y endpoint interno corporativo creado.
- Fase 4: documentación actualizada (`README.md`, `ARCHITECTURE.md`, `MIGRATION_REPORT.md`).

Pendientes operativos fuera de este repositorio:

- Provisionar MySQL y API del Railway nuevo.
- Configurar credenciales finales (`CORP_BRIDGE_API_KEY`, `BRIDGE_RAILWAY_API_KEY`, `MYSQL_TRACKING_*`).
- Ejecutar validación end-to-end en entorno real.

## 2026-05-03 17:21 (UTC-4) - Estado de Git remoto API

- Repositorio `api`:
  - rama `refactor/single-source-of-truth` creada y push exitoso a `origin`.
  - URL sugerida por GitHub para PR:
    - `https://github.com/Greimer29/lobo-go-api/pull/new/refactor/single-source-of-truth`
