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
    assert.isBelow(data.kpis.totalOrderValue, 9000)

    const shiftEntry = (data.activeShifts as Array<any>).find((s) => s.id === shiftA.id)
    assert.isDefined(shiftEntry)
    assert.equal(shiftEntry.deliveredCount, 1)
    assert.equal(shiftEntry.inProgressCount, 1)
  })
})
