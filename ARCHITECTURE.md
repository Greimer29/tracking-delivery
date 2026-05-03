# Arquitectura LoboGold Tracking

## Decisión principal

Railway (API + MySQL) es la **única fuente de verdad** para datos de tracking.

## Razones

1. El sync bidireccional Local <-> Railway tenía fallas estructurales por conectividad y coordinación.
2. La convergencia por eventos (outbox/reconcile + LWW) elevaba complejidad operativa y riesgo de drift.
3. Un único origen simplifica consistencia, observabilidad y soporte.

## Flujo operativo

```text
SQL Server corporativo -> Bridge local -> Railway API -> Railway MySQL
```

- El bridge local consulta SADEV/SAFACT/SAITEMFAC.
- El bridge hace `POST` autenticado a `/api/v1/internal/orders/from-corporate`.
- Railway aplica upsert idempotente por `numeroDocumento`.
- Clientes web/móvil consumen directamente Railway (REST + websocket).

## Por qué el bridge es unidireccional

- El corporativo se trata como origen transaccional del dominio de facturación.
- El tracking operativo vive centralizado en Railway para clientes y tiempo real.
- Evitamos estado distribuido en dos MySQL sincronizados entre sí.

## Manejo de caídas de Railway

- Si Railway responde con error o timeout:
  - la factura se encola en `_bridge_queue/failed_invoices.json`;
  - se reintenta con backoff exponencial (1, 2, 4, 8, 16, 32 segundos);
  - se registra cada intento en `api/storage/logs/bridge.log`.
- Al recuperar Railway, el bridge drena la cola en ciclos posteriores.

## Escalabilidad futura

1. Ejecutar múltiples bridges solo con coordinación por partición/documento si se requiere paralelismo.
2. Reemplazar cola JSON por broker (SQS, RabbitMQ, Redis Streams) para mayor throughput.
3. Añadir monitoreo y alertas:
   - tamaño de cola de fallos;
   - tiempo desde último sync exitoso;
   - tasa de errores HTTP en bridge.
