import DriverShift from '#models/driver_shift'
import TrackingOrder from '#models/tracking_order'
import TrackingPublicToken from '#models/tracking_public_token'
import User, { APPROVAL_STATUSES, USER_ROLES } from '#models/user'
import Vehicle, { VEHICLE_STATUSES } from '#models/vehicle'
import publicTokenService, {
  PUBLIC_TOKEN_SCOPE,
  PUBLIC_TOKEN_VERSION,
} from '#services/public_token_service'
import { randomUUID } from 'node:crypto'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`
const bodyOf = (res: { body: () => unknown }): any => res.body()

let admin: User
let supervisor: User
let driverA: User
let driverB: User
let pendingDriver: User
let vehicleA: Vehicle
let vehicleB: Vehicle
let vehicleOut: Vehicle
let shiftA: DriverShift

let orderOwnedByA: TrackingOrder
let orderOwnedByB: TrackingOrder
let orderPendingUnclaimed: TrackingOrder
let orderDelivered: TrackingOrder
let orderCancelled: TrackingOrder
let orderOldHistorical: TrackingOrder
let orderCaracasBoundary: TrackingOrder | null = null

let activeTokenRaw: string
let revokedTokenRaw: string
let expiredTokenRaw: string
let orphanTokenRaw: string

async function createUser(
  role: string,
  label: string,
  approvalStatus: string = APPROVAL_STATUSES.APPROVED
) {
  return User.create({
    email: `${label}-${suffix}@local.test`,
    fullName: `${label} ${suffix}`,
    password: 'test-password-123',
    role,
    approvalStatus,
  })
}

test.group('PR #13 · Lookup security, assign validation, assign-options y dashboard', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()

    admin = await createUser(USER_ROLES.ADMIN, 'adm-pr13')
    supervisor = await createUser(USER_ROLES.SUPERVISOR, 'sup-pr13')
    driverA = await createUser(USER_ROLES.DRIVER, 'drvA-pr13')
    driverB = await createUser(USER_ROLES.DRIVER, 'drvB-pr13')
    pendingDriver = await createUser(USER_ROLES.DRIVER, 'drvPend-pr13', APPROVAL_STATUSES.PENDING)

    vehicleA = await Vehicle.create({
      code: `VA-${suffix.slice(-6)}`,
      name: 'Moto A',
      operationalStatus: VEHICLE_STATUSES.ACTIVE,
      odometerKm: 100,
      tankCapacityLiters: 12,
      currentFuelLiters: 8,
    })
    vehicleB = await Vehicle.create({
      code: `VB-${suffix.slice(-6)}`,
      name: 'Moto B',
      operationalStatus: VEHICLE_STATUSES.ACTIVE,
      odometerKm: 200,
      tankCapacityLiters: 12,
      currentFuelLiters: 6,
    })
    vehicleOut = await Vehicle.create({
      code: `VO-${suffix.slice(-6)}`,
      name: 'Moto Taller',
      operationalStatus: VEHICLE_STATUSES.OUT_OF_SERVICE,
      odometerKm: 300,
      tankCapacityLiters: 12,
      currentFuelLiters: 2,
    })

    shiftA = await DriverShift.create({
      userId: driverA.id,
      vehicleId: vehicleA.id,
      startedAt: DateTime.now().minus({ hours: 1 }),
      endedAt: null,
    })

    orderOwnedByA = await TrackingOrder.create({
      numeroDocumento: `PR13-A-${suffix}`,
      source: 'manual',
      customerName: `ClienteAlpha-${suffix}`,
      destinationAddress: `Calle Alpha ${suffix}`,
      montoTotal: 150.5,
      status: 1,
      claimedByUserId: driverA.id,
      vehicleId: vehicleA.id,
      shiftId: shiftA.id,
      adminReaction: 'angry',
      invoicedAt: DateTime.now().minus({ minutes: 20 }),
    })

    orderOwnedByB = await TrackingOrder.create({
      numeroDocumento: `PR13-B-${suffix}`,
      source: 'manual',
      customerName: `ClienteBeta-${suffix}`,
      destinationAddress: `Avenida Beta ${suffix}`,
      montoTotal: 275.0,
      status: 1,
      claimedByUserId: driverB.id,
      vehicleId: vehicleB.id,
      adminReaction: 'like',
      invoicedAt: DateTime.now().minus({ minutes: 15 }),
    })

    orderPendingUnclaimed = await TrackingOrder.create({
      numeroDocumento: `PR13-PEND-${suffix}`,
      source: 'manual',
      customerName: `ClientePool-${suffix}`,
      destinationAddress: `Plaza Pool ${suffix}`,
      montoTotal: 80.0,
      status: 0,
      claimedByUserId: null,
      vehicleId: null,
      invoicedAt: DateTime.now().minus({ minutes: 45 }),
    })

    orderDelivered = await TrackingOrder.create({
      numeroDocumento: `PR13-DONE-${suffix}`,
      source: 'manual',
      customerName: `ClienteDone-${suffix}`,
      montoTotal: 320.0,
      status: 2,
      claimedByUserId: driverA.id,
      vehicleId: vehicleA.id,
      shiftId: shiftA.id,
      invoicedAt: DateTime.now().minus({ hours: 2 }),
      sadevCompletedPushedAt: DateTime.now().minus({ minutes: 30 }),
    })

    orderCancelled = await TrackingOrder.create({
      numeroDocumento: `PR13-CANC-${suffix}`,
      source: 'manual',
      customerName: `ClienteCanc-${suffix}`,
      montoTotal: 50.0,
      status: 3,
      invoicedAt: DateTime.now().minus({ hours: 1 }),
    })

    orderOldHistorical = await TrackingOrder.create({
      numeroDocumento: `PR13-OLD-${suffix}`,
      source: 'manual',
      customerName: `ClienteOld-${suffix}`,
      montoTotal: 9999.0,
      status: 2,
      invoicedAt: DateTime.now().minus({ days: 90 }),
      sadevCompletedPushedAt: DateTime.now().minus({ days: 90 }),
    })

    // Tokens públicos: activo, revocado, expirado y huérfano (cifrado válido sin fila en BD)
    function makeToken(orderId: number, expSecondsFromNow: number) {
      const nowSec = Math.floor(Date.now() / 1000)
      const token = publicTokenService.encryptPayload({
        tokenId: randomUUID(),
        orderId,
        scope: PUBLIC_TOKEN_SCOPE,
        exp: nowSec + expSecondsFromNow,
        tokenVersion: PUBLIC_TOKEN_VERSION,
        iat: nowSec,
      })
      return { token, tokenHash: publicTokenService.hashToken(token) }
    }

    const activeBuilt = makeToken(orderOwnedByB.id, 24 * 3600)
    activeTokenRaw = activeBuilt.token
    await TrackingPublicToken.create({
      orderId: orderOwnedByB.id,
      tokenHash: activeBuilt.tokenHash,
      createdByUserId: admin.id,
      expiresAt: DateTime.now().plus({ hours: 24 }),
      revokedAt: null,
    })

    const revokedBuilt = makeToken(orderOwnedByB.id, 24 * 3600)
    revokedTokenRaw = revokedBuilt.token
    await TrackingPublicToken.create({
      orderId: orderOwnedByB.id,
      tokenHash: revokedBuilt.tokenHash,
      createdByUserId: admin.id,
      expiresAt: DateTime.now().plus({ hours: 24 }),
      revokedAt: DateTime.now().minus({ minutes: 5 }),
    })

    const expiredBuilt = makeToken(orderOwnedByB.id, -600)
    expiredTokenRaw = expiredBuilt.token
    await TrackingPublicToken.create({
      orderId: orderOwnedByB.id,
      tokenHash: expiredBuilt.tokenHash,
      createdByUserId: admin.id,
      expiresAt: DateTime.now().minus({ minutes: 10 }),
      revokedAt: null,
    })

    const orphanBuilt = makeToken(orderOwnedByB.id, 24 * 3600)
    orphanTokenRaw = orphanBuilt.token
  })

  group.teardown(async () => {
    await TrackingPublicToken.query()
      .whereIn('orderId', [
        orderOwnedByA.id,
        orderOwnedByB.id,
        orderPendingUnclaimed.id,
        orderDelivered.id,
        orderCancelled.id,
        orderOldHistorical.id,
      ])
      .delete()
    if (orderCaracasBoundary)
      await TrackingOrder.query().where('id', orderCaracasBoundary.id).delete()
    await TrackingOrder.query()
      .whereIn('id', [
        orderOwnedByA.id,
        orderOwnedByB.id,
        orderPendingUnclaimed.id,
        orderDelivered.id,
        orderCancelled.id,
        orderOldHistorical.id,
      ])
      .delete()
    await DriverShift.query().where('id', shiftA.id).delete()
    await Vehicle.query().whereIn('id', [vehicleA.id, vehicleB.id, vehicleOut.id]).delete()
    await User.query()
      .whereIn('id', [admin.id, supervisor.id, driverA.id, driverB.id, pendingDriver.id])
      .delete()
  })

  test('POST /api/v1/tracking-orders/lookup rechaza sin autenticación (401) y no existen rutas alias GET', async ({
    client,
    assert,
  }) => {
    const unauth = await client
      .post('/api/v1/tracking-orders/lookup')
      .json({ q: orderOwnedByA.numeroDocumento })
    unauth.assertStatus(401)

    const oldAlias = await client
      .get(`/api/v1/tracking/pedidos/lookup?q=${orderOwnedByA.numeroDocumento}`)
      .loginAs(admin)
    assert.isTrue([404, 405].includes(oldAlias.status()))

    const oldGet = await client
      .get(`/api/v1/tracking-orders/lookup?q=${orderOwnedByA.numeroDocumento}`)
      .loginAs(admin)
    assert.isTrue([404, 405].includes(oldGet.status()))
  })

  test('Admin lookup: código exacto, parcial, cliente y enlace activo sin devolver el token en respuesta', async ({
    client,
    assert,
  }) => {
    // Código exacto
    const resExact = await client
      .post('/api/v1/tracking-orders/lookup')
      .loginAs(admin)
      .json({ q: orderOwnedByB.numeroDocumento })
    resExact.assertStatus(200)
    assert.equal(bodyOf(resExact).exactMatch?.id, orderOwnedByB.id)
    assert.isUndefined(bodyOf(resExact).query)
    assert.isUndefined(bodyOf(resExact).normalized)

    // Código parcial (sufijo)
    const resPartial = await client
      .post('/api/v1/tracking-orders/lookup')
      .loginAs(admin)
      .json({ q: `B-${suffix}` })
    resPartial.assertStatus(200)
    assert.equal(bodyOf(resPartial).exactMatch?.id, orderOwnedByB.id)

    // Cliente
    const resCustomer = await client
      .post('/api/v1/tracking-orders/lookup')
      .loginAs(admin)
      .json({ q: `ClienteBeta-${suffix}` })
    resCustomer.assertStatus(200)
    assert.equal(bodyOf(resCustomer).exactMatch?.id, orderOwnedByB.id)

    // Enlace /track/<token> activo
    const trackUrl = `https://lobogo.app/track/${activeTokenRaw}`
    const resUrl = await client
      .post('/api/v1/tracking-orders/lookup')
      .loginAs(admin)
      .json({ q: trackUrl })
    resUrl.assertStatus(200)
    assert.equal(bodyOf(resUrl).exactMatch?.id, orderOwnedByB.id)
    assert.notInclude(JSON.stringify(bodyOf(resUrl)), activeTokenRaw)
  })

  test('Admin lookup: token revocado, expirado, sin fila en BD o hash SHA-256 nunca devuelve el pedido', async ({
    client,
    assert,
  }) => {
    for (const q of [
      `https://lobogo.app/track/${revokedTokenRaw}`,
      revokedTokenRaw,
      `https://lobogo.app/track/${expiredTokenRaw}`,
      expiredTokenRaw,
      `https://lobogo.app/track/${orphanTokenRaw}`,
      orphanTokenRaw,
      publicTokenService.hashToken(activeTokenRaw),
    ]) {
      const res = await client.post('/api/v1/tracking-orders/lookup').loginAs(admin).json({ q })
      res.assertStatus(200)
      assert.isNull(bodyOf(res).exactMatch, `Expected null exactMatch for input`)
      assert.deepEqual(bodyOf(res).matches, [])
      assert.notInclude(JSON.stringify(bodyOf(res)), q)
    }
  })

  test('Driver lookup: solo propios y pendientes sin asignar por código, con proyección mínima segura', async ({
    client,
    assert,
  }) => {
    // Propio por código -> permitido, proyección mínima (sin adminReaction ni items ni claimedBy)
    const ownRes = await client
      .post('/api/v1/tracking-orders/lookup')
      .loginAs(driverA)
      .json({ q: orderOwnedByA.numeroDocumento })
    ownRes.assertStatus(200)
    const ownMatch = bodyOf(ownRes).exactMatch
    assert.equal(ownMatch?.id, orderOwnedByA.id)
    assert.equal(ownMatch?.numeroDocumento, orderOwnedByA.numeroDocumento)
    assert.isUndefined(ownMatch?.adminReaction)
    assert.isUndefined(ownMatch?.items)
    assert.isUndefined(ownMatch?.claimedBy)
    assert.isUndefined(ownMatch?.transportObservationsCount)

    // Pendiente sin asignar por código -> permitido
    const pendRes = await client
      .post('/api/v1/tracking-orders/lookup')
      .loginAs(driverA)
      .json({ q: orderPendingUnclaimed.numeroDocumento })
    pendRes.assertStatus(200)
    assert.equal(bodyOf(pendRes).exactMatch?.id, orderPendingUnclaimed.id)

    // Pedido de otro repartidor por código -> bloqueado (vacío)
    const otherCodeRes = await client
      .post('/api/v1/tracking-orders/lookup')
      .loginAs(driverA)
      .json({ q: orderOwnedByB.numeroDocumento })
    otherCodeRes.assertStatus(200)
    assert.isNull(bodyOf(otherCodeRes).exactMatch)
    assert.deepEqual(bodyOf(otherCodeRes).matches, [])

    // Token / enlace / cliente / dirección -> bloqueado para repartidor
    for (const q of [
      `https://lobogo.app/track/${activeTokenRaw}`,
      activeTokenRaw,
      `ClienteBeta-${suffix}`,
      `Avenida Beta ${suffix}`,
      `ClienteAlpha-${suffix}`,
    ]) {
      const res = await client.post('/api/v1/tracking-orders/lookup').loginAs(driverA).json({ q })
      res.assertStatus(200)
      assert.isNull(bodyOf(res).exactMatch)
      assert.deepEqual(bodyOf(res).matches, [])
    }
  })

  test('GET /api/v1/admin/orders/assign-options filtra estrictamente repartidores aprobados', async ({
    client,
    assert,
  }) => {
    const res = await client.get('/api/v1/admin/orders/assign-options').loginAs(admin)
    res.assertStatus(200)
    const drivers = bodyOf(res).data.drivers as Array<{ id: number; role: string }>
    const ids = drivers.map((d) => d.id)

    assert.include(ids, driverA.id)
    assert.include(ids, driverB.id)
    assert.notInclude(ids, admin.id)
    assert.notInclude(ids, supervisor.id)
    assert.notInclude(ids, pendingDriver.id)
    assert.isTrue(drivers.every((d) => d.role === USER_ROLES.DRIVER))

    const vehicles = bodyOf(res).data.vehicles as Array<{ id: number; operationalStatus: string }>
    const vehicleIds = vehicles.map((v) => v.id)
    assert.include(vehicleIds, vehicleA.id)
    assert.include(vehicleIds, vehicleB.id)
    assert.notInclude(vehicleIds, vehicleOut.id)
    assert.isTrue(vehicles.every((v) => v.operationalStatus !== VEHICLE_STATUSES.OUT_OF_SERVICE))
  })

  test('PATCH /api/v1/admin/orders/:id/assign valida pedidos cerrados, roles, vehículos y turnos', async ({
    client,
    assert,
  }) => {
    // 1) Rechaza pedido entregado o cancelado
    const resDelivered = await client
      .patch(`/api/v1/admin/orders/${orderDelivered.id}/assign`)
      .loginAs(admin)
      .json({ driverId: driverB.id })
    resDelivered.assertStatus(422)

    const resCancelled = await client
      .patch(`/api/v1/admin/orders/${orderCancelled.id}/assign`)
      .loginAs(admin)
      .json({ driverId: driverB.id })
    resCancelled.assertStatus(422)

    // 2) Rechaza rol no-driver (supervisor/admin) y repartidor pendiente
    const resSup = await client
      .patch(`/api/v1/admin/orders/${orderPendingUnclaimed.id}/assign`)
      .loginAs(admin)
      .json({ driverId: supervisor.id })
    resSup.assertStatus(422)

    const resPendingDrv = await client
      .patch(`/api/v1/admin/orders/${orderPendingUnclaimed.id}/assign`)
      .loginAs(admin)
      .json({ driverId: pendingDriver.id })
    resPendingDrv.assertStatus(422)

    // 3) Rechaza vehículo fuera de servicio
    const resOutVeh = await client
      .patch(`/api/v1/admin/orders/${orderPendingUnclaimed.id}/assign`)
      .loginAs(admin)
      .json({ vehicleId: vehicleOut.id })
    resOutVeh.assertStatus(422)

    // 4) DriverA tiene turno activo en vehicleA -> rechaza vehicleB o vehicleId: null
    const resMismatch = await client
      .patch(`/api/v1/admin/orders/${orderPendingUnclaimed.id}/assign`)
      .loginAs(admin)
      .json({ driverId: driverA.id, vehicleId: vehicleB.id })
    resMismatch.assertStatus(422)

    const resNullVeh = await client
      .patch(`/api/v1/admin/orders/${orderPendingUnclaimed.id}/assign`)
      .loginAs(admin)
      .json({ driverId: driverA.id, vehicleId: null })
    resNullVeh.assertStatus(422)

    // 5) DriverB (sin turno activo) no puede tomar vehicleA (en turno activo de driverA)
    const resLockedVeh = await client
      .patch(`/api/v1/admin/orders/${orderPendingUnclaimed.id}/assign`)
      .loginAs(admin)
      .json({ driverId: driverB.id, vehicleId: vehicleA.id })
    resLockedVeh.assertStatus(422)

    // 6) Asignar solo driverA sincroniza vehicleA y shiftA automáticamente
    const resAutoSync = await client
      .patch(`/api/v1/admin/orders/${orderPendingUnclaimed.id}/assign`)
      .loginAs(admin)
      .json({ driverId: driverA.id })
    resAutoSync.assertStatus(200)
    assert.equal(bodyOf(resAutoSync).data.claimedByUserId, driverA.id)
    assert.equal(bodyOf(resAutoSync).data.vehicleId, vehicleA.id)
    assert.equal(bodyOf(resAutoSync).data.shiftId, shiftA.id)
    assert.equal(bodyOf(resAutoSync).data.status, 1)

    // 7) Desasignar driver regresa status a 0 y limpia shiftId
    const resUnassign = await client
      .patch(`/api/v1/admin/orders/${orderPendingUnclaimed.id}/assign`)
      .loginAs(admin)
      .json({ driverId: null, vehicleId: null })
    resUnassign.assertStatus(200)
    assert.isNull(bodyOf(resUnassign).data.claimedByUserId)
    assert.isNull(bodyOf(resUnassign).data.shiftId)
    assert.equal(bodyOf(resUnassign).data.status, 0)
  })

  test('GET /api/v1/admin/dashboard acota consultas al período y agrega turnos activos por SQL', async ({
    client,
    assert,
  }) => {
    const res = await client.get('/api/v1/admin/dashboard?period=today').loginAs(admin)
    res.assertStatus(200)
    const data = bodyOf(res).data
    assert.equal(data.period, 'today')
    // El pedido histórico de hace 90 días ($9999) NO debe incluirse en el valor del período de hoy
    // El pedido histórico de hace 90 días ($9999) NO debe incluirse en el valor del período de hoy.
    // Se compara contra el total de pedidos de hoy calculado directamente en BD (la BD SQLite de
    // test acumula datos de otras suites, por eso no se usa un umbral fijo).
    const startUtc = DateTime.now().setZone('America/Caracas').startOf('day').toUTC()
    const effExpr =
      '(CASE WHEN status = 2 THEN COALESCE(sadev_completed_pushed_at, updated_at) ELSE COALESCE(invoiced_at, created_at, updated_at) END)'
    const rows = (await db
      .from('tracking_orders')
      .select(['id', 'monto_total'])
      .whereRaw(effExpr + ' >= ?', [startUtc.toFormat('yyyy-MM-dd HH:mm:ss')])) as Array<{
      id: number
      monto_total: number | string | null
    }>
    let expected = 0
    for (const row of rows) {
      const direct = Number(row.monto_total ?? 0)
      if (direct > 0) {
        expected += direct
        continue
      }
      const items = await db
        .from('tracking_order_items')
        .where('tracking_order_id', row.id)
        .select(db.raw('SUM(COALESCE(cantidad, 0) * COALESCE(precio, 0)) as t'))
        .first()
      expected += Number(items?.t ?? 0)
    }
    assert.isFalse(rows.some((row) => Number(row.id) === orderOldHistorical.id))
    assert.equal(
      Math.round(data.kpis.totalOrderValue * 100) / 100,
      Math.round(expected * 100) / 100
    )

    const shiftEntry = (data.activeShifts as Array<any>).find((s) => s.id === shiftA.id)
    assert.isDefined(shiftEntry)
    assert.equal(shiftEntry.deliveredCount, 1)
    assert.equal(shiftEntry.inProgressCount, 1)
  })
  test('GET /api/v1/tracking-orders?q= y /tracking/pedidos/stored?q= ignoran ?q= (sin búsqueda cruzada)', async ({
    client,
    assert,
  }) => {
    const idsOf = (res: { body: () => unknown }) =>
      ((bodyOf(res).data ?? []) as Array<{ id: number }>)
        .map((o) => Number(o.id))
        .sort((a, b) => a - b)

    for (const path of ['/api/v1/tracking-orders', '/api/v1/tracking/pedidos/stored']) {
      for (const user of [driverA, admin]) {
        const plain = await client.get(path + '?perPage=500').loginAs(user)
        plain.assertStatus(200)
        // q que solo coincide con el pedido de otro repartidor (cliente / dirección / código)
        for (const q of [
          'ClienteBeta-' + suffix,
          'Avenida Beta ' + suffix,
          orderOwnedByB.numeroDocumento,
        ]) {
          const withQ = await client
            .get(path + '?perPage=500&q=' + encodeURIComponent(q))
            .loginAs(user)
          withQ.assertStatus(200)
          assert.deepEqual(idsOf(withQ), idsOf(plain), path + ' debe ignorar ?q=')
        }
      }
    }
  })

  test('PATCH assign permite preasignar a un repartidor aprobado sin turno abierto', async ({
    client,
    assert,
  }) => {
    const res = await client
      .patch('/api/v1/admin/orders/' + orderPendingUnclaimed.id + '/assign')
      .loginAs(admin)
      .json({ driverId: driverB.id })
    res.assertStatus(200)
    assert.equal(bodyOf(res).data.claimedByUserId, driverB.id)
    assert.isNull(bodyOf(res).data.shiftId)

    const reset = await client
      .patch('/api/v1/admin/orders/' + orderPendingUnclaimed.id + '/assign')
      .loginAs(admin)
      .json({ driverId: null, vehicleId: null })
    reset.assertStatus(200)
  })

  test('GET /api/v1/admin/dashboard usa America/Caracas para límites y buckets diarios', async ({
    client,
    assert,
  }) => {
    const zone = 'America/Caracas'
    // Ayer 22:00 en Caracas = hoy 02:00 UTC -> pertenece al día anterior en Caracas.
    const target = DateTime.now().setZone(zone).minus({ days: 1 }).startOf('day').set({ hour: 22 })
    const targetUtc = target.toUTC()
    assert.equal(targetUtc.hour, 2)
    const caracasKey = target.toFormat('yyyy-MM-dd')
    const utcKey = targetUtc.toFormat('yyyy-MM-dd')
    assert.notEqual(caracasKey, utcKey)

    const bucketValue = async () => {
      const res = await client.get('/api/v1/admin/dashboard?period=7d').loginAs(admin)
      res.assertStatus(200)
      const series = bodyOf(res).data.dailySeries as Array<{ date: string; ordersCount: number }>
      return {
        target: series.find((b) => b.date === caracasKey)?.ordersCount ?? -1,
        utcDay: series.find((b) => b.date === utcKey)?.ordersCount ?? -1,
        dates: series.map((b) => b.date),
      }
    }

    const before = await bucketValue()
    orderCaracasBoundary = await TrackingOrder.create({
      numeroDocumento: 'PR13-TZ-' + suffix,
      source: 'manual',
      customerName: 'ClienteTZ-' + suffix,
      montoTotal: 10,
      status: 0,
      invoicedAt: targetUtc,
    })
    // Forzar el valor UTC exacto en BD, independiente de la zona del proceso de test.
    await db
      .from('tracking_orders')
      .where('id', orderCaracasBoundary.id)
      .update({ invoiced_at: targetUtc.toFormat('yyyy-MM-dd HH:mm:ss') })

    const after = await bucketValue()
    assert.equal(
      after.target,
      before.target + 1,
      'el pedido de las 22:00 Caracas cuenta en el día Caracas'
    )
    assert.equal(after.utcDay, before.utcDay, 'no debe contarse en el día UTC siguiente')

    const today = await client.get('/api/v1/admin/dashboard?period=today').loginAs(admin)
    today.assertStatus(200)
    const range = bodyOf(today).data.range as { from: string; to: string }
    const nowCaracas = DateTime.now().setZone(zone)
    assert.equal(
      DateTime.fromISO(range.from).toMillis(),
      nowCaracas.startOf('day').toMillis(),
      'today empieza a las 00:00 America/Caracas'
    )
    const series = bodyOf(today).data.dailySeries as Array<{ date: string }>
    assert.equal(series[series.length - 1].date, nowCaracas.toFormat('yyyy-MM-dd'))
  })
})
