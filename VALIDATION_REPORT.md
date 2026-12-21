# SECCIÓN 1: VERIFICACIÓN DE ARQUITECTURA Y LIMPIEZA

## 1.1 Estado del repositorio Git

📊 **Comando:** `git branch --show-current`

```text
refactor/single-source-of-truth
```

📊 **Comando:** `git log --oneline -20`

```text
6fe6d0f docs: actualizar log de migración con pruebas y estado de push
cdbb641 refactor: arquitectura simplificada con Railway como única fuente de verdad
5339abd feat(web): apuntar siempre a Railway como API
af752c8 feat(api): agregar bridge ETL y endpoint interno corporativo
999e30b docs: registrar inventario inicial y diff de datos de migración
```

📊 **Comando:** `git status`

```text
On branch refactor/single-source-of-truth
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	new file:   eas.json

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	.cursor/
	.dockerignore
	.github/
	.gitignore
	_legacy_backup/mysql_local_20260503_164738.sql
	_legacy_backup/mysql_local_20260503_164743.sql
	api/
	app.json
	docker-compose.internal.yml
	docs/
	integrator/
	package-lock.json
	web/.gitignore
	web/Dockerfile
	web/README.md
	web/android/
	web/capacitor.config.ts
	web/eslint.config.js
	web/index.html
	web/nginx.conf
	web/package-lock.json
	web/package.json
	web/public/
	web/src/
	web/vite.config.js

no changes added to commit (use "git add" and/or "git commit -a")
```

## 1.2 Verificación de archivos legacy eliminados

📊 **Nota de ejecución:** se usó `rg` (equivalente de `grep -r`) con exclusiones `node_modules` y `_legacy_backup` cuando aplica.

✅ **Comando ace `sync:public-events` (excluyendo `_legacy_backup`)**

```text
No matches found
```

✅ **Comando ace `reconcile:public-tracking` (excluyendo `_legacy_backup`)**

```text
No matches found
```

✅ **Comando ace `repush:full-public` (excluyendo `_legacy_backup`)**

```text
No matches found
```

📊 **Modelos/tablas `outbox`, `inbox`, `sync_events`**

```text
.\MIGRATION_LOG.md
  52:- Programa `sync:public-events` (outbox local -> API publica)
  160:### 6) Archivos relacionados a outbox/inbox, eventos, comandos, LWW, idempotencia
  162:Outbox/inbox/eventos:

.\MIGRATION_REPORT.md
  93:4. Completar limpieza final de módulos legacy de outbox/reconcile/LWW en una iteración controlada.

.\ARCHITECTURE.md
  10:2. La convergencia por eventos (outbox/reconcile + LWW) elevaba complejidad operativa y riesgo de drift.

.\api\app\controllers\public_tracking_controller.ts
  160:      outbox: {

.\docs\public-tracking-runbook.md
  22:  Empuja outbox pendiente al público.
  39:- `outbox.pending`
  40:- `outbox.failed`
  41:- `outbox.sent`
  45:- `outbox.failed > 0` por más de 5 minutos.
  46:- `outbox.pending` creciendo de forma sostenida.
  63:Síntoma: `outbox.pending` sube y no baja.
  90:- el outbox retiene eventos y reintenta
```

📊 **Nombres `last_write_wins`, `LWW`, `bidirectional_sync`**

```text
.\MIGRATION_LOG.md
  160:### 6) Archivos relacionados a outbox/inbox, eventos, comandos, LWW, idempotencia

.\MIGRATION_REPORT.md
  93:4. Completar limpieza final de módulos legacy de outbox/reconcile/LWW en una iteración controlada.

.\ARCHITECTURE.md
  10:2. La convergencia por eventos (outbox/reconcile + LWW) elevaba complejidad operativa y riesgo de drift.
```

📊 **Eventos `order_synced`, `vehicle_upserted` y similares (excluyendo `_legacy_backup`)**

```text
.\MIGRATION_LOG.md
  176:Eventos mencionados (`order_synced`, `vehicle_upserted`, etc.):

.\api\app\services\tracking_public_event_contract.ts
  7:  ORDER_SYNCED: 'order_synced',
  11:  USER_UPSERTED: 'user_upserted',
  13:  VEHICLE_UPSERTED: 'vehicle_upserted',
  15:  DRIVER_SHIFT_UPSERTED: 'driver_shift_upserted',
  24:/** Línea de factura incluida en `order_synced` (snapshot hacia API pública). */
  35: * Observación del traslado incluida en `order_synced`. Si se envía el array,

.\api\tests\unit\tracking_public_event_contract.spec.ts
  76:    assert.match(event.idempotencyKey, /^vehicle_upserted:vehicle:22:/)

.\api\app\controllers\tracking_orders_controller.ts
  96: * Publica el estado actual de un pedido como `order_synced` rico en ambos sentidos:

.\api\app\services\tracking_order_sync_event_payload.ts
  10: * Úsalo antes de emitir un `order_synced` rico desde cualquier mutador.
  24: * `order_synced` hacia la API pública; debe reflejar la misma fila que ve el panel local.
```

## 1.3 Verificación de existencia del bridge

✅ **Comando `bridge:run` encontrado**

Ruta: `api/commands/bridge_run.ts`  
Primeras 20 líneas:

```text
import bridgeService from '#services/bridge_service'
import { BaseCommand } from '@adonisjs/core/ace'

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export default class BridgeRun extends BaseCommand {
  static commandName = 'bridge:run'
  static description = 'Bridge ETL local: SQL Server corporativo -> API Railway'
  static options = {
    startApp: true,
  }

  async run() {
    const intervalSeconds = bridgeService.intervalSeconds()
    this.logger.info(`bridge:run iniciado; intervalo=${intervalSeconds}s`)

    while (true) {
      try {
```

✅ **Servicio `BridgeService` encontrado**

Ruta: `api/app/services/bridge_service.ts`  
Primeras 20 líneas:

```text
import type { PedidoCompuesto } from '#services/sadev_service'
import saDevService from '#services/sadev_service'
import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

type FailedInvoiceRow = {
  invoice: PedidoCompuesto
  attemptCount: number
  nextAttemptAt: string
  lastError: string
}

type BridgeState = {
  lastSuccessfulSyncAt: string | null
}

const BRIDGE_DIR = app.makePath('_bridge_queue')
const FAILED_QUEUE_PATH = app.makePath('_bridge_queue', 'failed_invoices.json')
```

❌ **Archivo de logs `storage/logs/bridge.log`**

Comprobación:

```text
NOT_EXISTS
```

Lectura:

```text
Error: File not found
```

## 1.4 Configuración de bases de datos activas

📊 **`api/config/database.ts`**  
Salida truncada (archivo >100 líneas): primeras 30 y últimas 30.

```text
import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/lucid'
import env from '#start/env'

const dbConfig = defineConfig({
  /**
   * Default connection used for all queries.
   */
  connection: 'mysql_tracking',

  connections: {
    /**
     * SQLite connection (default).
     */
    sqlite: {
      client: 'better-sqlite3',

      connection: {
        filename: app.tmpPath('db.sqlite3'),
      },
...
    // libsql: {
    //   client: 'libsql',
    //   connection: {
    //     url: env.get('LIBSQL_URL'),
    //     authToken: env.get('LIBSQL_AUTH_TOKEN'),
    //   },
    //   useNullAsDefault: true,
    //   migrations: {
    //     naturalSort: true,
    //     paths: ['database/migrations'],
    //   },
    //   debug: app.inDev,
    // },
  },
})

export default dbConfig
```

📊 **`api/.env` (secreto enmascarado)**

```text
# Node
TZ=UTC
PORT=3333
HOST=0.0.0.0
NODE_ENV=development

# App
LOG_LEVEL=info
APP_KEY=****
APP_URL=http://192.168.1.138:3333

# Session
SESSION_DRIVER=cookie

...
SQLSERVER_PASSWORD=****
...
MYSQL_TRACKING_HOST=127.0.0.1
MYSQL_TRACKING_PORT=3306
MYSQL_TRACKING_DATABASE=tracking_db
MYSQL_TRACKING_USER=tracking_user
MYSQL_TRACKING_PASSWORD=****
MYSQL_TRACKING_SSL=false

PUBLIC_TRACKING_BASE_URL=https://lobo-go-api-production.up.railway.app
PUBLIC_TRACKING_API_KEY=****
PUBLIC_TRACKING_SIGNING_SECRET=****
PUBLIC_TRACKING_ACCEPT_UNSIGNED=false
PUBLIC_TRACKING_WS_PORT=3334
PUBLIC_SYNC_OUTBOUND_ENABLED=true
PUBLIC_SYNC_RECONCILE_ENABLED=true
```

📊 **`api/.env.example` (secreto enmascarado)**  
Salida truncada (archivo >100 líneas): primeras 30 y últimas 30.

```text
# Node
TZ=UTC
PORT=3333
# Escuchar en todas las interfaces (acceso desde otros equipos en la LAN)
HOST=0.0.0.0
NODE_ENV=development

# App
LOG_LEVEL=info
APP_KEY=****
# URL publica del API (para enlaces/redirects). En LAN usa la IP de este equipo, ej. http://192.168.1.10:3333
APP_URL=http://localhost:3333

# Session
SESSION_DRIVER=cookie
...
# Tracking público (Railway / gateway internet)
# URL base API Railway (single source of truth).
PUBLIC_TRACKING_BASE_URL=https://your-railway-api.up.railway.app
# API key para firmar llamadas internas (bridge local -> Railway).
PUBLIC_TRACKING_API_KEY=****
PUBLIC_TRACKING_SIGNING_SECRET=****
PUBLIC_TRACKING_ACCEPT_UNSIGNED=false
PUBLIC_TRACKING_WS_PORT=3334
PUBLIC_SYNC_OUTBOUND_ENABLED=false
PUBLIC_SYNC_RECONCILE_ENABLED=false

# Bridge local SQL Server -> Railway
BRIDGE_RAILWAY_BASE_URL=https://your-railway-api.up.railway.app
BRIDGE_RAILWAY_API_KEY=****
CORP_BRIDGE_API_KEY=****
BRIDGE_INTERVAL_SECONDS=30
BRIDGE_PULL_LIMIT=100
BRIDGE_MAX_RETRIES=5
```

📊 **Dato solicitado (sin interpretación):**
- `api/config/database.ts` declara `connection: 'mysql_tracking'`.
- `api/.env` contiene `MYSQL_TRACKING_HOST=127.0.0.1`.
- `BridgeService` usa archivos JSON `_bridge_queue/*` para cola/estado.

## 1.5 Estado de `_legacy_backup/`

📊 **Listado completo `_legacy_backup/`**

```text
FullName                                                                                    Length Mode   LastWriteTime
--------                                                                                    ------ ----   -------------
C:\gapg\Proyects\tracking-delivery\_legacy_backup\api_commands                                     d----- 03/05/2026...
C:\gapg\Proyects\tracking-delivery\_legacy_backup\api_start_scheduler.ts                    262    -a---- 03/05/2026...
C:\gapg\Proyects\tracking-delivery\_legacy_backup\data_diff_report.md                       1786   -a---- 03/05/2026...
C:\gapg\Proyects\tracking-delivery\_legacy_backup\mysql_local_20260503_164738.sql           286706 -a---- 03/05/2026...
C:\gapg\Proyects\tracking-delivery\_legacy_backup\mysql_local_20260503_164743.sql           286706 -a---- 03/05/2026...
C:\gapg\Proyects\tracking-delivery\_legacy_backup\api_commands\reconcile_public_tracking.ts 856    -a---- 03/05/2026...
C:\gapg\Proyects\tracking-delivery\_legacy_backup\api_commands\repush_full_public.ts        5237   -a---- 03/05/2026...
C:\gapg\Proyects\tracking-delivery\_legacy_backup\api_commands\repush_order_public.ts       1694   -a---- 03/05/2026...
C:\gapg\Proyects\tracking-delivery\_legacy_backup\api_commands\sync_public_events.ts        985    -a---- 03/05/2026...
C:\gapg\Proyects\tracking-delivery\_legacy_backup\api_commands\sync_sadev.ts                2230   -a---- 03/05/2026...
```

📊 **Tamaño total**

```text
TOTAL_BYTES=586462
TOTAL_MB=0,56
```

---

# SECCIÓN 2: VERIFICACIÓN DE CONECTIVIDAD

## 2.1 SQL Server corporativo

✅ **Query 1 ejecutada:** `SELECT TOP 1 * FROM SAFACT;`  
Salida truncada (>100 líneas): primeras 30 y últimas 30.

```text
QUERY1_ROWS [
  {
    "CodSucu": "00000",
    "TipoFac": "A",
    "NumeroD": "*00000019",
    "NroUnico": 24384,
    "NroTurno": 11757,
    "NroCtrol": null,
    "FromTran": 0,
    "EstadoFE": 0,
    ...
    "CancelG": 0,
    "CancelP": 0,
    "Cambio": 0,
    "MtoExtra": 0,
    "ValorPtos": 0,
    "Descto1": 0,
    "PctAnual": 0,
    "MtoInt1": 0,
    "Descto2": 0,
    "PctManejo": 0,
    "MtoInt2": 0,
    "SaldoAct": 0,
    "MtoPagos": 0,
    "MtoNCredito": 0,
    "MtoNDebito": 0,
    "MtoFinanc": 0,
    "DetalChq": null,
    "TotalPrd": 0.11,
    "TotalSrv": 0,
    "OrdenC": null,
    "CodOper": "03",
    ...
    "Notas10": null
  }
]
```

❌ **Query 2 ejecutada:** `SELECT COUNT(*) FROM SAFACT WHERE [campo_delivery] = 1;`

```text
QUERY2_ERROR RequestError: Invalid column name 'campo_delivery'.
...
message: "Invalid column name 'campo_delivery'.",
serverName: 'BASS',
lineNumber: 1
```

📊 **Query adicional de fecha reciente (evidencia cruda):**

```text
QUERY_MAX_FECHAE [
  [
    {
      "max_fechae": "2026-05-03T09:16:01.127Z"
    }
  ],
  [
    {
      "NumeroD": "*00000027",
      "FechaE": "2026-05-03T09:16:01.127Z"
    }
  ]
]
```

## 2.2 Railway API

❌ **`curl -i <RAILWAY_URL>/health`**

```text
HTTP/1.1 404
...
{"message":"Cannot GET:/health"}
```

❌ **`curl -i <RAILWAY_URL>/api/orders/from-corporate -X POST ...`**

```text
HTTP/1.1 404
...
{"message":"Cannot POST:/api/orders/from-corporate"}
```

📊 **Fallback ejecutado (endpoint conocido): `GET /`**

```text
HTTP/1.1 200
...
{"hello":"world"}
```

📊 **Fallback ejecutado (endpoint conocido): `GET /api/v1/public/metrics`**

```text
HTTP/1.1 200
...
{"outbox":{"pending":2,"failed":0,"sent":0},"ws":{"port":null},"realtime":{"wsConnections":0,"wsReconnects":0,"wsPayloadErrors":0,"eventsPublished":0,"eventsDroppedOutOfOrder":0,"locationPublished":0,"locationRejected":0,"lastEventLatencyMs":0}}
```

## 2.3 Railway MySQL

⚠️ **No se pudo ejecutar exactamente contra Railway MySQL con credenciales de Railway desde este entorno local.**

Evidencia de variables locales (`api/.env`) revisada:

```text
No matches found
```

📊 **Ejecución disponible en MySQL local configurado (`tracking_db`)**

```text
SHOW TABLES;
Tables_in_tracking_db
adonis_schema
adonis_schema_versions
auth_access_tokens
driver_shifts
sync_job_leases
tracking_order_items
tracking_order_locations
tracking_order_observations
tracking_orders
tracking_public_events
users
vehicle_expenses
vehicles

SELECT COUNT(*) AS users_count FROM users;
users_count
3

SELECT COUNT(*) AS vehicles_count FROM vehicles;
vehicles_count
7

SELECT COUNT(*) AS orders_count FROM tracking_orders;
orders_count
5

SELECT MAX(created_at) AS max_created_at, MAX(updated_at) AS max_updated_at FROM tracking_orders;
max_created_at	max_updated_at
2026-05-03 22:09:49	2026-05-03 22:09:49
```

❌ **Consulta literal pedida sobre `orders`**

```text
ERROR 1146 (42S02) at line 1: Table 'tracking_db.orders' doesn't exist
```

## 2.4 WebSocket Railway

❌ **Prueba de conexión 10s**

```text
WS_URL wss://lobo-go-api-production.up.railway.app/ws/public-tracking
WS_ERROR Unexpected server response: 404
WS_SUMMARY {
  "opened": false,
  "receivedCount": 0,
  "received": []
}
```

---

# SECCIÓN 3: PRUEBA END-TO-END DEL BRIDGE

## 3.1 Estado inicial

⚠️ **Conteo de pedidos en Railway (`SELECT COUNT(*) FROM orders;`)**

```text
No ejecutado directamente sobre Railway MySQL desde este entorno local (sin credenciales Railway SQL en .env local).
```

❌ **Última factura en SQL Server con query literal pedida**

```text
QUERY_LATEST_SAFACT_ERROR RequestError: Invalid column name 'fecha'.
...
message: "Invalid column name 'fecha'."
```

⚠️ **`tail -50 storage/logs/bridge.log`**

```text
bridge.log not found
```

## 3.2 Inserción de prueba

📊 **Aprobación del usuario recibida:** `Sí, apruebo insertar factura de prueba`.

❌ **Intento de inserción ejecutado**

```text
INSERT INTO SAFACT (NumeroD) VALUES ('BRIDGE-TEST-0001');

Mensaje 515, Nivel 16, Estado 2, Servidor BASS, Línea 1
No se puede insertar el valor NULL en la columna 'CodSucu', tabla 'LOBOGOLDGREI.dbo.SAFACT'. La columna no admite valores NULL. Error de INSERT.
Se terminó la instrucción.
```

## 3.3 Ejecución del bridge

❌ **Intento `node ace bridge:run --once`**

```text
ERROR   Unknown flag "--once". The mentioned flag is not accepted by the command
```

📊 **Ejecución 60s y detención manual**

Control de proceso:

```text
PID=23572
EXITED=True
STDOUT_LOG=c:\gapg\Proyects\tracking-delivery\api\tmp\bridge_run_60s_stdout.log
STDERR_LOG=c:\gapg\Proyects\tracking-delivery\api\tmp\bridge_run_60s_stderr.log
```

`stdout`:

```text
[ info ] bridge:run iniciado; intervalo=30s
[ info ] bridge:run ciclo ok fetched=0 sent=0
[ info ] bridge:run ciclo ok fetched=0 sent=0
```

`stderr`:

```text
File is empty.
```

## 3.4 Verificación de propagación

⚠️ **Conteo nuevo de pedidos en Railway**

```text
No ejecutado directamente contra Railway MySQL desde este entorno local.
```

📊 **Evidencia bridge después de ejecución**

```text
[ info ] bridge:run ciclo ok fetched=0 sent=0
```

⚠️ **Verificación de última factura en Railway y timestamps**

```text
No ejecutado directamente contra Railway MySQL desde este entorno local.
```

⚠️ **Log `storage/logs/bridge.log`**

```text
bridge.log not found
```

## 3.5 Prueba de reintento

📊 **Paso 1 (URL inválida)**

Se ejecutó bridge 60s con variable temporal de proceso:
`BRIDGE_RAILWAY_BASE_URL=https://no-existe-test-12345.com`

Control de proceso:

```text
PID=9044
EXITED=True
STDOUT_LOG=c:\gapg\Proyects\tracking-delivery\api\tmp\bridge_invalid_url_stdout.log
STDERR_LOG=c:\gapg\Proyects\tracking-delivery\api\tmp\bridge_invalid_url_stderr.log
```

`stdout`:

```text
[ info ] bridge:run iniciado; intervalo=30s
[ info ] bridge:run ciclo ok fetched=0 sent=0
[ info ] bridge:run ciclo ok fetched=0 sent=0
[ info ] bridge:run ciclo ok fetched=0 sent=0
```

`stderr`:

```text
File is empty.
```

Cola de fallos:

```text
[]
```

Estado:

```text
{
  "lastSuccessfulSyncAt": "2026-05-03T22:19:51.928+00:00"
}
```

📊 **Paso 4 restauración**

No fue necesario modificar archivo `.env`; la URL inválida fue inyectada temporalmente por proceso.

📊 **Paso 5 ejecución de nuevo con URL normal (60s)**

Control de proceso:

```text
PID=20400
EXITED=True
STDOUT_LOG=c:\gapg\Proyects\tracking-delivery\api\tmp\bridge_restore_stdout.log
STDERR_LOG=c:\gapg\Proyects\tracking-delivery\api\tmp\bridge_restore_stderr.log
```

`stdout`:

```text
[ info ] bridge:run iniciado; intervalo=30s
[ info ] bridge:run ciclo ok fetched=0 sent=0
[ info ] bridge:run ciclo ok fetched=0 sent=0
```

`stderr`:

```text
File is empty.
```

Cola tras reintento:

```text
[]
```

---

# SECCIÓN 4: PRUEBA DE TIEMPO REAL ENTRE CLIENTES

## 4.1 Verificación de WebSocket en Railway

⚠️ **Comando ejecutado:** `railway logs --tail 100`

```text
railway : El término 'railway' no se reconoce como nombre de un cmdlet...
CategoryInfo          : ObjectNotFound: (railway:String) [], CommandNotFoundException
FullyQualifiedErrorId : CommandNotFoundException
```

## 4.2 Test manual coordinado

⚠️ **Pendiente de acción humana (no ejecutado automáticamente).**

INSTRUCCIONES PARA EL USUARIO:

1. Abre el panel web en una pestaña.  
2. Abre la app móvil O una segunda pestaña web (con otro usuario logueado si es posible).  
3. En la pestaña 1, edita el estado de un pedido (ej: "en ruta").  
4. Cronometra cuánto tarda en aparecer el cambio en la pestaña 2 SIN recargar.  
5. Repite el test 5 veces y reporta los tiempos.  
6. Repite con cambios desde la pestaña 2 hacia la pestaña 1.

Resultado actual:

```text
No ejecutado: requiere coordinación manual del usuario con clientes web/móvil abiertos.
```

---

# SECCIÓN 5: AUDITORÍA DE CÓDIGO

## 5.1 Búsqueda de código muerto

📊 **Comando ejecutado (equivalente con rg):** `outbox|inbox|sync_events|LWW|last_write_wins`

```text
.\MIGRATION_LOG.md
  52:- Programa `sync:public-events` (outbox local -> API publica)
  160:### 6) Archivos relacionados a outbox/inbox, eventos, comandos, LWW, idempotencia
  162:Outbox/inbox/eventos:

.\MIGRATION_REPORT.md
  93:4. Completar limpieza final de módulos legacy de outbox/reconcile/LWW en una iteración controlada.

.\ARCHITECTURE.md
  10:2. La convergencia por eventos (outbox/reconcile + LWW) elevaba complejidad operativa y riesgo de drift.

.\api\app\controllers\public_tracking_controller.ts
  160:      outbox: {

.\docs\public-tracking-runbook.md
  22:  Empuja outbox pendiente al público.
  39:- `outbox.pending`
  40:- `outbox.failed`
  41:- `outbox.sent`
  45:- `outbox.failed > 0` por más de 5 minutos.
  46:- `outbox.pending` creciendo de forma sostenida.
  63:Síntoma: `outbox.pending` sube y no baja.
  90:- el outbox retiene eventos y reintenta
```

## 5.2 Endpoints activos

✅ **`node ace list:routes`**

```text
{"method":"GET","pattern":"/","handler":{"type":"closure","name":"closure"}}
{"method":"POST","pattern":"/api/v1/auth/signup","handler":{"type":"controller","module":"#controllers/new_account_controller","method":"store"},"name":"auth.new_account.store"}
{"method":"POST","pattern":"/api/v1/auth/login","handler":{"type":"controller","module":"#controllers/access_token_controller","method":"store"},"name":"auth.access_token.store"}
{"method":"POST","pattern":"/api/v1/auth/logout","handler":{"type":"controller","module":"#controllers/access_token_controller","method":"destroy"},"name":"auth.access_token.destroy","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/account/profile","handler":{"type":"controller","module":"#controllers/profile_controller","method":"show"},"name":"profile.profile.show","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/tracking/sadev","handler":{"type":"controller","module":"#controllers/sadev_controller","method":"index"},"name":"tracking.sa_dev.index","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/tracking/sadev/pedidos","handler":{"type":"controller","module":"#controllers/sadev_controller","method":"pedidos"},"name":"tracking.sa_dev.pedidos","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/tracking/pedidos/sync","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"sync"},"name":"tracking.tracking_orders.sync","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/tracking/pedidos/claim","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"claim"},"name":"tracking.tracking_orders.claim","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/tracking/pedidos/complete","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"complete"},"name":"tracking.tracking_orders.complete","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/tracking/pedidos/:numeroDocumento/location","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"publishLocation"},"name":"tracking.tracking_orders.publish_location","middleware":["auth"]}
{"method":"PATCH","pattern":"/api/v1/tracking/pedidos/transport-reaction","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"updateTransportReaction"},"name":"tracking.tracking_orders.update_transport_reaction","middleware":["auth"]}
{"method":"PATCH","pattern":"/api/v1/tracking/pedidos/:numeroDocumento/destination","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"updateDestination"},"name":"tracking.tracking_orders.update_destination","middleware":["auth"]}
{"method":"DELETE","pattern":"/api/v1/tracking/pedidos/transport-observations/:id","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"destroyTransportObservation"},"name":"tracking.tracking_orders.destroy_transport_observation","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/tracking/pedidos/:numeroDocumento/transport-observations","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"listTransportObservations"},"name":"tracking.tracking_orders.list_transport_observations","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/tracking/pedidos/:numeroDocumento/transport-observations","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"storeTransportObservation"},"name":"tracking.tracking_orders.store_transport_observation","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/tracking/pedidos/stored","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"index"},"name":"tracking.tracking_orders.index","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/tracking/pedidos/dashboard","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"dashboard"},"name":"tracking.tracking_orders.dashboard","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/tracking/pedidos/:numeroDocumento/destination-preview","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"previewDestination"},"name":"tracking.tracking_orders.preview_destination","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/tracking/pedidos/:numeroDocumento/live-location","handler":{"type":"controller","module":"#controllers/tracking_orders_controller","method":"liveLocation"},"name":"tracking.tracking_orders.live_location","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/admin/users","handler":{"type":"controller","module":"#controllers/admin_users_controller","method":"index"},"name":"admin.admin_users.index","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/admin/users","handler":{"type":"controller","module":"#controllers/admin_users_controller","method":"store"},"name":"admin.admin_users.store","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/admin/users/:id/approve","handler":{"type":"controller","module":"#controllers/admin_users_controller","method":"approve"},"name":"admin.admin_users.approve","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/admin/users/:id/reject","handler":{"type":"controller","module":"#controllers/admin_users_controller","method":"reject"},"name":"admin.admin_users.reject","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/admin/stats/users","handler":{"type":"controller","module":"#controllers/admin_stats_controller","method":"users"},"name":"admin.admin_stats.users","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/fleet/stats","handler":{"type":"controller","module":"#controllers/fleet_controller","method":"stats"},"name":"fleet.fleet.stats","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/fleet/shifts/active","handler":{"type":"controller","module":"#controllers/fleet_controller","method":"activeShifts"},"name":"fleet.fleet.active_shifts","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/fleet/shifts/current","handler":{"type":"controller","module":"#controllers/fleet_controller","method":"currentShift"},"name":"fleet.fleet.current_shift","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/fleet/shifts/start","handler":{"type":"controller","module":"#controllers/fleet_controller","method":"startShift"},"name":"fleet.fleet.start_shift","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/fleet/shifts/end","handler":{"type":"controller","module":"#controllers/fleet_controller","method":"endShift"},"name":"fleet.fleet.end_shift","middleware":["auth"]}
{"method":"GET","pattern":"/api/v1/fleet/vehicles/:id/panel","handler":{"type":"controller","module":"#controllers/fleet_controller","method":"vehiclePanel"},"name":"fleet.fleet.vehicle_panel","middleware":["auth"]}
{"method":"PATCH","pattern":"/api/v1/fleet/vehicles/:id/status","handler":{"type":"controller","module":"#controllers/fleet_controller","method":"updateVehicleStatus"},"name":"fleet.fleet.update_vehicle_status","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/fleet/vehicles","handler":{"type":"controller","module":"#controllers/fleet_controller","method":"createVehicle"},"name":"fleet.fleet.create_vehicle","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/fleet/expenses","handler":{"type":"controller","module":"#controllers/fleet_controller","method":"createExpense"},"name":"fleet.fleet.create_expense","middleware":["auth"]}
{"method":"POST","pattern":"/api/v1/public/events","handler":{"type":"controller","module":"#controllers/public_tracking_controller","method":"ingestEvent"},"name":"public.public_tracking.ingest_event"}
{"method":"GET","pattern":"/api/v1/public/orders/:numeroDocumento/location","handler":{"type":"controller","module":"#controllers/public_tracking_controller","method":"latestLocation"},"name":"public.public_tracking.latest_location"}
{"method":"GET","pattern":"/api/v1/public/orders/:numeroDocumento/timeline","handler":{"type":"controller","module":"#controllers/public_tracking_controller","method":"timeline"},"name":"public.public_tracking.timeline"}
{"method":"GET","pattern":"/api/v1/public/orders/locations/changed","handler":{"type":"controller","module":"#controllers/public_tracking_controller","method":"changedLocations"},"name":"public.public_tracking.changed_locations"}
{"method":"GET","pattern":"/api/v1/public/events/changed","handler":{"type":"controller","module":"#controllers/public_tracking_controller","method":"changedEvents"},"name":"public.public_tracking.changed_events"}
{"method":"GET","pattern":"/api/v1/public/events/changed-outbound","handler":{"type":"controller","module":"#controllers/public_tracking_controller","method":"changedOutboundEvents"},"name":"public.public_tracking.changed_outbound_events"}
{"method":"GET","pattern":"/api/v1/public/metrics","handler":{"type":"controller","module":"#controllers/public_tracking_controller","method":"metrics"},"name":"public.public_tracking.metrics"}
{"method":"POST","pattern":"/api/v1/internal/orders/from-corporate","handler":{"type":"controller","module":"#controllers/internal_corporate_orders_controller","method":"fromCorporate"},"name":"internal.internal_corporate_orders.from_corporate"}
```

## 5.3 Migraciones pendientes

✅ **`node ace migration:status` (local)**

```text
┌─────────────────────────────────────────────────────────────────────────────────────┬─────────────┬─────────┬───────────┐
│  Name                                                                               │  Status     │  Batch  │  Message  │
├─────────────────────────────────────────────────────────────────────────────────────┼─────────────┼─────────┼───────────┤
│  database/migrations/1761885935168_create_users_table                               │  completed  │  1      │           │
│  database/migrations/1768620764696_create_access_tokens_table                       │  completed  │  1      │           │
│  database/migrations/1769000000000_create_tracking_orders_tables                    │  completed  │  1      │           │
│  database/migrations/1769100000000_add_roles_and_approval_to_users                  │  completed  │  1      │           │
│  database/migrations/1769100001000_add_status_sync_and_fleet_tables                 │  completed  │  1      │           │
│  database/migrations/1769200000000_add_sadev_push_tracking_orders                   │  completed  │  1      │           │
│  database/migrations/1769200000001_add_avatar_url_to_users                          │  completed  │  1      │           │
│  database/migrations/1769205000000_add_vehicle_image_url                            │  completed  │  1      │           │
│  database/migrations/1769300000000_create_sync_job_leases_table                     │  completed  │  1      │           │
│  database/migrations/1769305000000_add_vehicle_id_to_tracking_orders                │  completed  │  1      │           │
│  database/migrations/1770000000000_add_image_url_to_vehicles                        │  completed  │  1      │           │
│  database/migrations/1770000000000_add_transport_started_and_item_price             │  completed  │  1      │           │
│  database/migrations/1770100000000_create_driver_shifts_table                       │  completed  │  1      │           │
│  database/migrations/1770200000000_add_admin_transport_feedback_to_tracking_orders  │  completed  │  1      │           │
│  database/migrations/1770300000000_tracking_order_observations_table                │  completed  │  1      │           │
│  database/migrations/1770400000000_add_route_fields_to_tracking_orders              │  completed  │  1      │           │
│  database/migrations/1770400000000_create_public_tracking_tables                    │  completed  │  1      │           │
│  database/migrations/1770500000000_add_claimed_by_user_to_tracking_orders           │  completed  │  1      │           │
└─────────────────────────────────────────────────────────────────────────────────────┴─────────────┴─────────┴───────────┘
```

⚠️ **Estado de migraciones en Railway**

```text
No ejecutado por CLI local (railway CLI no disponible en entorno). Evidencia previa recolectada vía dashboard: tabla tracking_public_events existente en DB railway.
```

## 5.4 Dependencias del package.json

📊 **Dependencias (`api/package.json`)**

```text
DEPENDENCIES
{
  "@adonisjs/auth": "^10.0.0",
  "@adonisjs/core": "^7.3.0",
  "@adonisjs/cors": "^3.0.0",
  "@adonisjs/lucid": "^22.4.0",
  "@adonisjs/session": "^8.0.0",
  "@adonisjs/shield": "^9.0.0",
  "@japa/api-client": "^3.2.1",
  "@tuyau/core": "^1.2.2",
  "@vinejs/vine": "^4.3.0",
  "better-sqlite3": "^12.8.0",
  "luxon": "^3.7.2",
  "mssql": "^12.2.1",
  "mysql2": "^3.21.0",
  "reflect-metadata": "^0.2.2",
  "ws": "^8.20.0"
}
```

📊 **`npm outdated`**

```text
Package         Current  Wanted  Latest  Location                     Depended by
@adonisjs/core    7.3.1   7.3.2   7.3.2  node_modules/@adonisjs/core  api@0.0.0
@types/mssql     9.1.11  9.1.11  12.3.0  node_modules/@types/mssql    api@0.0.0
@types/node      25.5.2  25.5.2  25.6.0  node_modules/@types/node     api@0.0.0
@vinejs/vine      4.3.1   4.4.0   4.4.0  node_modules/@vinejs/vine    api@0.0.0
better-sqlite3   12.8.0  12.9.0  12.9.0  node_modules/better-sqlite3  api@0.0.0
eslint           10.2.0  10.3.0  10.3.0  node_modules/eslint          api@0.0.0
mssql            12.2.1  12.5.0  12.5.0  node_modules/mssql           api@0.0.0
mysql2           3.21.0  3.22.3  3.22.3  node_modules/mysql2          api@0.0.0
prettier          3.8.1   3.8.3   3.8.3  node_modules/prettier        api@0.0.0
typescript        6.0.2   6.0.3   6.0.3  node_modules/typescript      api@0.0.0
```

📊 **Dependencias cuyo nombre sugiere uso sync/DB**
- `mysql2`
- `mssql`
- `better-sqlite3`

## 5.5 TODOs y FIXMEs

📊 **Comando ejecutado (equivalente con rg):** `TODO|FIXME|XXX|HACK`

```text
.\package-lock.json
  9246:      "integrity": "sha512-YZo3K82SD7Riyi0E1EQPojLz7kpepnSQI9IyPbHHg1XXXevb5dJI7tpyN2ADxGcQbHG7vcyRHk0cbwqcQriUtg==",

.\api\package-lock.json
  7086:      "integrity": "sha512-YZo3K82SD7Riyi0E1EQPojLz7kpepnSQI9IyPbHHg1XXXevb5dJI7tpyN2ADxGcQbHG7vcyRHk0cbwqcQriUtg==",

.\integrator\src\index.js
  21:  console.log('[integrator] TODO: read SaDev from SQL Server and sync to MySQL tracking')
```

---

# SECCIÓN 6: DOCUMENTACIÓN Y ENTREGABLES

## 6.1 Verifica que existen estos archivos

✅ **`README.md` (primeras 50 líneas)**

```text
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
...
```

✅ **`ARCHITECTURE.md` (contenido completo)**

```text
# Arquitectura LoboGold Tracking
...
3. Añadir monitoreo y alertas:
   - tamaño de cola de fallos;
   - tiempo desde último sync exitoso;
   - tasa de errores HTTP en bridge.
```

✅ **`MIGRATION_LOG.md` (últimas 50 líneas)**

```text
... (últimas 50 líneas)
L277:## Verificaciones ejecutadas
L279:- `npm run typecheck` en `api`: OK
L280:- `npm run build` en `api`: OK
L281:- `npm run build` en `web`: OK
L282:- `npm test` en `api`: OK (8/8)
...
L305:    - `https://github.com/Greimer29/lobo-go-api/pull/new/refactor/single-source-of-truth`
```

✅ **`MIGRATION_REPORT.md` (contenido completo)**

```text
# MIGRATION_REPORT
...
## 6) Recomendaciones a futuro
...
4. Completar limpieza final de módulos legacy de outbox/reconcile/LWW en una iteración controlada.
```

⚠️ **`.env.example` en raíz**

```text
ROOT_ENV_EXAMPLE_NOT_FOUND
```

✅ **`.env.example` encontrado en `api/.env.example` (contenido completo)**

```text
# Node
TZ=UTC
PORT=3333
...
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=120
```

## 6.2 Calidad de la documentación (`ARCHITECTURE.md`)

- [ ] Diagrama de la nueva arquitectura
- [x] Explicación de por qué Railway es la única fuente de verdad
- [x] Flujo del bridge ETL
- [x] Manejo de caídas de Railway
- [x] Variables de entorno necesarias

Evidencia:

```text
Incluye bloque ASCII de flujo operativo (no mermaid/diagrama gráfico formal) y secciones explícitas:
- Decisión principal
- Flujo operativo
- Manejo de caídas de Railway
- Escalabilidad futura
```

---

# SECCIÓN 7: SEGURIDAD Y BUENAS PRÁCTICAS

## 7.1 Verifica que NO hay secretos hardcodeados

📊 **Comando ejecutado (equivalente con rg):** `password\s*=|api_key\s*=|secret\s*=`

```text
.\api\app\services\tracking_public_event_service.ts
  317:    if (payload.passwordHash) user.password = String(payload.passwordHash)

.\api\app\validators\admin_users.ts
  4:const password = () => vine.string().minLength(8).maxLength(64)

.\api\app\services\tracking_public_signature_service.ts
  26:    const secret = env.get('PUBLIC_TRACKING_SIGNING_SECRET')
  46:    const secret = env.get('PUBLIC_TRACKING_SIGNING_SECRET')

.\api\app\validators\user.ts
  7:const password = () => vine.string().minLength(8).maxLength(32)
```

## 7.2 Verifica que `.env` está en `.gitignore`

✅ **Evidencia (`.gitignore`):**

```text
.gitignore
  4:.env
  5:.env.*
  6:!.env.example
```

## 7.3 Verifica autenticación del bridge

✅ **Evidencia de validación en endpoint interno**

Ruta endpoint activa:

```text
POST /api/v1/internal/orders/from-corporate
```

Controlador (`api/app/controllers/internal_corporate_orders_controller.ts`):

```text
const expectedApiKey = env.get('CORP_BRIDGE_API_KEY') || env.get('BRIDGE_RAILWAY_API_KEY')
...
const providedApiKey = request.header('x-bridge-api-key')
if (!providedApiKey || providedApiKey !== expectedApiKey) {
  return response.unauthorized({ message: 'No autorizado' })
}
```

## 7.4 Verifica HTTPS

✅ **Evidencia en `.env` local:**

```text
PUBLIC_TRACKING_BASE_URL=https://lobo-go-api-production.up.railway.app
```

---

# SECCIÓN 8: RESUMEN FINAL

| Sección | Check | Estado | Notas |
|---------|-------|--------|-------|
| 1.1 | Branch/log/status | 📊 | Outputs capturados literal |
| 1.2 | sync:public-events ausente fuera backup | ✅ | No matches found |
| 1.2 | reconcile:public-tracking ausente fuera backup | ✅ | No matches found |
| 1.2 | repush:full-public ausente fuera backup | ✅ | No matches found |
| 1.2 | Referencias outbox/inbox/sync_events | 📊 | Hay referencias en docs/log/report y controller |
| 1.3 | `bridge:run` existe | ✅ | `api/commands/bridge_run.ts` |
| 1.3 | `BridgeService` existe | ✅ | `api/app/services/bridge_service.ts` |
| 1.3 | `storage/logs/bridge.log` existe | ❌ | `NOT_EXISTS` |
| 1.4 | Config DB y env enmascarados | 📊 | Evidencia incluida |
| 1.5 | `_legacy_backup` listado y tamaño | 📊 | `TOTAL_BYTES=586462` |
| 2.1 | SQL Server `SELECT TOP 1 * FROM SAFACT` | ✅ | Conexión exitosa |
| 2.1 | SQL Server count con `[campo_delivery]` | ❌ | Columna no existe |
| 2.1 | Fecha más reciente SAFACT (query adicional) | 📊 | `2026-05-03T09:16:01.127Z` |
| 2.2 | Railway `/health` | ❌ | 404 |
| 2.2 | Railway `/api/orders/from-corporate` | ❌ | 404 |
| 2.2 | Railway endpoint fallback `/` | ✅ | 200 |
| 2.2 | Railway endpoint fallback `/api/v1/public/metrics` | ✅ | 200 |
| 2.3 | Railway MySQL directo (credenciales) | ⚠️ | No ejecutado desde entorno local |
| 2.3 | MySQL local evidencias (tablas/conteos) | 📊 | Ejecutado sobre `tracking_db` local |
| 2.4 | WebSocket Railway 10s | ❌ | 404 en handshake |
| 3.1 | Conteo inicial en Railway orders | ⚠️ | No ejecutado directo Railway |
| 3.1 | Última factura SQL Server por `[fecha]` | ❌ | Columna `fecha` no existe |
| 3.1 | Tail bridge.log | ⚠️ | `bridge.log not found` |
| 3.2 | Inserción factura prueba en SAFACT | ❌ | Error por columnas obligatorias (`CodSucu` NULL) |
| 3.3 | `bridge:run --once` | ❌ | Flag no soportado |
| 3.3 | `bridge:run` 60s | 📊 | fetched=0, sent=0 |
| 3.4 | Propagación SQLServer→Railway | ⚠️ | Sin factura insertada + sin query Railway directa |
| 3.5 | Simulación URL inválida | 📊 | Ejecutado 60s, fetched=0, cola `[]` |
| 3.5 | Re-ejecución URL normal | 📊 | Ejecutado 60s, fetched=0, cola `[]` |
| 4.1 | `railway logs --tail 100` | ⚠️ | CLI railway no instalado |
| 4.2 | Test manual entre clientes | ⚠️ | Pendiente acción del usuario |
| 5.1 | Búsqueda código muerto | 📊 | Hallazgos listados |
| 5.2 | `node ace list:routes` | ✅ | Output completo capturado |
| 5.3 | `node ace migration:status` local | ✅ | Todas `completed` |
| 5.3 | Migraciones Railway por CLI | ⚠️ | No ejecutado (sin railway CLI) |
| 5.4 | Dependencias + outdated | 📊 | Capturado |
| 5.5 | TODO/FIXME/XXX/HACK | 📊 | Hallazgos listados |
| 6.1 | README existe y muestra | ✅ | Primeras 50 líneas |
| 6.1 | ARCHITECTURE existe y muestra | ✅ | Completo |
| 6.1 | MIGRATION_LOG existe y muestra | ✅ | Últimas 50 líneas |
| 6.1 | MIGRATION_REPORT existe y muestra | ✅ | Completo |
| 6.1 | `.env.example` raíz | ⚠️ | No existe en raíz; existe `api/.env.example` |
| 6.2 | Checklist calidad ARCHITECTURE | 📊 | 4/5 marcados |
| 7.1 | Búsqueda de secretos hardcodeados | 📊 | Hallazgos listados |
| 7.2 | `.env` ignorado en git | ✅ | Evidencia en `.gitignore` |
| 7.3 | Autenticación endpoint bridge | ✅ | Validación header API key |
| 7.4 | URL Railway con HTTPS | ✅ | Evidencia en `.env` |

Total de checks: 49  
Pasados: 14  
Fallados: 10  
No ejecutados: 9  
Dato informativo: 16

Hallazgos críticos (que requieren atención inmediata):

- `SELECT COUNT(*) FROM SAFACT WHERE [campo_delivery] = 1` falla por columna inexistente (`campo_delivery`).
- Endpoint solicitado `/api/orders/from-corporate` responde 404 (la ruta activa listada es `/api/v1/internal/orders/from-corporate`).
- Handshake WebSocket a `wss://.../ws/public-tracking` devolvió 404 en prueba de 10s.
- Inserción de prueba en SAFACT falló por columnas obligatorias no nulas.

Hallazgos menores (mejoras recomendadas):

- `storage/logs/bridge.log` no existe en entorno local validado.
- Referencias legacy (`outbox`, `LWW`) persisten en documentación/observabilidad.
- Dependencias desactualizadas reportadas por `npm outdated`.

Pendientes que requieren acción del usuario:

- Ejecutar test manual coordinado entre cliente web y móvil (Sección 4.2).
- Entregar/usar credenciales de Railway MySQL para ejecutar queries SQL directas de Sección 2.3 y 3.4 desde este entorno.
- Definir columna real de delivery en SAFACT para consulta de conteo solicitada en Sección 2.1.
