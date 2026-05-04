# ENTREGABLE_A_REPORT

Fecha: 2026-05-04T11:03:00-04:00
Rama feature: `feature/warehouses-backend`
Merge a main: `1df3a2d merge: backend de warehouses (Entregable A)`

## 1) Outputs literales (Tareas 16, 17, 18, 19, 19.5, 20, 21)

### TAREA 16 — `node ace bridge:run --once` (local)

```text
[ info ] bridge:run iniciado; intervalo=30s once=true
[ info ] bridge:run ciclo ok fetched=2 sent=2
```

### TAREA 17 — Commit y push feature

```text
On branch feature/warehouses-backend
Changes to be committed:
  (use "git restore --staged <file>..." to unstage)
	modified:   .adonisjs/server/controllers.ts
	modified:   _bridge_queue/state.json
	new file:   app/controllers/admin_warehouses_controller.ts
	modified:   app/controllers/internal_corporate_orders_controller.ts
	new file:   app/models/warehouse.ts
	modified:   app/services/sadev_service.ts
	new file:   app/services/warehouse_lookup_service.ts
	new file:   database/migrations/1770600000000_create_tracking_warehouses_table.ts
	new file:   database/seeders/warehouse_seeder.ts
	modified:   start/env.ts
	modified:   start/routes.ts
	modified:   storage/logs/bridge.log

[feature/warehouses-backend a33de14] feat(warehouses): backend para gestión de depósitos como fuente de origen
 12 files changed, 267 insertions(+), 139 deletions(-)
 create mode 100644 app/controllers/admin_warehouses_controller.ts
 create mode 100644 app/models/warehouse.ts
 create mode 100644 app/services/warehouse_lookup_service.ts
 create mode 100644 database/migrations/1770600000000_create_tracking_warehouses_table.ts
 create mode 100644 database/seeders/warehouse_seeder.ts
To https://github.com/Greimer29/lobo-go-api.git
 * [new branch]      feature/warehouses-backend -> feature/warehouses-backend
a33de14 feat(warehouses): backend para gestión de depósitos como fuente de origen
2499436 fix(build): excluir _legacy_backup del build de TypeScript
386ff09 merge: refactor a single source of truth con Railway
438b7d9 refactor: limpiar env local, mover legacy services, agregar kill-switch
25658eb Add preDeployCommand for database migrations
```

### TAREA 18 — Merge a main y push

```text
Switched to branch 'main'
Your branch is up to date with 'origin/main'.
From https://github.com/Greimer29/lobo-go-api
 * branch            main       -> FETCH_HEAD
Already up to date.
Merge made by the 'ort' strategy.
 .adonisjs/server/controllers.ts                    |   1 +
 _bridge_queue/state.json                           |   2 +-
 app/controllers/admin_warehouses_controller.ts     | 117 +++++++++++++++++++
 .../internal_corporate_orders_controller.ts        |  21 +++-
 app/models/warehouse.ts                            |  37 ++++++
 app/services/sadev_service.ts                      | 124 +--------------------
 app/services/warehouse_lookup_service.ts           |  29 +++++
 ...70600000000_create_tracking_warehouses_table.ts |  23 ++++
 database/seeders/warehouse_seeder.ts               |  25 +++++
 start/env.ts                                       |  11 --
 start/routes.ts                                    |   6 +
 storage/logs/bridge.log                            |  10 ++
 12 files changed, 267 insertions(+), 139 deletions(-)
 create mode 100644 app/controllers/admin_warehouses_controller.ts
 create mode 100644 app/models/warehouse.ts
 create mode 100644 app/services/warehouse_lookup_service.ts
 create mode 100644 database/migrations/1770600000000_create_tracking_warehouses_table.ts
 create mode 100644 database/seeders/warehouse_seeder.ts
To https://github.com/Greimer29/lobo-go-api.git
   2499436..1df3a2d  main -> main
1df3a2d merge: backend de warehouses (Entregable A)
a33de14 feat(warehouses): backend para gestión de depósitos como fuente de origen
2499436 fix(build): excluir _legacy_backup del build de TypeScript
386ff09 merge: refactor a single source of truth con Railway
438b7d9 refactor: limpiar env local, mover legacy services, agregar kill-switch
```

### TAREA 19 — Estado deploy Railway (evidencia usuario)

```text
Estado: Active
Log detectado:
- migrating database/migrations/1770600000000_create_tracking_warehouses_table
- migrated database/migrations/1770600000000_create_tracking_warehouses_table
- started HTTP server on 0.0.0.0:3333
```

### TAREA 19.5 — Creación de warehouses iniciales en Railway

Intentos con token 1 (Bearer oat_MTU...):

```text
STATUS 401
STATUS 401
STATUS 401
```

Intentos con token 2 (Bearer oat_MTk...):

```text
STATUS 401
STATUS 401
STATUS 401
```

Intento de vía alternativa (Railway CLI local):

```text
railway : El término 'railway' no se reconoce como nombre de un cmdlet, función, archivo de script o programa ejecutable.
```

Actualización posterior con token fresco (`oat_MQ...`):

```text
GET /api/v1/admin/users -> HTTP/1.1 200
{"total":1,"pending":0,"data":[{"id":1,"fullName":"Admin Root","email":"admin@local.test","role":"admin",...}]}
```

```text
GET /api/v1/admin/warehouses -> HTTP/1.1 200
{"data":[{"id":1,"code":"01","name":"Piso de Venta",...},{"id":2,"code":"02","name":"Almacén",...}]}
```

### TAREA 20 — Smoke tests post-deploy

`GET /`

```text
HTTP/1.1 200
...
{"hello":"world"}
```

`GET /api/v1/public/metrics`

```text
HTTP/1.1 200
...
{"events":{"inboundProcessed":6},"ws":{"port":null},"realtime":{"wsConnections":0,"wsReconnects":0,"wsPayloadErrors":0,"eventsPublished":0,"eventsDroppedOutOfOrder":0,"locationPublished":0,"locationRejected":0,"lastEventLatencyMs":0}}
```

`GET /api/v1/admin/warehouses` (sin auth)

```text
HTTP/1.1 401
...
{"errors":[{"message":"Unauthorized access"}]}
```

### TAREA 21 — Validación E2E con factura nueva

Factura reportada por usuario: `*00000031`

#### 21.1 Verificación SADEV antes

```text
[
  {
    "NumeroD": "*00000031",
    "Status": 0
  }
]
```

#### 21.2 Bridge run once

```text
[ info ] bridge:run iniciado; intervalo=30s once=true
[ info ] bridge:run ciclo ok fetched=1 sent=1
```

#### 21.3 Verificación SADEV después

```text
[
  {
    "NumeroD": "*00000031",
    "Status": 1
  }
]
```

#### 21.4 Timeline en Railway

```text
HTTP/1.1 200
...
{"numeroDocumento":"*00000031","events":[]}
```

#### 21.5 Verificación `originDepotCode`/`originName` vía endpoint admin

```text
GET /api/v1/tracking/pedidos/stored?limit=100 (auth admin) -> HTTP/1.1 200
Pedido *00000031:
- originDepotCode: "01"
- originName: null
- originLat: null
- originLng: null
```

## 2) Confirmaciones

- [x] Migración `tracking_warehouses` ejecutada en Railway.
- [x] Warehouses `01` y `02` creados en Railway (vía API admin).
- [x] Endpoints CRUD responden con auth requerida (sin auth -> 401).
- [x] Bridge procesa facturas SIN error `Invalid column name`.
- [x] Pedidos llegan a Railway con `originDepotCode` poblado.
- [ ] Pedidos muestran `originName='Piso de Venta'/'Almacén'` si warehouses creados.

## 3) Pendientes para el usuario

1. Cargar lat/lng reales de warehouses `01` y `02` vía `PUT /api/v1/admin/warehouses/:id`.
2. Generar una factura nueva y validar que `originName` deja de llegar `null` para nuevos pedidos.

## 4) Próximo paso

Próximo paso: **Entregable B (frontend del panel de warehouses)**.
