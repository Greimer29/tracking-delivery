# Data Diff Report - 2026-05-03

## Contexto

- Se aprobo descartar el Railway antiguo de pruebas.
- Se creara un Railway nuevo (API + MySQL) como entorno limpio.
- Por esa decision, no se realiza consolidacion de datos del Railway anterior.

## Estado de comparacion (local vs Railway nuevo)

### Esquema

- MySQL local: esquema completo existente en `tracking_db` con migraciones Adonis ya aplicadas.
- Railway nuevo: pendiente de provision y credenciales finales.
- Resultado actual: se asume Railway nuevo vacio y se inicializara ejecutando migraciones del proyecto.

### Datos (local MySQL actual)

Conteo actual en local (`tracking_db`):

| Tabla | Registros |
|---|---:|
| adonis_schema | 18 |
| adonis_schema_versions | 1 |
| auth_access_tokens | 12 |
| driver_shifts | 1 |
| sync_job_leases | 1 |
| tracking_order_items | 10 |
| tracking_order_locations | 0 |
| tracking_order_observations | 0 |
| tracking_orders | 4 |
| tracking_public_events | 103 |
| users | 2 |
| vehicle_expenses | 1 |
| vehicles | 7 |

### Railway nuevo

- Sin credenciales activas en este momento para ejecutar SQL de comparacion.
- Al ser base nueva, los conteos iniciales se esperan en `0` (previo a migraciones/seeding).

## Decision aplicada para Fase 1

1. Inicializar Railway nuevo con migraciones del proyecto.
2. No migrar datos legacy del Railway antiguo (aprobado por el usuario).
3. Re-evaluar si se necesita cargar datos iniciales de negocio desde local:
   - Opcion A: solo datos nuevos del flujo corporativo via `bridge:run`.
   - Opcion B: push inicial de tablas base (users/vehicles/orders) segun necesidad operativa.

## Pendiente para cerrar completamente Fase 1

- Recibir credenciales de MySQL del Railway nuevo.
- Ejecutar validacion de esquema y conteos en entorno Railway nuevo.
