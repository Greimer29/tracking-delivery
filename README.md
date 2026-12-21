# LoboGo — tracking-delivery

Monorepo de LoboGo: tracking y gestión de entregas (pedidos, flota, depósitos,
tracking público en vivo y app Android vía Capacitor).

**Estado: Fase 1 — seguridad, roles y tokens públicos cifrados** (sobre la
Fase 0 de saneamiento). Railway no se toca ni se despliega en esta fase;
todo se desarrolla y valida en local.

## Estructura

```text
.
├── api/        API AdonisJS 7 + Lucid/MySQL (Node 24)
│   ├── app/            controladores, modelos, servicios
│   │   └── services/bridge_service.ts   Bridge ETL corporativo (ver abajo)
│   ├── commands/bridge_run.ts           comando `node ace bridge:run`
│   └── database/migrations/
├── web/        Frontend Vue 3 + Quasar v2; Capacitor 8 Android en web/android/
├── scripts/    check-repo.sh (saneamiento: secretos, migraciones, workspaces)
└── docker-compose.yml   stack local: MySQL + API + Web
```

No hay workspaces `mobile` ni `integrator`: la app móvil es Capacitor dentro
de `web/`, y el **bridge no es un paquete separado**, vive dentro del
workspace `api` como comando Ace (`npm run dev:bridge`).

## Requisitos

- Node.js **24** y npm 10+ (los Dockerfiles y CI usan Node 24).
- Para el stack completo: Docker con Compose v2.
- Sin Docker: un MySQL 8 local accesible.

## Arranque local con Docker Compose (recomendado)

```bash
git clone https://github.com/Greimer29/tracking-delivery.git
cd tracking-delivery
docker compose up -d --build
```

Eso levanta:

| Servicio | URL / puerto | Notas |
|----------|--------------|-------|
| Web | http://localhost:8080 | nginx sirve la SPA y proxya `/api/` y `/ws/` a la API |
| API | http://localhost:3333 | `GET /` responde `{"hello":"world"}`; migraciones al arrancar |
| MySQL | `localhost:3306` | base `lobogo`, usuario `lobogo` (solo local) |

Verificar:

```bash
curl http://127.0.0.1:3333/
docker compose ps
docker compose logs -f api
```

Parar (conserva los datos de MySQL en el volumen `mysql_data`):

```bash
docker compose down
# Borrar también los datos locales:
docker compose down -v
```

Los valores por defecto del compose (contraseñas, `APP_KEY`, puertos) son
**solo para desarrollo local** y se sobrescriben con variables de entorno o
un `.env` en la raíz (ignorado por git): `MYSQL_PORT`, `MYSQL_PASSWORD`,
`API_PORT`, `WEB_PORT`, `APP_KEY`, `ORS_API_KEY`, etc.

### Mapa y ruteo por calles (Fase 5)

El mapa es MapLibre GL JS con estilo gratuito sin clave (OpenFreeMap,
datos © OpenStreetMap contributors; `VITE_MAP_STYLE_URL` para cambiarlo).
La ruta óptima por calles la calcula el backend (`RoutingService`):
`ROUTING_PROVIDER=ors` usa OpenRouteService con `ORS_API_KEY` **solo en
el servidor** (cuota gratuita 2.000 req/día; caché por pedido con
recálculo solo si el repartidor se desvía >50 m o pasan >=30 s con
movimiento, para proteger la cuota). Sin clave —o con
`ROUTING_PROVIDER=osrm` (`OSRM_BASE_URL`, sin clave)— la ruta degrada a
línea directa estimada (`degraded:true`) sin romper el mapa.

### Bridge (opcional, nunca por defecto)

El bridge lee el SQL Server corporativo (SADEV/SAFACT/SAITEMFAC) y empuja
pedidos a la API. Solo arranca con su profile y requiere `api/.env` local
con `SQLSERVER_*` y `BRIDGE_*` (ver `api/.env.example`):

```bash
docker compose --profile bridge up -d bridge
# o sin Docker:
npm run dev:bridge
```

## Arranque local sin Docker

```bash
npm ci
cp api/.env.example api/.env
cd api && node ace generate:key   # pegar la clave en APP_KEY de api/.env
cd ..
# Ajustar MYSQL_TRACKING_* en api/.env a tu MySQL local y crear la base:
#   CREATE DATABASE lobogo;  (y el usuario con permisos sobre ella)
cd api && node ace migration:run && cd ..
npm run dev        # API en :3333 + Web (Vite) en :5173
```

- Web dev: http://localhost:5173 (Vite proxya `/api` y `/ws` a la API local).
- Solo API: `npm run dev:api` · Solo web: `npm run dev:web`.
- La web no necesita `web/.env` en local (mismo origen por defecto); copia
  `web/.env.example` solo para sobrescribir API/proxy/clave de Maps.

## Validación

```bash
npm run check:repo   # sin secretos trackeados, migraciones sin duplicados
npm run typecheck    # tsc --noEmit (api)
npm test             # tests unitarios + funcionales api (Japa, SQLite de test)
npm run build        # build api + web
npm run lint:web     # deuda preexistente conocida (ver CI)
npm run lint:api     # deuda preexistente conocida (ver CI)
```

CI (`.github/workflows/ci.yml`) es **solo validación**: check-repo, `npm ci`,
typecheck, tests y builds. No publica imágenes ni despliega nada. Los lint
se ejecutan como no bloqueantes hasta saldar la deuda preexistente.

## Migraciones renombradas (Fase 0)

Había dos prefijos de timestamp duplicados; se resolvieron renombrando el
segundo archivo de cada par, preservando el orden de ejecución:

- `1770000000000_add_transport_started_and_item_price.ts`
  → `1770000000001_add_transport_started_and_item_price.ts`
- `1770400000000_create_public_tracking_tables.ts`
  → `1770400000001_create_public_tracking_tables.ts`

Las migraciones afectadas son idempotentes (guardas `hasColumn`/`hasTable`),
así que una base existente que vuelva a ejecutarlas por el cambio de nombre
no rompe. En una base nueva, `migration:run` ejecuta todo desde cero.

## Reglas del proyecto

- Todos los commits, pushes y PRs con usuario `Greimer29` y correo
  `greimerabelguzman29@gmail.com`.
- Desarrollo y validación **100% en local**. Railway no se toca en esta fase.
- Nunca commitear `.env` reales, dumps `.sql`, `.jks` ni
  `keystore.properties` (lo verifica `scripts/check-repo.sh` en CI).
- `_legacy_backup/` es copia local ignorada por git, no se versiona.

## Documentación

- `ARCHITECTURE.md` — arquitectura actual (local-first).
- `docs/driver-tracking-fase-a.md` — estado de la Fase A de tracking GPS.

## Seguridad y enlace público (Fase 1)

- **Roles**: `/api/v1/admin/*` exige rol `admin` (middleware de rol);
  datos corporativos crudos (`/tracking/sadev*`) y gestión del enlace
  público exigen `admin`/`supervisor`. Toda ruta autenticada exige cuenta
  aprobada. El seeder demo se bloquea en `NODE_ENV=production` y su
  contraseña sale solo de `DEMO_USER_PASSWORD` (env local).
- **Enlace público cifrado**: ya no existe acceso público por
  `numeroDocumento` ni métricas públicas. El cliente final sigue su pedido
  con un token opaco cifrado AES-256-GCM (`v1.<iv>.<ct>.<tag>`), revocable
  al instante (en BD solo vive su SHA-256 en `tracking_public_tokens`).

```bash
# 1) Clave dedicada (una por entorno, nunca versionada):
openssl rand -base64 32   # pegar en PUBLIC_TOKEN_ENCRYPTION_KEY de api/.env

# 2) Emitir el enlace de un pedido (admin/supervisor, con su access token):
curl -X POST http://127.0.0.1:3333/api/v1/tracking/pedidos/<numeroDocumento>/public-token \
  -H "Authorization: Bearer <access-token>"
# -> { token, path: "/api/v1/public/track/<token>", expiresAt }
# Emitir uno nuevo revoca el anterior (un solo enlace vigente por pedido).

# 3) El cliente consulta sin cuenta (rate limiting por IP):
curl http://127.0.0.1:3333/api/v1/public/track/<token>
curl http://127.0.0.1:3333/api/v1/public/track/<token>/location
curl http://127.0.0.1:3333/api/v1/public/track/<token>/timeline

# 4) Revocar al instante:
curl -X DELETE http://127.0.0.1:3333/api/v1/tracking/pedidos/<numeroDocumento>/public-token \
  -H "Authorization: Bearer <access-token>"
```

- El WebSocket `/ws/public-tracking` exige suscripción autorizada:
  `{type:"subscribe", token:"<token público>"}` (o `?token=` en el
  handshake) para el cliente final, aislado a su pedido y con payload
  saneado; el panel interno se suscribe con su access token.
- Expiración: `PUBLIC_TOKEN_TTL_HOURS` (default 24) y
  `PUBLIC_TOKEN_DELIVERED_GRACE_HOURS` (default 2) tras la entrega.
  No hay columna `delivered_at`: la entrega es `status=2` y el momento se
  toma de `sadev_completed_pushed_at` o `updated_at`.
- Rate limiting público por IP: `PUBLIC_RATE_LIMIT_MAX` (default 60) por
  `PUBLIC_RATE_LIMIT_WINDOW_MS` (default 60000), store en memoria
  (una sola instancia de API).

## Standalone y Configurar ERP (Fase 2)

Por defecto la plataforma opera **100% standalone**: sin Saint ERP ni
SQL Server. Los pedidos se crean manualmente
(`POST /api/v1/tracking/pedidos`, admin/supervisor; código `MAN-…`
autogenerado si no se envía, cliente, destino/coordenadas opcionales,
ítems con cantidad y tipo de material, fecha de facturación) y fluyen
igual que uno ERP: listado, claim, entrega y enlace público cifrado.

Un admin puede cambiar el modo en **Configurar ERP**
(`GET/PUT /api/v1/admin/erp-config`, solo rol `admin`):

- `standalone` (default): ingesta ERP y sync corporativo deshabilitados.
- `bridge`: Bridge Local recomendado. `POST /admin/erp-config/rotate-bridge-key`
  genera la clave de enlace (se muestra una sola vez; en BD solo queda su
  SHA-256 y rotar invalida la anterior al instante). La cola del bridge
  es SQLite persistente (`BRIDGE_QUEUE_DB_PATH`, default
  `_bridge_queue/bridge_queue.sqlite3`) con reintentos e idempotencia.
  El fallback de clave por env (`CORP_BRIDGE_API_KEY`) solo aplica en
  dev local con `BRIDGE_ALLOW_ENV_KEY_FALLBACK=true` y sin clave en BD;
  nunca en producción.
- `direct`: SQL Server directo (VPN/Tailscale). La contraseña se guarda
  cifrada AES-256-GCM con `ERP_CONFIG_ENCRYPTION_KEY` (base64 de 32
  bytes, `openssl rand -base64 32`) y nunca se devuelve en claro.
  `POST /admin/erp-config/test-connection` prueba la conexión con
  timeout corto sin tumbar el proceso.

El estado de sincronización (`lastSyncAt`, `lastError`, `syncCount`)
se registra en la configuración con cada ingesta del bridge.

## Flota, combustible, turnos y reportes (Fase 3)

- **Vehículos** con `tankCapacityLiters`, `currentFuelLiters` y
  `avgConsumptionKmPerLiter` (alta/edición admin). Los endpoints de
  flota exponen `fuelPercent` (null si no hay capacidad configurada) y
  `lowFuel` (umbral `FUEL_LOW_THRESHOLD_PERCENT`, default 20%).
- **Recarga**: gasto `gasolina` con `litersAdded`, o `amount /
  pricePerLiter`, o `fullTankReset` para calibrar al 100%. El nivel se
  mantiene en `[0, capacidad]` y cada movimiento queda en
  `vehicle_fuel_logs` (recarga, consumo, calibración, inicial).
  Calibración manual: `POST /fleet/vehicles/:id/fuel-calibration`
  (admin/supervisor, por litros o porcentaje).
- **Consumo por delivery**: al completar, distancia GPS filtrada de
  los puntos publicados (haversine, sin duplicados ni saltos
  imposibles) o estimación origen→destino ×1.3 si no hay GPS;
  `liters = distanceKm / avgConsumptionKmPerLiter`, piso en 0.
- **Turno obligatorio**: `claim` exige turno abierto con vehículo;
  sin turno devuelve `409`. El pedido persiste `shift_id` y
  `vehicle_id` para trazabilidad empleado ↔ vehículo ↔ pedido.
- **Reportes** (admin/supervisor, filtros `from`/`to` ISO,
  `employee_id`, `vehicle_id`; default últimos 30 días):
  `GET /admin/reports/employees|vehicles|shifts`. Desempeño con
  tiempos facturación→entrega y claim→entrega, materiales
  transportados y score auditable
  `clamp(100 + 2·positivas − 10·negativas, 0, 100)`
  (positivas: like/love/care; negativas: sad/angry).
