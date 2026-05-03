# MIGRATION_REPORT

## 1) Resumen ejecutivo

Se ejecutó la migración de arquitectura hacia un modelo de **single source of truth** con Railway.  
El sistema local dejó de depender del scheduler de sincronización bidireccional y ahora opera con un bridge ETL dedicado (`bridge:run`) que extrae desde SQL Server corporativo y empuja a Railway por endpoint interno autenticado e idempotente.

## 2) Archivos creados, modificados y eliminados

### Creados

- `MIGRATION_LOG.md`
- `_legacy_backup/data_diff_report.md`
- `_legacy_backup/api_commands/sync_sadev.ts`
- `_legacy_backup/api_commands/sync_public_events.ts`
- `_legacy_backup/api_commands/reconcile_public_tracking.ts`
- `_legacy_backup/api_commands/repush_full_public.ts`
- `_legacy_backup/api_commands/repush_order_public.ts`
- `api/app/services/bridge_service.ts`
- `api/commands/bridge_run.ts`
- `api/app/controllers/internal_corporate_orders_controller.ts`
- `ARCHITECTURE.md`

### Modificados

- `api/start/env.ts`
- `api/start/routes.ts`
- `api/start/scheduler.ts`
- `api/package.json`
- `api/.env.example`
- `api/.env.railway.example`
- `web/.env`
- `web/.env.production`
- `web/.env.example`
- `docker-compose.yml`
- `docker-compose.dev.yml`
- `package.json`
- `README.md`

### Eliminados (movidos previamente a `_legacy_backup/api_commands/`)

- `api/commands/sync_sadev.ts`
- `api/commands/sync_public_events.ts`
- `api/commands/reconcile_public_tracking.ts`
- `api/commands/repush_full_public.ts`
- `api/commands/repush_order_public.ts`

## 3) Tablas de BD afectadas

### Operativas en Railway (fuente de verdad)

- `tracking_orders`
- `tracking_order_items`
- `tracking_order_observations`
- `tracking_order_locations`
- `users`
- `vehicles`
- `vehicle_expenses`
- `driver_shifts`

### Legacy/bidireccional (a deprecar progresivamente)

- `tracking_public_events`
- `sync_job_leases`

## 4) Tests/verificaciones manuales pendientes

1. Provisionar proyecto Railway nuevo (API + MySQL) y cargar credenciales finales.
2. Ejecutar migraciones contra Railway nuevo.
3. Verificar bridge local:
   - `npm --workspace api run bridge`
   - factura nueva en SQL Server -> visible en Railway en < 60s.
4. Validar clientes:
   - login web contra Railway;
   - websocket web/móvil recibe eventos en tiempo real;
   - APK de prueba consume Railway.
5. Validar CORS (`CORS_ORIGIN`) para frontend desplegado y localhost.

## 5) Riesgos conocidos / pendientes

- Falta validar en entorno Railway nuevo (credenciales no entregadas aún en este repo).
- Persisten componentes legacy de eventos públicos en código (aunque comandos bidireccionales fueron retirados).
- La cola `_bridge_queue/failed_invoices.json` es local; no es distribuida ni durable para HA.

## 6) Recomendaciones a futuro

1. Monitorear:
   - timestamp de último ciclo exitoso del bridge;
   - crecimiento de cola de fallos;
   - error rate de endpoint interno Railway.
2. Agregar alertas automáticas (correo/Slack) al superar umbrales de error o latencia.
3. Evaluar reemplazo de cola JSON por cola administrada (SQS/Rabbit/Redis Streams).
4. Completar limpieza final de módulos legacy de outbox/reconcile/LWW en una iteración controlada.
