import TrackingOrder from '#models/tracking_order'
import TrackingOrderLocation from '#models/tracking_order_location'
import User, { APPROVAL_STATUSES, USER_ROLES } from '#models/user'
import rateLimiterService from '#services/rate_limiter_service'
import routingService from '#services/routing_service'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime } from 'luxon'

/**
 * Fase 5: endpoints de ruta. En test no hay ORS_API_KEY, así que la ruta
 * sale degradada (línea directa) sin tocar red externa: determinista.
 */
const suffix = `${Date.now()}`
const bodyOf = (res: { body: () => unknown }): any => res.body()
let admin: User
let supervisor: User
let driver: User
let otherDriver: User
let order: TrackingOrder
let noCoordsOrder: TrackingOrder

async function makeUser(role: string, label: string) {
  return User.create({
    email: `f5-${label}-${suffix}@local.test`,
    fullName: label,
    password: 'secret-test-123',
    role,
    approvalStatus: APPROVAL_STATUSES.APPROVED,
  } as never)
}

test.group('Fase 5 · ruta por calles', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    rateLimiterService.reset()
    routingService.resetCache()
    admin = await makeUser(USER_ROLES.ADMIN, 'admin')
    supervisor = await makeUser(USER_ROLES.SUPERVISOR, 'supervisor')
    driver = await makeUser(USER_ROLES.DRIVER, 'driver')
    otherDriver = await makeUser(USER_ROLES.DRIVER, 'otro')
    order = await TrackingOrder.create({
      numeroDocumento: `F5-${suffix}`,
      customerName: 'Cliente privado F5',
      montoTotal: 555.55,
      status: 1,
      claimedByUserId: driver.id,
      originLat: 8.0,
      originLng: -62.0,
      destinationLat: 8.1,
      destinationLng: -62.0,
      destinationAddress: 'Dirección privada F5',
    } as never)
    await TrackingOrderLocation.create({
      orderDocument: order.numeroDocumento,
      trackingOrderId: order.id,
      latitude: 8.02,
      longitude: -62.0,
      recordedAt: DateTime.now(),
    } as never)
    noCoordsOrder = await TrackingOrder.create({
      numeroDocumento: `F5-SIN-${suffix}`,
      montoTotal: 1,
      status: 0,
    } as never)
  })

  test('interno: 401 anon, 403 driver ajeno, 200 asignado/supervisor/admin', async ({
    client,
    assert,
  }) => {
    const url = `/api/v1/tracking/pedidos/${order.id}/route`
    ;(await client.get(url)).assertStatus(401)
    ;(await client.get(url).loginAs(otherDriver)).assertStatus(403)

    for (const user of [driver, supervisor, admin]) {
      const res = await client.get(url).loginAs(user)
      res.assertStatus(200)
      const body = bodyOf(res)
      assert.equal(body.geometry.type, 'LineString')
      assert.isAbove(body.distanceMeters, 0)
      assert.isAbove(body.durationSeconds, 0)
      // Sin ORS_API_KEY en test: degradado seguro, sin PII ni claves.
      assert.isTrue(body.degraded)
      const raw = JSON.stringify(body)
      assert.notInclude(raw, 'Cliente privado')
      assert.notInclude(raw, 'Dirección privada')
      assert.notInclude(raw, '555')
    }
    // También por numeroDocumento (lo que usa la web).
    const byDoc = await client
      .get(`/api/v1/tracking/pedidos/${order.numeroDocumento}/route`)
      .loginAs(admin)
    byDoc.assertStatus(200)
  })

  test('interno sin coordenadas: 422 claro, no 500', async ({ client, assert }) => {
    const res = await client
      .get(`/api/v1/tracking/pedidos/${noCoordsOrder.id}/route`)
      .loginAs(admin)
    res.assertStatus(422)
    assert.include(bodyOf(res).message, 'coordenadas')
  })

  test('público por token: 200 sin PII; token inválido 404 genérico', async ({
    client,
    assert,
  }) => {
    const issued = await client
      .post(`/api/v1/tracking/pedidos/${order.numeroDocumento}/public-token`)
      .loginAs(supervisor)
    issued.assertStatus(201)
    const token = bodyOf(issued).token as string

    const res = await client.get(`/api/v1/public/track/${token}/route`)
    res.assertStatus(200)
    const body = bodyOf(res)
    assert.equal(body.geometry.type, 'LineString')
    assert.isTrue(body.degraded)
    const raw = JSON.stringify(body)
    assert.notInclude(raw, 'Cliente privado')
    assert.notInclude(raw, 'Dirección privada')
    assert.notInclude(raw, order.numeroDocumento)

    const bad = await client.get('/api/v1/public/track/token-invalido/route')
    bad.assertStatus(404)
  })
})
