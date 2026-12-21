# STABILIZATION_REPORT

Fecha: 2026-05-03
Proyecto: LoboGold Tracking
Objetivo: estabilizar arquitectura single-source-of-truth (Railway) y purgar legado bidireccional.

## Resultado general

- Fases A-F: completadas y verificadas.
- Flujo E2E validado con documentos reales tras corregir escritor legacy y credenciales bridge->Railway.

## Cambios estabilizados

- Purga controlada de legado bidireccional en API (`outbox/inbox`, rutas de pull/push público, reconcile/sync outbound).
- Conservación de endpoints mínimos de lectura pública para mapa/timeline y conservación de `tracking_order_locations`.
- Bridge ETL local endurecido:
  - solo lee pendientes reales (`Status=0`);
  - push idempotente a Railway;
  - ack corporativo `SADEV` a handoff;
  - reintentos con cola local deduplicada por `numeroDocumento`;
  - comando de validación `bridge:run --once`.
- WebSocket corregido para Railway:
  - upgrade WS en el mismo HTTP server/puerto bajo `/ws/public-tracking`;
  - handshake verificado (`pong`, `subscribed`).
- Regla de handoff corregida y blindada:
  - configuración local restaurada a `SQLSERVER_SADEV_SYNCED_STATUS=1`;
  - código fuerza handoff `1` para evitar regresión por config inválida (`9`).

## Evidencia técnica resumida

- Build API: `npm run build` OK en los bloques de cambios.
- Bridge single-cycle: `node ace bridge:run --once` ejecuta OK.
- WS test local build: conexión a `ws://127.0.0.1:3360/ws/public-tracking` con mensajes válidos.
- SQL audit:
  - trigger `GET_DELIVERY` inserta en `SADEV` con `Status=0` (flujo correcto de creación).
  - no hay trigger directo en `SADEV` que imponga `9`.

## Hallazgos resueltos

- Escritor externo que imponía `SADEV.Status=9` identificado y retirado:
  - contenedores con env legacy (`SQLSERVER_SADEV_SYNCED_STATUS=9`, `SADEV_AUTO_SYNC_PENDING_STATUSES=0,1`) fueron reemplazados;
  - tras saneamiento, `status=9` no reaparece.
- Desalineación de credenciales bridge->Railway corregida:
  - endpoint interno Railway vuelve a responder `200` con la key activa del bridge;
  - cola de fallos del bridge quedó en `[]`.

## Estado operativo final

- Configuración efectiva:
  - `SQLSERVER_SADEV_SYNCED_STATUS=1`
  - `SADEV_AUTO_SYNC_PENDING_STATUSES=0`
- Bridge interno autorizado en Railway (`/api/v1/internal/orders/from-corporate`).
- Validación E2E:
  1. documentos pendientes detectados en `SADEV.Status=0`,
  2. bridge ejecutado y reintentos procesados,
  3. documentos convergidos a `SADEV.Status=1`,
  4. timeline Railway con eventos `order_synced`.

## Checklist final

- [x] A: inventario/análisis completo documentado.
- [x] B: purga legacy controlada aplicada.
- [x] C: bridge/sadev estabilizados para flujo unidireccional.
- [x] D: websocket Railway corregido y verificado.
- [x] E: E2E final con documento pendiente real.
- [x] F: reporte de estabilización emitido.
