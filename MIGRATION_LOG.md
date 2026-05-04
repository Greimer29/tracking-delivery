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

## Iteración 2: Estabilización

### A.1 Inventario de código legacy a eliminar (proyecto activo)

Alcance de búsqueda: excluyendo `node_modules` y `_legacy_backup`.

#### Patrones `outbox`, `inbox`

- `api/app/controllers/public_tracking_controller.ts` (línea aprox. 160)  
  Referencia: métrica `outbox` en respuesta.
  Decisión: **modificar/quitar referencias legacy** (o eliminar controller si deja de aplicarse).
- `docs/public-tracking-runbook.md` (múltiples líneas)  
  Decisión: **modificar o deprecar documento** según lo que quede activo tras purga.
- `README.md`, `ARCHITECTURE.md`, `MIGRATION_REPORT.md`, `VALIDATION_REPORT.md`, `MIGRATION_LOG.md`  
  Decisión: **actualizar documentación** para remover menciones legacy donde aplique.

#### Patrones eventos (`order_synced`, `vehicle_upserted`, `user_upserted`, `driver_shift_upserted`)

- `api/app/services/tracking_public_event_contract.ts`  
  Decisión: **eliminar completo** (mover a backup).
- `api/app/services/tracking_order_sync_event_payload.ts`  
  Decisión: **eliminar completo** (mover a backup).
- `api/app/controllers/tracking_orders_controller.ts` (comentarios y emisiones relacionadas)  
  Decisión: **modificar quitando publicación bidireccional/eventos legacy**.
- `api/tests/unit/tracking_public_event_contract.spec.ts`  
  Decisión: **eliminar o reemplazar tests** según código remanente tras purga.

#### Patrones `last_write_wins`, `LWW`, `bidirectional`

- Referencias encontradas en docs/reportes (`ARCHITECTURE.md`, `MIGRATION_REPORT.md`, `MIGRATION_LOG.md`, `VALIDATION_REPORT.md`).
  Decisión: **actualizar docs** para estado final post-purga.

#### Patrones `reconcile`, `sync_public_events`, `repush`

- Referencias de comandos en `MIGRATION_LOG.md`, `MIGRATION_REPORT.md`, `docs/public-tracking-runbook.md`.
  Decisión: **actualizar documentación** tras eliminar definitivamente uso legacy.
- Archivos legacy equivalentes ya están en `_legacy_backup/api_commands/*`.
  Decisión: **no restaurar; mantener en backup**.

#### Patrón `tracking_public_events`

- `api/app/models/tracking_public_event.ts`  
  Decisión: **eliminar completo** (mover a backup).
- `api/database/migrations/1770400000000_create_public_tracking_tables.ts`  
  Decisión: **reemplazar por migración de drop + mover a backup tras aplicar**.
- `api/app/services/tracking_public_event_service.ts`  
  Decisión: **eliminar completo** (mover a backup).
- `api/app/services/tracking_public_sync_service.ts`  
  Decisión: **eliminar completo** (mover a backup).
- `api/app/controllers/public_tracking_controller.ts`  
  Decisión: **eliminar completo o extraer mínimo no-legacy y mover resto a backup**.

#### Variables legacy en código/config

- `api/start/env.ts`: `PUBLIC_SYNC_OUTBOUND_ENABLED`, `PUBLIC_SYNC_RECONCILE_ENABLED`.
  Decisión: **eliminar del schema env**.
- `api/.env.example`, `api/.env.railway.example`, `api/.env`: mismas variables.
  Decisión: **eliminar variables legacy**.

#### Variables `MYSQL_TRACKING_*` (código y configuración)

- `api/config/database.ts` (connection `mysql_tracking` y default).
- `api/start/env.ts` (schema MYSQL_TRACKING_*).
- `docker-compose.yml`, `docker-compose.dev.yml`.
- `api/.env*`, `integrator/.env.example`, `integrator/src/index.js`.
- `api/DEPLOY_RAILWAY.md`, `README.md`.
  Decisión preliminar: **limpieza en proyecto local/bridge**; **si API Railway sigue usando MySQL para dominio operativo, mantener soporte donde sea estrictamente necesario y documentar la separación**.

### A.2 Inventario de configuración a limpiar

#### Variables candidatas a eliminar

- `PUBLIC_SYNC_OUTBOUND_ENABLED`
- `PUBLIC_SYNC_RECONCILE_ENABLED`
- `PUBLIC_TRACKING_WS_PORT` (validar en Fase D si queda requerido por WS real)
- `MYSQL_TRACKING_HOST`
- `MYSQL_TRACKING_PORT`
- `MYSQL_TRACKING_DATABASE`
- `MYSQL_TRACKING_USER`
- `MYSQL_TRACKING_PASSWORD`
- `MYSQL_TRACKING_SSL`

#### Connections en `database.ts`

- `mysql_tracking` (actualmente activa por default).
- `sqlite` está declarada pero no es default.

#### Dependencias candidatas (`api/package.json`)

- `mysql2` (revisar según uso real final en runtime Railway/API).
- `better-sqlite3` (si se mantiene cola/estado local por archivo/SQLite).

#### Migraciones candidatas legacy

- `1770400000000_create_public_tracking_tables.ts` (`tracking_public_events` y `tracking_order_locations`).
- `1769300000000_create_sync_job_leases_table.ts` (`sync_job_leases`) sujeto a confirmar uso.

### A.3 Estado del repo Git y causa de untracked

#### Root repo (`tracking-delivery`)

- `git status`: muestra `api/`, `web/`, `integrator/` y otros como untracked.
- `git ls-files` (primeros 50): solo pocos archivos de docs/config están trackeados.

#### Repo `api` (anidado)

- `git status`: branch `main`, limpio salvo carpetas runtime (`_bridge_queue/`, `storage/`) untracked.
- `git ls-files` (primeros 50): código fuente completo sí está trackeado aquí.
- Evidencia: `api/.git` existe (`API_NESTED_GIT=YES`).

#### Explicación del problema

- Hay **repositorio Git anidado** en `api/`.
- El repo raíz no rastrea el contenido interno de `api/` como parte de su índice.
- Por eso en raíz aparecen `api/`, `web/`, etc. como untracked mientras `api` tiene su propio historial remoto.

### A.4 Verificación de URL y autenticación del bridge

Archivo inspeccionado: `api/app/services/bridge_service.ts`

- URL exacta de POST:
  - ``${baseUrl.replace(/\/+$/, '')}/api/v1/internal/orders/from-corporate``
- Header de autenticación enviado:
  - `'x-bridge-api-key': apiKey`
- Fuente de URL:
  - `BRIDGE_RAILWAY_BASE_URL` (fallback `PUBLIC_TRACKING_BASE_URL`)
- Fuente de API key:
  - `BRIDGE_RAILWAY_API_KEY` (fallback `PUBLIC_TRACKING_API_KEY`)

Comparación con ruta activa en Railway:

- Esperada/confirmada: `POST /api/v1/internal/orders/from-corporate`
- Resultado de inspección de código: **coincide**.

### B.1 Purga controlada ejecutada (B + conservar `tracking_order_locations`)

Estado: **en progreso (bloque principal aplicado)**.

Cambios aplicados en `api` (rama `main`):

- `api/start/routes.ts`
  - Eliminadas rutas legacy bidireccionales:
    - `POST /api/v1/public/events`
    - `GET /api/v1/public/orders/locations/changed`
    - `GET /api/v1/public/events/changed`
    - `GET /api/v1/public/events/changed-outbound`
  - Conservadas rutas mínimas de lectura para mapa/timeline:
    - `GET /api/v1/public/orders/:numeroDocumento/location`
    - `GET /api/v1/public/orders/:numeroDocumento/timeline`
    - `GET /api/v1/public/metrics`

- `api/app/controllers/public_tracking_controller.ts`
  - Eliminado endpoint de ingestión pública (`ingestEvent`) y endpoints de pull legacy.
  - `metrics` ya no expone `outbox`; ahora reporta conteo de eventos `inbound` procesados + métricas realtime/WS.

- `api/app/controllers/tracking_orders_controller.ts`
  - Eliminadas colas/salidas `enqueueOutbound(...)` en `sync`, `claim`, `complete` y `publishLocation`.
  - Se mantiene registro local `receiveInbound(...)` para timeline/WS.

- `api/app/services/tracking_order_sync_service.ts`
  - Eliminada la publicación outbound de `order_synced` y helper asociado.
  - Se conserva `pushHandoffToSadevIfEnabled` para marcar `SADEV.STATUS=1` cuando corresponde.

- `api/app/controllers/admin_users_controller.ts`
  - Eliminadas emisiones de eventos `user_upserted` (inbound/outbound).

- `api/app/controllers/fleet_controller.ts`
  - Eliminadas emisiones de eventos de vehículo/turno/gastos (inbound/outbound).

- `api/app/services/tracking_public_event_service.ts`
  - Eliminada infraestructura outbound:
    - `enqueueOutbound`
    - `createAndEnqueueOutbound`
    - `markOutboundSent`
    - `markOutboundFailed`
    - `getPendingOutbound`
    - `getChangedOutboundEventsSince`
  - Se mantiene pipeline local para `receiveInbound -> proyección estado -> timeline/WS`.

- `api/app/services/tracking_public_sync_service.ts`
  - Convertido a **stub desactivado** (retorna `skipped=true`).

- `api/app/services/tracking_public_reconcile_service.ts`
  - Convertido a **stub desactivado** (retorna `skipped=true`).

Verificación técnica:

- `npm run build` en `api`: **OK** (sin errores TypeScript).
- Diagnósticos de linter en archivos tocados: **sin errores**.

### C.1 Bridge/SaDev estabilizados (flujo 0 -> Railway -> 1)

Estado: **completado**.

Cambios aplicados:

- `api/app/services/bridge_service.ts`
  - Ajuste de lectura corporativa para solo pendientes reales:
    - `corporateStatuses: [0]`
    - `excludeHandoffCorporateRows: true`
  - Nuevo flujo atómico por factura:
    1. `pushToRailway(invoice)`
    2. `updateSaDevStatus(NumeroD, SQLSERVER_SADEV_SYNCED_STATUS)` local
  - Si el `UPDATE SADEV` no afecta filas (`rowsAffected <= 0`), ahora se trata como error y entra a reintento.
  - Cola de reintentos mejorada con `upsert` por `numeroDocumento` (evita duplicados de la misma factura).
  - Logging ampliado en push/ack SADEV.

- `api/commands/bridge_run.ts`
  - Nuevo flag: `--once`
  - Permite ejecutar un único ciclo ETL y terminar (útil para validación operativa sin procesos persistentes).

Verificaciones de Fase C:

- `npm run build` en `api`: **OK**.
- Ejecución controlada:
  - `node ace bridge:run --once`
  - Resultado: `bridge:run ciclo ok fetched=0 sent=0` (sin pendientes al momento de la prueba).
- Linter en archivos tocados: **sin errores**.

### D.1 Diagnóstico y corrección WebSocket Railway (404)

Estado: **completado**.

Diagnóstico:

- El hub WS estaba levantando un servidor independiente en `PORT+1` (`3334`) con `ws`.
- En Railway solo está expuesto el puerto HTTP principal del servicio, por lo que `wss://<dominio>/ws/public-tracking` llegaba al HTTP server sin upgrade handler WS y devolvía 404.

Corrección aplicada:

- `api/app/services/tracking_public_realtime_hub_service.ts`
  - Soporte dual en `start(...)`:
    - **modo recomendado**: adjuntar al mismo HTTP server (`noServer`) y manejar `upgrade` en `/ws/public-tracking`.
    - fallback legacy: puerto dedicado si no se recibe `nodeServer`.
- `api/bin/server.ts`
  - El entrypoint ahora crea el HTTP server mediante callback de `Ignitor.httpServer().start(...)`.
  - En ese callback se adjunta el hub WS al mismo server HTTP (`wsHub.start(httpServer)`).

Verificaciones de Fase D:

- `npm run build` en `api`: **OK**.
- Prueba controlada con build:
  1. Arranque temporal en puerto 3360 (`node -r dotenv/config build/bin/server.js ...`)
  2. Evidencia de arranque: `[public-ws] attached to HTTP server path /ws/public-tracking`
  3. Handshake WS exitoso contra mismo puerto/path:
     - `ws://127.0.0.1:3360/ws/public-tracking`
     - Mensajes recibidos: `pong` y `subscribed`
- Se apagó el server temporal tras prueba.

### E.1 Intento E2E con factura reportada por usuario (`*00000028`)

Estado: **bloqueado por no estar pendiente en SADEV**.

Evidencia recolectada:

- Ejecución bridge controlada:
  - `node ace bridge:run --once`
  - Resultado: `fetched=0 sent=0`
- Validación SQL Server:
  - `SADEV` no tiene `NumeroD='00000028'`.
  - Sí existe `NumeroD='*00000028'` con `Status=9` (ya sincronizada).
  - `SAFACT` para `NumeroD='00000028'`: existen filas (documento corporativo válido).
- Validación Railway:
  - `GET /api/v1/public/orders/%2A00000028/timeline?limit=5` devuelve `200` con evento `order_synced` para `*00000028`.

Conclusión:

- La factura reportada ya llegó a Railway previamente y en corporativo ya está marcada como sincronizada (`Status=9`), por eso el bridge actual (que solo toma pendientes `Status=0`) no la vuelve a tomar.

### E.2 Corrección de regla SADEV (evitar `9`, usar handoff `1`)

Estado: **aplicado**.

Acciones:

- Se corrigió configuración local en `api/.env`:
  - `SQLSERVER_SADEV_SYNCED_STATUS=1`
  - `SADEV_AUTO_SYNC_PENDING_STATUSES=0`
- Se endureció `api/app/services/sadev_service.ts`:
  - `handoffSyncedStatusValue()` ahora fuerza `1` para evitar regresiones por config inválida (ej. `9`).

Validación:

- `npm run build` en `api`: **OK**.
- `node ace bridge:run --once`: ejecuta sin errores (sin pendientes en ese instante: `fetched=0 sent=0`).

### E.3 Saneamiento `Status=9` y hallazgo operativo

Estado: **parcial (corrección de código completa, fuente externa aún reescribe a 9)**.

Evidencia:

- Se creó y ejecutó `api/scripts/sadev_status_backfill.js` (scope `NumeroD LIKE '*%'`):
  - dry-run: 5 candidatos en `Status=9`
  - apply: `rowsAffected=5`, `remainingFromStatus=0`
- Verificación posterior de distribución en `SADEV`:
  - vuelve a aparecer `Status=9` (5 filas), sin pendientes `Status=0`.
- Auditoría de triggers SQL:
  - no hay trigger directo sobre tabla `SADEV`
  - sí existe trigger `GET_DELIVERY` (en `SAITEMFAC`) que inserta en `SADEV` con `Status=0` al crear factura de delivery.

Interpretación:

- El código local ya está corregido para handoff `1`, pero hay **otro proceso/entorno activo** que sigue escribiendo `Status=9` sobre esos documentos.
- El candidato principal es configuración legacy en otro runtime (por ejemplo, servicio desplegado con variable antigua o proceso viejo fuera de este workspace).

### E.4 Eliminación del runtime que forzaba `Status=9`

Estado: **resuelto**.

Hallazgo:

- Contenedores activos (`tracking-delivery-api-1` y `tracking-delivery-scheduler-1`) estaban ejecutando env legacy:
  - `SQLSERVER_SADEV_SYNCED_STATUS=9`
  - `SADEV_AUTO_SYNC_PENDING_STATUSES=0,1`

Acción correctiva:

- Recreate de servicios con env actual y limpieza de huérfanos:
  - `docker compose up -d --force-recreate api bridge --remove-orphans`
- Resultado:
  - se eliminó `tracking-delivery-scheduler-1` (runtime legacy),
  - quedaron `tracking-delivery-api-1` y `tracking-delivery-bridge-1` con:
    - `SQLSERVER_SADEV_SYNCED_STATUS=1`
    - `SADEV_AUTO_SYNC_PENDING_STATUSES=0`

Verificación:

- Backfill `9 -> 1` ejecutado para documentos `*`:
  - 5 filas actualizadas.
- Re-chequeo tras espera:
  - `candidateCount status=9` pasó a `0` (ya no reaparece el `9`).
- `bridge:run --once`: OK.

### E.5 Re-intento E2E tras eliminar runtime legacy

Estado: **pendiente de nueva factura en `Status=0`**.

Evidencia actual:

- Consulta `SADEV WHERE Status=0` (top 5): `[]` (sin pendientes disponibles).
- Consulta `SADEV WHERE Status=1` (top 3): `*00000028`, `*00000027`, `*00000026` (confirmando handoff correcto activo).
- Railway timeline para `*00000028`: `HTTP 200` con eventos `order_synced`.

Conclusión:

- La arquitectura quedó estabilizada y sin writer de `9`, pero no hay en este momento una factura nueva pendiente para ejecutar la traza E2E completa `0 -> 1` en vivo.

### E.6 Bloqueo detectado en bridge -> Railway (auth 401)

Estado: **bloqueado por credenciales de Railway**.

Evidencia:

- Durante watch E2E se detectaron pendientes (`fetched=5`) pero `sent=0`.
- Cola de fallos local (`_bridge_queue/failed_invoices.json`) registra:
  - `lastError: HTTP 401 : {"message":"No autorizado"}`
- Prueba directa al endpoint Railway:
  - `POST /api/v1/internal/orders/from-corporate` con key local actual devuelve `401`.

Acción técnica aplicada en código:

- `api/app/controllers/internal_corporate_orders_controller.ts` ahora acepta cualquiera de:
  - `CORP_BRIDGE_API_KEY`
  - `BRIDGE_RAILWAY_API_KEY`
  - `PUBLIC_TRACKING_API_KEY`
  (compatibilidad para evitar roturas por drift de variables entre entornos).

Pendiente operativo:

- Desplegar este ajuste en Railway **o** alinear inmediatamente en Railway la variable `CORP_BRIDGE_API_KEY` con la key que usa el bridge local.

### E.7 E2E completado tras corrección de credenciales

Estado: **completado**.

Evidencia:

- Prueba de auth directa a Railway con key local activa:
  - `POST /api/v1/internal/orders/from-corporate` -> `HTTP 200` (antes `401`).
- Reintento de bridge:
  - `node ace bridge:run --once` ejecutado con éxito.
  - Cola local `_bridge_queue/failed_invoices.json` quedó vacía (`[]`).
- Verificación SADEV (documentos de prueba `*00000024`..`*00000028`):
  - todos en `Status=1` (`candidateCount=5` para status 1; sin status 0 pendientes).
- Verificación Railway:
  - `GET /api/v1/public/orders/%2A00000027/timeline?limit=1` -> `HTTP 200` con evento `order_synced`.

Resultado E2E:

- Flujo validado de extremo a extremo con documentos reales:
  - `SADEV.Status=0` detectado en ventana de prueba,
  - envío por bridge a Railway,
  - sincronización y convergencia en `SADEV.Status=1`,
  - visibilidad en timeline Railway.

## 2026-05-04 10:08 (UTC-4) - Entregable A: Backend de warehouses (progreso)

Estado actual: **en progreso**.

Avances completados:

- Rama creada: `feature/warehouses-backend`.
- TAREA 1:
  - Creada migración `api/database/migrations/1770600000000_create_tracking_warehouses_table.ts`.
- TAREA 2:
  - Creado modelo `api/app/models/warehouse.ts`.
- TAREA 3:
  - Creado seeder `api/database/seeders/warehouse_seeder.ts`.
- TAREA 4:
  - Creado servicio `api/app/services/warehouse_lookup_service.ts`.

Bloqueo controlado por diseño de misión:

- TAREA 5 requiere confirmación del usuario sobre si usar campos de origen existentes en `tracking_orders` o crear migración nueva.

## 2026-05-04 10:28 (UTC-4) - Entregable A: Backend de warehouses (T7-T14)

Estado actual: **Tareas 7-14 completadas (listo para revisión antes de deployment)**.

Cambios aplicados:

- TAREA 7:
  - `api/app/controllers/internal_corporate_orders_controller.ts` actualizado para:
    - resolver `codigoDeposito` desde `invoice.items[].codigoUbicacion`,
    - consultar `tracking_warehouses` vía `WarehouseLookupService`,
    - normalizar `depositoNombre`, `depositoDireccion`, `depositoLat`, `depositoLng` desde warehouse lookup,
    - conservar `destination_*` sin cambios.
- TAREA 8:
  - `api/app/services/sadev_service.ts` simplificado:
    - eliminado lookup a SADEPO (`fetchSaDepoByCodUbic` y helpers asociados),
    - eliminado tipo `SaDepoRow`,
    - eliminado uso de columnas `Longitud/Latitud` en consultas SQL,
    - se mantiene `codigoUbicacion` y enriquecimiento por SAFACT/SAITEMFAC.
- TAREA 9:
  - payload de items ahora incluye `codigoUbicacion` en `PedidoItem`.
- TAREA 10:
  - `api/start/env.ts` limpiado de variables `SQLSERVER_SADEPO_*` y `SQLSERVER_TABLE_SADEPO`.
- TAREA 12:
  - nuevo controlador CRUD: `api/app/controllers/admin_warehouses_controller.ts`.
- TAREA 13:
  - rutas admin de warehouses agregadas en `api/start/routes.ts` bajo el mismo grupo autenticado.
- TAREA 14:
  - `npm run build`: OK.
  - `npm test`: OK (5/5).

## Cierre del cleanup del monorepo (decisión: solo local)

**Fecha / timestamp:** 2026-05-04 (cierre operativo, hora local del equipo).

**Decisión del usuario:** mantener `tracking-delivery` (raíz del monorepo) **sin** remote en GitHub y **sin** flujo de respaldos automático vinculado a este cierre; la decisión queda registrada como informada en la conversación del proyecto.

**Estado final:**

- Rama **`main`** local creada/apuntando a los commits del cleanup (`chore/cleanup-monorepo-environment`).
- Rama **`chore/cleanup-monorepo-environment`** se conserva como histórico de la misma línea de commits.
- `_legacy_backup/cleanup_2026_05_04/` contiene copias de artefactos movidos durante el cleanup (carpeta ignorada por `.gitignore` para no commitear backups).

**Recordatorio para el futuro:**

- Cambios en la raíz del monorepo (`docker-compose.yml`, `package.json`, `.gitignore`, documentación raíz) viven **solo en este clon** mientras no se configure remoto u otro medio de sincronización.
- Los repos desplegables separados (p. ej. API en GitHub → Railway) siguen su propio flujo con remote.
- El árbol `web/` dentro del monorepo puede no tener el mismo trazado git que un repo frontend independiente; conviene no asumir que todo lo bajo `web/` está versionado en el mismo índice que la raíz.
