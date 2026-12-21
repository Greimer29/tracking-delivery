# Arquitectura LoboGo

## Estado actual (Fase 1: seguridad, local-first)

El desarrollo y la validación son **100% locales**. Railway existe como
destino histórico/futuro, pero **no se toca ni se despliega en esta fase** y
no es la fuente activa de trabajo.

```text
                         ┌─────────────────────────────┐
  Navegador / Capacitor  │  web (React + Vite)         │
  ─────────────────────► │  dev: Vite :5173 (proxy)    │
                         │  docker: nginx :8080 (proxy)│
                         └──────────────┬──────────────┘
                                        │ /api/  +  /ws/ (mismo origen)
                         ┌──────────────▼──────────────┐
                         │  api (AdonisJS 7, :3333)    │
                         │  REST /api/v1/...           │
                         │  WS /ws/public-tracking     │
                         └──────────────┬──────────────┘
                                        │
                         ┌──────────────▼──────────────┐
                         │  MySQL 8 local (lobogo)     │
                         └─────────────────────────────┘

  SQL Server corporativo ──► Bridge (opcional) ──► API
  (SADEV/SAFACT/SAITEMFAC)   dentro de api/:
                             commands/bridge_run.ts
                             app/services/bridge_service.ts
```

## Piezas

- **`api/`** — AdonisJS 7 + Lucid. Dominio tracking (pedidos, flota,
  depósitos, usuarios/roles), tracking público con WebSocket montado en el
  mismo puerto HTTP (`/ws/public-tracking`) y endpoint interno corporativo
  que consume el bridge.
- **`web/`** — React 19 + Vite. Panel de pedidos/flota/depósitos, mapa en
  vivo y build Capacitor Android (`web/android/`). En local llama a la API
  por el mismo origen: Vite (dev) o nginx (Docker) proxya `/api/` y `/ws/`.
- **Bridge** — no es un workspace: es un comando del workspace `api`
  (`node ace bridge:run`, script raíz `npm run dev:bridge`, servicio compose
  con profile `bridge`). Lee el corporativo y empuja pedidos de forma
  idempotente por `numeroDocumento`. Nunca arranca por defecto.
- **MySQL local** — única base del stack local; las migraciones viven en
  `api/database/migrations/` y corren al arrancar la API en Docker
  (`RUN_MIGRATIONS_ON_BOOT=true`) o con `node ace migration:run` sin Docker.

## Decisiones de la Fase 0

1. Un solo monorepo con workspaces reales: `api` y `web`. Sin `mobile`
   (Capacitor vive en `web/`) ni `integrator` (legacy eliminado).
2. CI de solo validación (`.github/workflows/ci.yml`): sin publicación de
   imágenes y sin despliegues.
3. Stack local canónico en `docker-compose.yml` (MySQL + API + Web); el
   antiguo `docker-compose.dev.yml` y los runbooks del esquema de
   sincronización bidireccional se eliminaron (el historial git los conserva).
4. `_legacy_backup/` queda como copia local ignorada, fuera del repo.

## Futuro (fuera de esta fase)

Cuando se decida retomar un despliegue (p. ej. Railway), se hará como fase
propia: variables por entorno, migraciones controladas y verificación previa
en local. Nada de eso está activo hoy.

## Seguridad (Fase 1)

- Autorización por rol con middleware reutilizable (`role`): `admin`
  estricto en `/admin/*`, `admin`/`supervisor` en datos corporativos crudos
  y gestión de enlaces públicos; el flujo operativo driver/operador sigue
  con auth + reglas de propiedad existentes (turno/unidad).
- Tracking público solo por token cifrado AES-256-GCM revocable
  (`PublicTokenService`, tabla `tracking_public_tokens` con SHA-256 del
  token). Sin acceso por `numeroDocumento`, sin métricas públicas, con
  rate limiting por IP y DTO seguro para el cliente final.
- WebSocket cerrado por defecto: suscripción con token público (aislada a
  un pedido, payload saneado) o con access token interno del panel.
