# Tracking Delivery Monorepo

Arquitectura actualizada a **single source of truth** con Railway.

## Arquitectura nueva

```text
SQL Server corporativo (solo lectura)
            |
            v
     Bridge local (ace bridge:run)
            |
            v
 Railway API + Railway MySQL (fuente unica)
      |                           |
      +---- Web (React/Vite) -----+
      +---- App movil (Capacitor)-+
```

## Estructura

- `api`: API AdonisJS (endpoint interno corporativo + dominio tracking).
- `web`: frontend React + Vite + build para Capacitor Android.
- `integrator`: legado (no es el flujo principal en la arquitectura nueva).
- `docs`: documentación operativa.

## Variables de entorno

### Bridge local (`api/.env` en entorno local)

- `SQLSERVER_*`: acceso a SADEV/SAFACT/SAITEMFAC.
- `BRIDGE_RAILWAY_BASE_URL`: URL pública de Railway API.
- `BRIDGE_RAILWAY_API_KEY`: API key enviada en `x-bridge-api-key`.
- `BRIDGE_INTERVAL_SECONDS`: frecuencia de ejecución (default: 30).
- `BRIDGE_PULL_LIMIT`: máximo de facturas por ciclo.
- `BRIDGE_MAX_RETRIES`: máximo de reintentos por factura.

### Railway (`api/.env.railway.example`)

- `MYSQL_TRACKING_*`: MySQL de Railway.
- `CORP_BRIDGE_API_KEY`: API key esperada para `POST /api/v1/internal/orders/from-corporate`.
- `PUBLIC_TRACKING_WS_PORT`: websocket público.
- `CORS_ORIGIN`: dominios permitidos (frontend desplegado + localhost dev).

## Correr bridge local

```powershell
npm --workspace api run bridge
```

Artefactos de ejecución del bridge:

- Cola de fallos: `_bridge_queue/failed_invoices.json`
- Estado de sincronización: `_bridge_queue/state.json`
- Log operativo: `api/storage/logs/bridge.log`

## Deploy en Railway

El deployment público usa el repo solo-`api` (según `api/DEPLOY_RAILWAY.md`):

1. Configurar variables de entorno Railway.
2. Ejecutar migraciones al arranque (`RUN_MIGRATIONS_ON_BOOT=true`) o por comando.
3. Verificar endpoint interno:
   - `POST /api/v1/internal/orders/from-corporate`
4. Verificar CORS y websocket para clientes web/móvil.

## Frontend web y app móvil

Configurar siempre con Railway:

- `web/.env`
- `web/.env.production`
- `web/.env.example`

Variables mínimas:

- `VITE_API_BASE_URL=https://<tu-api-railway>`
- `VITE_PUBLIC_TRACKING_WS_URL=wss://<tu-api-railway>/ws/public-tracking`
- `VITE_CORPORATE_SYNC_ENABLED=false`
