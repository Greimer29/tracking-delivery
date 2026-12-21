# PRODUCTION_VALIDATION_REPORT

Fecha: 2026-05-04T03:43:00Z
Commit desplegado en Railway: ac5ffabc

## Resumen ejecutivo

- Total tests ejecutados: 33
- Pasados: 18
- Fallados: 10
- No ejecutados: 1
- Datos informativos: 4

## Detalle por sección

### Sección 1 - Smoke tests HTTP

| Test | Resultado | Detalles |
|---|---|---|
| 1.1 API responde | ✅ pasó | HTTP 200 |
| 1.2 Endpoint de métricas | ✅ pasó | HTTP 200, outbox: no |
| 1.3 Endpoint protegido sin auth | ✅ pasó | HTTP 401 |
| 1.4 Bridge sin auth | ❌ falló | connection reset |
| 1.5 Bridge con auth correcta sin payload válido | ✅ pasó | HTTP 400 |

#### Test 1.1 — Output literal

```text
HTTP/1.1 200
Connection: keep-alive
Content-Length: 17
x-railway-cdn-edge: fastly/cache-rtm-ehrd2290049-RTM
content-type: application/json; charset=utf-8
date: Mon, 04 May 2026 03:41:39 GMT
server: railway-edge
set-cookie: adonis-session=s%3AeyJtZXNzYWdlIjoiOTI2ZWQ5NTctYjUyZC00MTBiLTkwNGUtY2VmNjVhZjQzYzUxIiwicHVycG9zZSI6ImFkb25pcy1zZXNzaW9uIn0.sRuaHO3HYn66Fwo60qN7ml1CuZyJui354qYOw7Y58yk; Max-Age=7200; Path=/; HttpOnly; Secure; SameSite=Lax
strict-transport-security: max-age=15552000
x-content-type-options: nosniff
x-frame-options: DENY
x-railway-edge: railway/europe-west4-drams3a
x-railway-request-id: 9qA6B81HQFmIXRiBw9P4nw
x-request-id: f691425f-2d3a-450c-8525-49f4ed6c81ef
x-cache: MISS
x-cache-hits: 0
x-served-by: cache-rtm-ehrd2290049-RTM

{"hello":"world"}
```

#### Test 1.2 — Output literal

```text
HTTP/1.1 200
Connection: keep-alive
Content-Length: 234
x-railway-cdn-edge: fastly/cache-iad-kiad7000100-IAD
content-type: application/json; charset=utf-8
date: Mon, 04 May 2026 03:41:44 GMT
server: railway-edge
set-cookie: adonis-session=s%3AeyJtZXNzYWdlIjoiMjQ3YzM1Y2QtYWQyYy00ZDVmLWFmMmItYjY1NGMzODY3MmZjIiwicHVycG9zZSI6ImFkb25pcy1zZXNzaW9uIn0.sByMH1cqD0ANkh0NlLf2tB0cPFwT1OIkbLWgiyL_MAc; Max-Age=7200; Path=/; HttpOnly; Secure; SameSite=Lax
strict-transport-security: max-age=15552000
x-content-type-options: nosniff
x-frame-options: DENY
x-railway-edge: railway/us-east4-eqdc4a
x-railway-request-id: w5aJYbx1QhKoth2mBhdwDg
x-request-id: 97dd9fb2-b8c0-4243-b8d6-e39012fdad82
x-cache: MISS
x-cache-hits: 0
x-served-by: cache-iad-kiad7000100-IAD

{"events":{"inboundProcessed":6},"ws":{"port":null},"realtime":{"wsConnections":0,"wsReconnects":0,"wsPayloadErrors":0,"eventsPublished":0,"eventsDroppedOutOfOrder":0,"locationPublished":0,"locationRejected":0,"lastEventLatencyMs":0}}
```

#### Test 1.3 — Output literal

```text
HTTP/1.1 401
Connection: keep-alive
Content-Length: 46
x-railway-cdn-edge: fastly/cache-iad-kiad7000078-IAD
content-type: application/json; charset=utf-8
date: Mon, 04 May 2026 03:41:49 GMT
server: railway-edge
set-cookie: adonis-session=s%3AeyJtZXNzYWdlIjoiMTVlN2Q2YTAtZGViMC00Njc2LWE0YzktNTgxZDI4MWEwZTIxIiwicHVycG9zZSI6ImFkb25pcy1zZXNzaW9uIn0.ZiEBpYh0gh-hsaD1pP8wc-TWh8NTXIHM2uD_nT4hHBw; Max-Age=7200; Path=/; HttpOnly; Secure; SameSite=Lax
strict-transport-security: max-age=15552000
x-content-type-options: nosniff
x-frame-options: DENY
x-railway-edge: railway/us-east4-eqdc4a
x-railway-request-id: 92ItfleqTs2-RomtBT7zVQ
x-request-id: 1741beb4-24b6-4c4b-b161-0bdff04cbff7
x-cache: MISS
x-cache-hits: 0
x-served-by: cache-iad-kiad7000078-IAD

{"errors":[{"message":"Unauthorized access"}]}
```

#### Test 1.4 — Output literal

```text
curl: (35) Recv failure: Connection was reset
```

#### Test 1.5 — Output literal

```text
HTTP/1.1 400
Connection: keep-alive
Content-Length: 81
x-railway-cdn-edge: fastly/cache-lga21943-LGA
content-type: application/json; charset=utf-8
date: Mon, 04 May 2026 03:42:00 GMT
server: railway-edge
set-cookie: adonis-session=s%3AeyJtZXNzYWdlIjoiMGVmNzRjYmItN2VmNC00N2IzLTgyMGItZDI0MzY2Yzg3MGU4IiwicHVycG9zZSI6ImFkb25pcy1zZXNzaW9uIn0.izRZTqZLU2r9VNdxBKpYKeqPJSjiFBhybJxdnFVa49U; Max-Age=7200; Path=/; HttpOnly; Secure; SameSite=Lax
strict-transport-security: max-age=15552000
x-content-type-options: nosniff
x-frame-options: DENY
x-railway-edge: railway/us-east4-eqdc4a
x-railway-request-id: 9GJUYXetTuGgcIoDGbGh5g
x-request-id: 087af7b3-5a68-454e-88e1-b61c5630ca32
x-cache: MISS
x-cache-hits: 0
x-served-by: cache-lga21943-LGA

{"message":"Payload invalido: se requiere invoice con numeroDocumento e items[]"}
```

### Sección 2 - WebSocket

| Test | Resultado | Detalles |
|---|---|---|
| 2.1 Conexión WebSocket | ✅ pasó | STATE OPENED |
| 2.2 Ping/Pong | ❌ falló | ERROR read ECONNRESET |

#### Test 2.1 — Output literal

```text
STATE OPENED
FINAL_STATE opened=true
```

#### Test 2.2 — Output literal

```text
ERROR read ECONNRESET
```

### Sección 3 - Estado inicial antes de prueba E2E

| Test | Resultado | Detalles |
|---|---|---|
| 3.1 Conteos en SQL Server | 📊 dato informativo | pendientes_0=0, sincronizadas_1=5, ultimo_numerod=*00000028 |
| 3.2 Top 5 SADEV | 📊 dato informativo | 5 filas |
| 3.3 Estado del bridge local | 📊 dato informativo | cola fallos vacía |
| 3.4 Tail log bridge | 📊 dato informativo | 20 líneas |

#### Test 3.1 — Output literal

```text
[
  {
    "pendientes_0": 0,
    "sincronizadas_1": 5,
    "ultimo_numerod": "*00000028"
  }
]
```

#### Test 3.2 — Output literal

```text
[
  {
    "NumeroD": "*00000028",
    "Status": 1,
    "Descrip": "Greimer P",
    "MtoTotal": 0.09
  },
  {
    "NumeroD": "*00000027",
    "Status": 1,
    "Descrip": "Prueba Grei",
    "MtoTotal": 14.22
  },
  {
    "NumeroD": "*00000026",
    "Status": 1,
    "Descrip": "Prueba5",
    "MtoTotal": 0.06
  },
  {
    "NumeroD": "*00000025",
    "Status": 1,
    "Descrip": "Prueba 2 sistema1",
    "MtoTotal": 0.09
  },
  {
    "NumeroD": "*00000024",
    "Status": 1,
    "Descrip": "Prueba Sistema",
    "MtoTotal": 0.09
  }
]
```

#### Test 3.3 — Output literal

`type _bridge_queue\failed_invoices.json`

```text
[]
```

`type _bridge_queue\state.json`

```text
{
  "lastSuccessfulSyncAt": "2026-05-04T02:48:41.668+00:00"
}
```

#### Test 3.4 — Output literal

```text
[2026-05-04T00:34:29.075+00:00] runCycle complete sent=0 fetched=5
[2026-05-04T00:39:37.085+00:00] pushToRailway ok numeroDocumento=*00000028 synced=0 unchanged=1
[2026-05-04T00:39:37.173+00:00] markSadevAsSynced ok numeroDocumento=*00000028 status=1 rows=1
[2026-05-04T00:39:37.381+00:00] pushToRailway ok numeroDocumento=*00000027 synced=0 unchanged=1
[2026-05-04T00:39:37.389+00:00] markSadevAsSynced ok numeroDocumento=*00000027 status=1 rows=1
[2026-05-04T00:39:37.622+00:00] pushToRailway ok numeroDocumento=*00000026 synced=0 unchanged=1
[2026-05-04T00:39:37.636+00:00] markSadevAsSynced ok numeroDocumento=*00000026 status=1 rows=1
[2026-05-04T00:39:37.848+00:00] pushToRailway ok numeroDocumento=*00000025 synced=0 unchanged=1
[2026-05-04T00:39:37.856+00:00] markSadevAsSynced ok numeroDocumento=*00000025 status=1 rows=1
[2026-05-04T00:39:38.095+00:00] pushToRailway ok numeroDocumento=*00000024 synced=0 unchanged=1
[2026-05-04T00:39:38.103+00:00] markSadevAsSynced ok numeroDocumento=*00000024 status=1 rows=1
[2026-05-04T00:39:38.113+00:00] fetchPendingInvoicesFromSqlServer start lastSuccessfulSyncAt=2026-05-04T00:34:29.074+00:00
[2026-05-04T00:39:38.130+00:00] fetchPendingInvoicesFromSqlServer ok rows=0
[2026-05-04T00:39:38.137+00:00] runCycle complete sent=0 fetched=0
[2026-05-04T00:40:41.198+00:00] fetchPendingInvoicesFromSqlServer start lastSuccessfulSyncAt=2026-05-04T00:39:38.136+00:00
[2026-05-04T00:40:41.259+00:00] fetchPendingInvoicesFromSqlServer ok rows=0
[2026-05-04T00:40:41.263+00:00] runCycle complete sent=0 fetched=0
[2026-05-04T02:48:41.531+00:00] fetchPendingInvoicesFromSqlServer start lastSuccessfulSyncAt=2026-05-04T00:40:41.261+00:00
[2026-05-04T02:48:41.665+00:00] fetchPendingInvoicesFromSqlServer ok rows=0
[2026-05-04T02:48:41.677+00:00] runCycle complete sent=0 fetched=0
```

### Sección 4 - E2E con factura real

Número de factura usada: `*00000029`

| Test | Resultado | Detalles |
|---|---|---|
| 4.1 Solicitar factura al usuario | ✅ pasó | usuario informó `*00000029` |
| 4.2 Verificar entrada en SADEV con Status=0 | ✅ pasó | aparece con Status=0 |
| 4.3 Conectividad pre-bridge | ✅ pasó | HTTP 200 |
| 4.4 Ejecutar bridge:run --once | ❌ falló | `Invalid column name 'Longitud'` |
| 4.5 Verificar Status=1 post-bridge | ❌ falló | permanece Status=0 |
| 4.6 Verificar timeline en Railway | ❌ falló | HTTP 200 con `events: []` |
| 4.7 Verificar log del bridge tras envío | ❌ falló | sin línea de envío exitoso de `*00000029` |
| 4.8 Verificar cola de fallos vacía | ✅ pasó | `[]` |

#### Test 4.2 — Output literal

```text
[
  {
    "NumeroD": "*00000029",
    "Status": 0,
    "Descrip": "GENERICO",
    "MtoTotal": 0.09
  }
]
```

#### Test 4.3 — Output literal

```text
HTTP/1.1 200
Connection: keep-alive
Content-Length: 234
x-railway-cdn-edge: fastly/cache-iad-kiad7000025-IAD
content-type: application/json; charset=utf-8
date: Mon, 04 May 2026 03:45:52 GMT
server: railway-edge
set-cookie: adonis-session=s%3AeyJtZXNzYWdlIjoiNDBjNzAxNGEtNWRjYy00YWUzLThlNWQtYmFjZmIwYzYyOWY1IiwicHVycG9zZSI6ImFkb25pcy1zZXNzaW9uIn0.SuskJtykiO1jxEoSJnKtaVmLfYiikDOZOZKsXM2I4RY; Max-Age=7200; Path=/; HttpOnly; Secure; SameSite=Lax
strict-transport-security: max-age=15552000
x-content-type-options: nosniff
x-frame-options: DENY
x-railway-edge: railway/us-east4-eqdc4a
x-railway-request-id: WkgdRa9cT-uZKzpF8u2xcg
x-request-id: a66c8d3f-e316-4b0b-a9d0-b10b525cbc29
x-cache: MISS
x-cache-hits: 0
x-served-by: cache-iad-kiad7000025-IAD

{"events":{"inboundProcessed":6},"ws":{"port":null},"realtime":{"wsConnections":1,"wsReconnects":0,"wsPayloadErrors":0,"eventsPublished":0,"eventsDroppedOutOfOrder":0,"locationPublished":0,"locationRejected":0,"lastEventLatencyMs":0}}
```

#### Test 4.4 — Output literal

```text
[ info ] bridge:run iniciado; intervalo=30s once=true
[ error ] bridge:run ciclo con error: Invalid column name 'Longitud'.
```

#### Test 4.5 — Output literal

```text
[
  {
    "NumeroD": "*00000029",
    "Status": 0,
    "Descrip": "GENERICO",
    "MtoTotal": 0.09
  }
]
```

#### Test 4.6 — Output literal

```text
HTTP/1.1 200
Connection: keep-alive
Content-Length: 43
x-railway-cdn-edge: fastly/cache-lga21947-LGA
content-type: application/json; charset=utf-8
date: Mon, 04 May 2026 03:46:39 GMT
server: railway-edge
set-cookie: adonis-session=s%3AeyJtZXNzYWdlIjoiNWE2YzZiNGEtMjg2OC00Y2E1LWI0ZjItYmNlMjZmMmNlNTUyIiwicHVycG9zZSI6ImFkb25pcy1zZXNzaW9uIn0.ui23g3sm89Q5WbmRfQXA1TncWHcNHJlJAhPD_Qe6kPc; Max-Age=7200; Path=/; HttpOnly; Secure; SameSite=Lax
strict-transport-security: max-age=15552000
x-content-type-options: nosniff
x-frame-options: DENY
x-railway-edge: railway/us-east4-eqdc4a
x-railway-request-id: Dv5rYU9RRd6hzl2fo3UVLg
x-request-id: 9d9131c3-3dee-42b3-b07b-2ccb9c5e0d03
x-cache: MISS
x-cache-hits: 0
x-served-by: cache-lga21947-LGA

{"numeroDocumento":"*00000029","events":[]}
```

#### Test 4.7 — Output literal

```text
[2026-05-03T23:39:44.454+00:00] fetchPendingInvoicesFromSqlServer ok rows=0
[2026-05-03T23:39:44.459+00:00] runCycle complete sent=0 fetched=0
[2026-05-04T00:34:27.114+00:00] fetchPendingInvoicesFromSqlServer start lastSuccessfulSyncAt=2026-05-03T23:39:44.457+00:00
[2026-05-04T00:34:27.250+00:00] fetchPendingInvoicesFromSqlServer ok rows=5
[2026-05-04T00:34:27.869+00:00] handleRetry queued numeroDocumento=*00000028 attempts=1 nextAttemptAt=2026-05-04T00:34:28.866+00:00 error=HTTP 401 : {"message":"No autorizado"}
[2026-05-04T00:34:28.287+00:00] handleRetry queued numeroDocumento=*00000027 attempts=1 nextAttemptAt=2026-05-04T00:34:29.283+00:00 error=HTTP 401 : {"message":"No autorizado"}
[2026-05-04T00:34:28.593+00:00] handleRetry queued numeroDocumento=*00000026 attempts=1 nextAttemptAt=2026-05-04T00:34:29.591+00:00 error=HTTP 401 : {"message":"No autorizado"}
[2026-05-04T00:34:28.881+00:00] handleRetry queued numeroDocumento=*00000025 attempts=1 nextAttemptAt=2026-05-04T00:34:29.879+00:00 error=HTTP 401 : {"message":"No autorizado"}
[2026-05-04T00:34:29.073+00:00] handleRetry queued numeroDocumento=*00000024 attempts=1 nextAttemptAt=2026-05-04T00:34:30.071+00:00 error=HTTP 401 : {"message":"No autorizado"}
[2026-05-04T00:34:29.075+00:00] runCycle complete sent=0 fetched=5
[2026-05-04T00:39:37.085+00:00] pushToRailway ok numeroDocumento=*00000028 synced=0 unchanged=1
[2026-05-04T00:39:37.173+00:00] markSadevAsSynced ok numeroDocumento=*00000028 status=1 rows=1
[2026-05-04T00:39:37.381+00:00] pushToRailway ok numeroDocumento=*00000027 synced=0 unchanged=1
[2026-05-04T00:39:37.389+00:00] markSadevAsSynced ok numeroDocumento=*00000027 status=1 rows=1
[2026-05-04T00:39:37.622+00:00] pushToRailway ok numeroDocumento=*00000026 synced=0 unchanged=1
[2026-05-04T00:39:37.636+00:00] markSadevAsSynced ok numeroDocumento=*00000026 status=1 rows=1
[2026-05-04T00:39:37.848+00:00] pushToRailway ok numeroDocumento=*00000025 synced=0 unchanged=1
[2026-05-04T00:39:37.856+00:00] markSadevAsSynced ok numeroDocumento=*00000025 status=1 rows=1
[2026-05-04T00:39:38.095+00:00] pushToRailway ok numeroDocumento=*00000024 synced=0 unchanged=1
[2026-05-04T00:39:38.103+00:00] markSadevAsSynced ok numeroDocumento=*00000024 status=1 rows=1
[2026-05-04T00:39:38.113+00:00] fetchPendingInvoicesFromSqlServer start lastSuccessfulSyncAt=2026-05-04T00:34:29.074+00:00
[2026-05-04T00:39:38.130+00:00] fetchPendingInvoicesFromSqlServer ok rows=0
[2026-05-04T00:39:38.137+00:00] runCycle complete sent=0 fetched=0
[2026-05-04T00:40:41.198+00:00] fetchPendingInvoicesFromSqlServer start lastSuccessfulSyncAt=2026-05-04T00:39:38.136+00:00
[2026-05-04T00:40:41.259+00:00] fetchPendingInvoicesFromSqlServer ok rows=0
[2026-05-04T00:40:41.263+00:00] runCycle complete sent=0 fetched=0
[2026-05-04T02:48:41.531+00:00] fetchPendingInvoicesFromSqlServer start lastSuccessfulSyncAt=2026-05-04T00:40:41.261+00:00
[2026-05-04T02:48:41.665+00:00] fetchPendingInvoicesFromSqlServer ok rows=0
[2026-05-04T02:48:41.677+00:00] runCycle complete sent=0 fetched=0
[2026-05-04T03:45:57.530+00:00] fetchPendingInvoicesFromSqlServer start lastSuccessfulSyncAt=2026-05-04T02:48:41.668+00:00
```

#### Test 4.8 — Output literal

```text
[]
```

### Sección 5 - Prueba de reintento

Número de factura usada: `*00000030`

| Test | Resultado | Detalles |
|---|---|---|
| 5.1 Solicitar otra factura | ✅ pasó | usuario informó `*00000030` |
| 5.2 Activar EMERGENCY_DISABLE en Railway | ✅ pasó | usuario confirmó listo |
| 5.3 Verificar endpoint responde 503 | ✅ pasó | HTTP 503 |
| 5.4 Ejecutar bridge con kill-switch activo | ❌ falló | `Invalid column name 'Longitud'` |
| 5.5 Verificar cola contiene la factura | ❌ falló | cola `[]`, no contiene `*00000030` |
| 5.6 Verificar SADEV sigue en Status=0 | ✅ pasó | Status=0 |
| 5.7 Desactivar EMERGENCY_DISABLE | ✅ pasó | usuario confirmó listo |
| 5.8 Reintentar bridge | ❌ falló | `Invalid column name 'Longitud'` |
| 5.9 Verificar SADEV ahora en Status=1 | ❌ falló | permanece Status=0 |
| 5.10 Verificar cola vacía | ✅ pasó | `[]` |

#### Test 5.3 — Output literal

```text
HTTP/1.1 503
Connection: keep-alive
Content-Length: 59
x-railway-cdn-edge: fastly/cache-rtm-ehrd2290023-RTM
content-type: application/json; charset=utf-8
date: Mon, 04 May 2026 03:51:26 GMT
server: railway-edge
set-cookie: adonis-session=s%3AeyJtZXNzYWdlIjoiMGRlMGEzMGYtZWYzNS00ZDQ1LWE1NDMtNDhlYmEzYzczODU1IiwicHVycG9zZSI6ImFkb25pcy1zZXNzaW9uIn0.pJUHJFbBGsK3HURkFsKHe5Zxq8ei7XY5gX7GtndxySw; Max-Age=7200; Path=/; HttpOnly; Secure; SameSite=Lax
strict-transport-security: max-age=15552000
x-content-type-options: nosniff
x-frame-options: DENY
x-railway-edge: railway/europe-west4-drams3a
x-railway-request-id: 0T98HSMsRFq3FQYow9P4nw
x-request-id: 3df483ca-a5f0-4edf-b1d1-8cbb9ffbd5b0
x-cache: MISS
x-cache-hits: 0
x-served-by: cache-rtm-ehrd2290023-RTM

{"message":"Service temporarily disabled by administrator"}
```

#### Test 5.4 — Output literal

```text
[ info ] bridge:run iniciado; intervalo=30s once=true
[ error ] bridge:run ciclo con error: Invalid column name 'Longitud'.
```

#### Test 5.5 — Output literal

```text
[]
```

#### Test 5.6 — Output literal

```text
[
  {
    "NumeroD": "*00000030",
    "Status": 0
  }
]
```

#### Test 5.8 — Output literal

```text
[ info ] bridge:run iniciado; intervalo=30s once=true
[ error ] bridge:run ciclo con error: Invalid column name 'Longitud'.
```

#### Test 5.9 — Output literal

```text
[
  {
    "NumeroD": "*00000030",
    "Status": 0
  }
]
```

#### Test 5.10 — Output literal

```text
[]
```

### Sección 6 - Tiempo real entre clientes

Pedido usado: `*00000026`

| Test | Resultado | Detalles |
|---|---|---|
| 6.1 Coordinación con usuario | ✅ pasó | dos clientes abiertos; pedido compartido `*00000026` |
| 6.2 Propagación cliente 1 → cliente 2 | ✅ pasó | `7 segundos` |
| 6.3 Propagación cliente 2 → cliente 1 | ✅ pasó | `12 segundos` |
| 6.4 Propagación de ubicación | ⚠️ no se pudo ejecutar | `no aplica` |

Tiempo propagación cliente 1 → 2: `7 segundos`  
Tiempo propagación cliente 2 → 1: `12 segundos`  
Tiempo propagación de ubicación: `no aplica`

#### Evidencia literal de usuario

```text
cliente1 -> cliente2: 7 segundos
cliente2->cliente1: 12 segundos
no aplica
```

## Hallazgos críticos

- Test 1.4: `curl: (35) Recv failure: Connection was reset`.
- Test 2.2: `ERROR read ECONNRESET`.
- Test 4.4 / 5.4 / 5.8: `Invalid column name 'Longitud'`.

## Hallazgos menores

- Observación de usuario durante Sección 6: `"en el dashboard de admin hay una Prueba Grei pero en el del repartidor no esta"`.

## Pendientes

- Sin pendientes de ejecución en esta batería.
