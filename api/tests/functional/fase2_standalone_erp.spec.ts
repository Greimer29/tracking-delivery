import DriverShift from '#models/driver_shift'
import ErpConfiguration from '#models/erp_configuration'
import TrackingOrder from '#models/tracking_order'
import User, { APPROVAL_STATUSES, USER_ROLES } from '#models/user'
import Vehicle, { VEHICLE_STATUSES } from '#models/vehicle'
import rateLimiterService from '#services/rate_limiter_service'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

/**
 * Fase 2: standalone + pedidos manuales + Configurar ERP.
 * Sin SQLSERVER_* configurado: todo debe operar igual.
 */
const suffix = `${Date.now()}`
const bodyOf = (res: { body: () => unknown }): any => res.body()
let admin: User
let supervisor: User
let driver: User

async function makeUser(role: string, label: string) {
  return User.create({
    email: `f2-${label}-${suffix}@local.test`,
    fullName: label,
    password: 'test-password-123',
    role,
    approvalStatus: APPROVAL_STATUSES.APPROVED,
  })
}

test.group('Fase 2 · standalone, manual y Configurar ERP', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    // La suite Fase 1 agota la ventana del rate limiter público.
    rateLimiterService.reset()
    admin = await makeUser(USER_ROLES.ADMIN, 'admin')
    supervisor = await makeUser(USER_ROLES.SUPERVISOR, 'supervisor')
    driver = await makeUser(USER_ROLES.DRIVER, 'driver')
  })

  test('erp-config: 401 anon, 403 supervisor/driver, 200 admin standalone por defecto', async ({
    client,
    assert,
  }) => {
    await ErpConfiguration.query().delete()
    const anon = await client.get('/api/v1/admin/erp-config')
    anon.assertStatus(401)
    const asSupervisor = await client.get('/api/v1/admin/erp-config').loginAs(supervisor)
    asSupervisor.assertStatus(403)
    const asDriver = await client.get('/api/v1/admin/erp-config').loginAs(driver)
    asDriver.assertStatus(403)
    const asAdmin = await client.get('/api/v1/admin/erp-config').loginAs(admin)
    asAdmin.assertStatus(200)
    assert.equal(bodyOf(asAdmin).data.mode, 'standalone')
    assert.isFalse(bodyOf(asAdmin).data.hasBridgeKey)
  })

  test('pedido manual standalone: crear -> listar -> claim -> entrega -> token público', async ({
    client,
    assert,
  }) => {
    // Driver no puede crear; supervisor sí.
    const forbidden = await client
      .post('/api/v1/tracking/pedidos')
      .loginAs(driver)
      .json({ customerName: 'X', items: [{ descripcion: 'Cemento', cantidad: 1 }] })
    forbidden.assertStatus(403)

    const created = await client
      .post('/api/v1/tracking/pedidos')
      .loginAs(supervisor)
      .json({
        customerName: 'Ferretería El Tornillo',
        destinationAddress: 'Av. Principal 123',
        destinationLat: 8.2,
        destinationLng: -62.2,
        invoicedAt: DateTime.now().minus({ minutes: 30 }).toISO(),
        items: [
          { descripcion: 'Cemento gris 42.5kg', cantidad: 10, precio: 5, tipoMaterial: 'cemento' },
          { nombre: 'Cabilla 1/2', cantidad: 4, categoria: 'acero' },
        ],
      })
    created.assertStatus(201)
    const data = bodyOf(created).data
    assert.match(data.numeroDocumento, /^MAN-/)
    assert.equal(data.source, 'manual')
    assert.equal(data.customerName, 'Ferretería El Tornillo')
    assert.equal(data.status, 0)
    assert.equal(Number(data.montoTotal), 50)
    assert.lengthOf(data.items, 2)
    assert.equal(data.items[0].materialCategory, 'cemento')
    const numero = data.numeroDocumento as string

    // Listado lo incluye.
    const list = await client
      .get(`/api/v1/tracking/pedidos/stored?numeroD=${numero}`)
      .loginAs(admin)
    list.assertStatus(200)
    assert.lengthOf(bodyOf(list).data, 1)

    // Claim con turno de driver.
    const vehicle = await Vehicle.create({
      code: `MC-F2-${suffix.slice(-6)}`,
      name: 'Motocarrucha F2',
      operationalStatus: VEHICLE_STATUSES.ACTIVE,
      odometerKm: 0,
    } as never)
    await DriverShift.create({
      userId: driver.id,
      vehicleId: vehicle.id,
      startedAt: DateTime.now(),
    } as never)
    const claim = await client
      .post('/api/v1/tracking/pedidos/claim')
      .loginAs(driver)
      .json({ numeroDocumento: numero })
    claim.assertStatus(200)
    assert.equal(bodyOf(claim).status, 1)

    // Token público Fase 1 sobre pedido manual.
    const issued = await client
      .post(`/api/v1/tracking/pedidos/${numero}/public-token`)
      .loginAs(admin)
    issued.assertStatus(201)
    const track = await client.get(`/api/v1/public/track/${bodyOf(issued).token}`)
    track.assertStatus(200)
    assert.notInclude(JSON.stringify(bodyOf(track)), 'Ferretería')

    // Entrega sin ERP/SQL Server: no debe intentar SADEV.
    const complete = await client
      .post('/api/v1/tracking/pedidos/complete')
      .loginAs(driver)
      .json({ numeroDocumento: numero })
    complete.assertStatus(200)
    const order = await TrackingOrder.query().where('numeroDocumento', numero).firstOrFail()
    assert.equal(order.status, 2)
  })

  test('manual con código propio duplicado: 409', async ({ client }) => {
    const payload = {
      numeroDocumento: `MAN-DUP-${suffix}`,
      customerName: 'Cliente',
      items: [{ descripcion: 'Arena', cantidad: 1 }],
    }
    const first = await client.post('/api/v1/tracking/pedidos').loginAs(admin).json(payload)
    first.assertStatus(201)
    const second = await client.post('/api/v1/tracking/pedidos').loginAs(admin).json(payload)
    second.assertStatus(409)
  })

  test('direct: password cifrada en reposo y nunca devuelta; test-connection sin crash', async ({
    client,
    assert,
  }) => {
    const secret = 'sqlserver-secret-f2'
    const put = await client
      .put('/api/v1/admin/erp-config')
      .loginAs(admin)
      .json({
        mode: 'direct',
        directHost: '127.0.0.1',
        directPort: 1,
        directDatabase: 'SAINT',
        directUsername: 'sa',
        directPassword: secret,
      })
    put.assertStatus(200)
    assert.isTrue(bodyOf(put).data.direct.hasPassword)
    assert.notInclude(JSON.stringify(bodyOf(put)), secret)

    const row = await db.from('erp_configurations').first()
    assert.isNotNull(row.direct_password_ciphertext)
    assert.notInclude(String(row.direct_password_ciphertext), secret)
    assert.match(String(row.direct_password_ciphertext), /^v1\./)

    const get = await client.get('/api/v1/admin/erp-config').loginAs(admin)
    assert.notInclude(JSON.stringify(bodyOf(get)), secret)
    assert.notProperty(bodyOf(get).data.direct, 'password')

    const testConn = await client
      .post('/api/v1/admin/erp-config/test-connection')
      .loginAs(admin)
    testConn.assertStatus(200)
    assert.isFalse(bodyOf(testConn).data.ok)
    assert.isTrue(bodyOf(testConn).data.applicable)
  })

  test('bridge: rotación devuelve claro una vez, ingesta acepta nueva y rechaza vieja', async ({
    client,
    assert,
  }) => {
    const rotate1 = await client
      .post('/api/v1/admin/erp-config/rotate-bridge-key')
      .loginAs(admin)
    rotate1.assertStatus(200)
    const key1 = bodyOf(rotate1).bridgeKey as string
    assert.match(key1, /^lobogo_bridge_/)

    // GET no expone clave ni hash.
    const get = await client.get('/api/v1/admin/erp-config').loginAs(admin)
    assert.isTrue(bodyOf(get).data.hasBridgeKey)
    assert.notInclude(JSON.stringify(bodyOf(get)), key1)
    const row = await db.from('erp_configurations').first()
    assert.notEqual(row.bridge_key_hash, key1)
    assert.lengthOf(String(row.bridge_key_hash), 64)

    const invoice = {
      invoice: {
        numeroDocumento: `ERP-F2-${suffix}`,
        corporateStatus: 0,
        descripcionPedido: 'Pedido ERP test',
        montoTotal: 10,
        items: [{ descripcionItem: 'Bloque', cantidad: 2, precio: 5 }],
      },
    }
    const okIngest = await client
      .post('/api/v1/internal/orders/from-corporate')
      .header('x-bridge-api-key', key1)
      .json(invoice)
    okIngest.assertStatus(200)

    const rotate2 = await client
      .post('/api/v1/admin/erp-config/rotate-bridge-key')
      .loginAs(admin)
    const key2 = bodyOf(rotate2).bridgeKey as string
    assert.notEqual(key1, key2)

    const oldKey = await client
      .post('/api/v1/internal/orders/from-corporate')
      .header('x-bridge-api-key', key1)
      .json(invoice)
    oldKey.assertStatus(401)

    const newKey = await client
      .post('/api/v1/internal/orders/from-corporate')
      .header('x-bridge-api-key', key2)
      .json(invoice)
    newKey.assertStatus(200)

    // Estado de sincronización registrado.
    const after = await client.get('/api/v1/admin/erp-config').loginAs(admin)
    assert.equal(bodyOf(after).data.mode, 'bridge')
    assert.isNotNull(bodyOf(after).data.lastSyncAt)
    assert.isAbove(bodyOf(after).data.syncCount, 0)
  })

  test('standalone: ingesta ERP y sync corporativo rechazados con mensaje claro', async ({
    client,
  }) => {
    const put = await client
      .put('/api/v1/admin/erp-config')
      .loginAs(admin)
      .json({ mode: 'standalone' })
    put.assertStatus(200)

    const ingest = await client
      .post('/api/v1/internal/orders/from-corporate')
      .header('x-bridge-api-key', 'lo-que-sea')
      .json({ invoice: { numeroDocumento: 'X-1', items: [] } })
    ingest.assertStatus(409)

    const sync = await client.post('/api/v1/tracking/pedidos/sync').loginAs(admin).json({})
    sync.assertStatus(409)
  })
})
