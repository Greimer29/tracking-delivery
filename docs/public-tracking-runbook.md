# Public Tracking Runbook

## Objetivo

Operar el flujo de tracking público (Railway) con sincronización híbrida:

- push inmediato de eventos (`sync/claim/location/complete`)
- reconciliación periódica
- difusión en vivo por WebSocket para panel de mapa

## Variables clave

- `PUBLIC_TRACKING_BASE_URL`: URL base del API público.
- `PUBLIC_TRACKING_API_KEY`: API key compartida entre servicios.
- `PUBLIC_TRACKING_SIGNING_SECRET`: secreto para firma HMAC.
- `PUBLIC_TRACKING_ACCEPT_UNSIGNED`: solo `true` en desarrollo.
- `PUBLIC_TRACKING_WS_PORT`: puerto del hub WebSocket (`/ws/public-tracking`).

## Comandos operativos

- `node ace sync:public-events`  
  Empuja outbox pendiente al público.
- `node ace reconcile:public-tracking`  
  Pull de ubicaciones cambiadas para convergencia.

Scheduler configurado en `start/scheduler.ts`:

- `sync:public-events` cada minuto.
- `reconcile:public-tracking` cada cinco minutos.

## Métricas y salud

Endpoint:

- `GET /api/v1/public/metrics`

Indicadores mínimos:

- `outbox.pending`
- `outbox.failed`
- `outbox.sent`

Alertas sugeridas:

- `outbox.failed > 0` por más de 5 minutos.
- `outbox.pending` creciendo de forma sostenida.
- sin eventos `order_location` recientes en pedidos `status=1`.

## Incidentes comunes

### 1) Falla de firma / API key

Síntoma: `401` al enviar eventos.

Acciones:

1. Validar `PUBLIC_TRACKING_API_KEY`.
2. Validar `PUBLIC_TRACKING_SIGNING_SECRET`.
3. Confirmar hora del servidor (anti-replay por timestamp).

### 2) Outbox atascado

Síntoma: `outbox.pending` sube y no baja.

Acciones:

1. Verificar conectividad a `PUBLIC_TRACKING_BASE_URL`.
2. Ejecutar manualmente `node ace sync:public-events`.
3. Revisar `last_error` en tabla `tracking_public_events`.

### 3) Mapa sin actualizaciones en vivo

Síntoma: panel muestra ubicación inicial pero no avanza.

Acciones:

1. Verificar WS `ws://<host>:<PUBLIC_TRACKING_WS_PORT>/ws/public-tracking`.
2. Revisar si el cliente envía `subscribe` con `numeroDocumento`.
3. Confirmar que el móvil esté publicando `POST /api/v1/tracking/pedidos/:doc/location`.

## Estrategia de degradación

Si WS falla:

- mantener lectura HTTP (`GET /api/v1/tracking/pedidos/:doc/live-location`) al abrir panel
- opcional: polling cada 5-10s hasta recuperar WS

Si API pública cae:

- el outbox retiene eventos y reintenta
- al restablecer servicio, ejecutar `sync:public-events` para acelerar drenado
