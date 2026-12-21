import TrackingOrder from '#models/tracking_order'
import TrackingPublicToken from '#models/tracking_public_token'
import User, { APPROVAL_STATUSES, USER_ROLES } from '#models/user'
import Warehouse from '#models/warehouse'
import publicTokenService from '#services/public_token_service'
import trackingPublicRealtimeHubService from '#services/tracking_public_realtime_hub_service'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import WebSocket from 'ws'

/**
 * Fase 1: seguridad, roles y tokens públicos.
 * BD: SQLite de test (tmp/test-db.sqlite3, ver config/database.ts).
 * Migraciones reales aplicadas con testUtils.db().migrate().
 */

const suffix = `${Date.now()}`
// El cliente tipado de Tuyau infiere uniones de respuesta; en tests
// tratamos el body como JSON plano.
const bodyOf = (res: { body: () => unknown }): any => res.body()
let admin: User
let supervisor: User
let driver: User
let order: TrackingOrder
let otherOrder: TrackingOrder

async function makeUser(role: string, label: string) {
  return User.create({
    email: `${label}-${suffix}@local.test`,
    fullName: label,
    password: 'test-password-123',
    role,
    approvalStatus: APPROVAL_STATUSES.APPROVED,
  })
}

function wsConnect(url: string) {
  return new Promise<WebSocket>((resolve, reject) => {
    const ws = new WebSocket(url)
    ws.once('open', () => resolve(ws))
    ws.once('error', reject)
  })
}

function wsNextMessage(ws: WebSocket, timeoutMs = 3000) {
  return new Promise<any>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout esperando mensaje WS')), timeoutMs)
    ws.once('message', (data) => {
      clearTimeout(timer)
      resolve(JSON.parse(String(data)))
    })
  })
}

function wsExpectClose(ws: WebSocket, timeoutMs = 3000) {
  return new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout esperando cierre WS')), timeoutMs)
    ws.once('close', (code) => {
      clearTimeout(timer)
      resolve(code)
    })
  })
}

test.group('Fase 1 · seguridad y tokens públicos', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    admin = await makeUser(USER_ROLES.ADMIN, 'admin')
    supervisor = await makeUser(USER_ROLES.SUPERVISOR, 'supervisor')
    driver = await makeUser(USER_ROLES.DRIVER, 'driver')
    await Warehouse.create({ code: `T${suffix.slice(-6)}`, name: 'Depósito test' })
    order = await TrackingOrder.create({
      numeroDocumento: `F1-${suffix}`,
      montoTotal: 999.99,
      status: 1,
      originName: 'Depósito Central',
      originLat: 8.1,
      originLng: -62.1,
      destinationLat: 8.2,
      destinationLng: -62.2,
      destinationAddress: 'Dirección privada del cliente',
    } as never)
    otherOrder = await TrackingOrder.create({
      numeroDocumento: `F1-OTRO-${suffix}`,
      montoTotal: 111.11,
      status: 1,
    } as never)
  })

  group.teardown(async () => {
    trackingPublicRealtimeHubService.stop()
  })

  test('admin/warehouses: 401 sin auth, 403 driver, 403 supervisor, 200 admin', async ({
    client,
    assert,
  }) => {
    const anon = await client.get('/api/v1/admin/warehouses')
    anon.assertStatus(401)

    const asDriver = await client.get('/api/v1/admin/warehouses').loginAs(driver)
    asDriver.assertStatus(403)

    const asSupervisor = await client.get('/api/v1/admin/warehouses').loginAs(supervisor)
    asSupervisor.assertStatus(403)

    const asAdmin = await client.get('/api/v1/admin/warehouses').loginAs(admin)
    asAdmin.assertStatus(200)
    assert.isArray(bodyOf(asAdmin).data)
  })

  test('público por numeroDocumento y métricas públicas están cerrados', async ({ client }) => {
    const byDoc = await client.get(`/api/v1/public/orders/${order.numeroDocumento}/location`)
    byDoc.assertStatus(404)
    const timeline = await client.get(`/api/v1/public/orders/${order.numeroDocumento}/timeline`)
    timeline.assertStatus(404)
    const metrics = await client.get('/api/v1/public/metrics')
    metrics.assertStatus(404)
    const metricsAdmin = await client.get('/api/v1/admin/public-metrics').loginAs(admin)
    metricsAdmin.assertStatus(200)
  })

  test('emitir token: driver 403, supervisor/admin OK, revoca el anterior', async ({
    client,
    assert,
  }) => {
    const url = `/api/v1/tracking/pedidos/${order.numeroDocumento}/public-token`
    const asDriver = await client.post(url).loginAs(driver)
    asDriver.assertStatus(403)

    const first = await client.post(url).loginAs(supervisor)
    first.assertStatus(201)
    const firstToken = bodyOf(first).token as string
    assert.match(firstToken, /^v1\./)

    const second = await client.post(url).loginAs(admin)
    second.assertStatus(201)
    const secondToken = bodyOf(second).token as string
    assert.notEqual(firstToken, secondToken)

    // El primero quedó revocado al emitir el segundo.
    const oldTrack = await client.get(`/api/v1/public/track/${firstToken}`)
    oldTrack.assertStatus(404)

    const track = await client.get(`/api/v1/public/track/${secondToken}`)
    track.assertStatus(200)
    const body = bodyOf(track)
    assert.equal(body.status, 1)
    assert.equal(body.statusLabel, 'en_camino')
    // DTO seguro: sin monto, sin dirección privada, sin documento.
    assert.notProperty(body, 'montoTotal')
    assert.notProperty(body, 'numeroDocumento')
    assert.notInclude(JSON.stringify(body), 'Dirección privada')
    assert.notInclude(JSON.stringify(body), '999')

    // GET metadatos no re-expone el token.
    const meta = await client.get(url).loginAs(admin)
    meta.assertStatus(200)
    assert.isTrue(bodyOf(meta).active)
    assert.notInclude(JSON.stringify(bodyOf(meta)), secondToken)
  })

  test('token manipulado, expirado y revocado: 404 genérico', async ({ client, assert }) => {
    const { token, record } = await publicTokenService.issue(order, admin.id)
    const parts = token.split('.')
    const ct = Buffer.from(parts[2], 'base64url')
    ct[0] = ct[0] ^ 0xff
    parts[2] = ct.toString('base64url')
    const tampered = await client.get(`/api/v1/public/track/${parts.join('.')}`)
    tampered.assertStatus(404)

    // Expirado en BD.
    record.expiresAt = DateTime.now().minus({ hours: 1 })
    await record.save()
    const expired = await client.get(`/api/v1/public/track/${token}`)
    expired.assertStatus(404)

    // Revocado al instante vía endpoint.
    const fresh = await publicTokenService.issue(order, admin.id)
    const okRes = await client.get(`/api/v1/public/track/${fresh.token}`)
    okRes.assertStatus(200)
    const revoke = await client
      .delete(`/api/v1/tracking/pedidos/${order.numeroDocumento}/public-token`)
      .loginAs(admin)
    revoke.assertStatus(200)
    assert.isAbove(bodyOf(revoke).revoked, 0)
    const afterRevoke = await client.get(`/api/v1/public/track/${fresh.token}`)
    afterRevoke.assertStatus(404)
  })

  test('entrega acorta la expiración a entregado + gracia', async ({ client, assert }) => {
    const deliveredOrder = await TrackingOrder.create({
      numeroDocumento: `F1-ENT-${suffix}`,
      montoTotal: 10,
      status: 1,
    } as never)
    const { token, record } = await publicTokenService.issue(deliveredOrder, admin.id)
    const before = record.expiresAt.toMillis()

    deliveredOrder.status = 2
    await deliveredOrder.save()
    await publicTokenService.shortenAfterDelivery(deliveredOrder)

    const reloaded = await TrackingPublicToken.findOrFail(record.id)
    assert.isBelow(reloaded.expiresAt.toMillis(), before)
    // Dentro de la gracia (2h) el enlace sigue vivo.
    const res = await client.get(`/api/v1/public/track/${token}`)
    res.assertStatus(200)

    // Entregado hace 3h: aunque la fila no se acorte, verify rechaza.
    // Directo en BD: el autoUpdate del modelo pisaría updatedAt al guardar.
    await db
      .from('tracking_orders')
      .where('id', deliveredOrder.id)
      .update({ updated_at: DateTime.now().minus({ hours: 3 }).toSQL() })
    const afterGrace = await client.get(`/api/v1/public/track/${token}`)
    afterGrace.assertStatus(404)
  })

  test('WS: sin token rechazado; con token solo su pedido y payload saneado', async ({
    assert,
  }) => {
    trackingPublicRealtimeHubService.start()
    const wsUrl = 'ws://127.0.0.1:3334/ws/public-tracking'

    const anon = await wsConnect(wsUrl)
    const anonClose = wsExpectClose(anon)
    anon.send(JSON.stringify({ type: 'subscribe', numeroDocumento: order.numeroDocumento }))
    assert.equal(await anonClose, 4401)

    const { token } = await publicTokenService.issue(order, admin.id)
    const pub = await wsConnect(wsUrl)
    const subscribedPromise = wsNextMessage(pub)
    pub.send(JSON.stringify({ type: 'subscribe', token }))
    const subscribed = await subscribedPromise
    assert.equal(subscribed.type, 'subscribed')
    assert.notProperty(subscribed, 'numeroDocumento')

    // Evento de OTRO pedido: no debe llegar.
    let leaked: any = null
    pub.once('message', (data) => {
      leaked = JSON.parse(String(data))
    })
    trackingPublicRealtimeHubService.publishOrderUpdate(otherOrder.numeroDocumento, {
      emittedAt: new Date().toISOString(),
      location: { latitude: 1, longitude: 2 },
      metadata: { userId: 999 },
    })
    await new Promise((r) => setTimeout(r, 300))
    assert.isNull(leaked)

    // Evento del pedido propio: llega saneado (sin metadata ni documento).
    const msgPromise = wsNextMessage(pub)
    trackingPublicRealtimeHubService.publishOrderUpdate(order.numeroDocumento, {
      emittedAt: new Date(Date.now() + 1000).toISOString(),
      order: { numeroDocumento: order.numeroDocumento, status: 1, vehicleId: 7 },
      location: { latitude: 8.15, longitude: -62.15, recordedAt: new Date().toISOString() },
      metadata: { userId: admin.id },
    })
    const msg = await msgPromise
    assert.equal(msg.type, 'order_update')
    assert.equal(msg.payload.location.latitude, 8.15)
    assert.notProperty(msg, 'numeroDocumento')
    assert.notInclude(JSON.stringify(msg), 'metadata')
    pub.close()

    // Token revocado: handshake rechazado.
    await publicTokenService.revokeForOrder(order.id)
    const revoked = await wsConnect(`${wsUrl}?token=${encodeURIComponent(token)}`)
    assert.equal(await wsExpectClose(revoked), 4401)
  })

  test('WS interno: access token de usuario aprobado suscribe por documento', async ({
    assert,
  }) => {
    const access = await User.accessTokens.create(admin)
    const ws = await wsConnect('ws://127.0.0.1:3334/ws/public-tracking')
    const subscribedPromise = wsNextMessage(ws)
    ws.send(
      JSON.stringify({
        type: 'subscribe',
        accessToken: access.value!.release(),
        numeroDocumento: order.numeroDocumento,
      })
    )
    const subscribed = await subscribedPromise
    assert.equal(subscribed.type, 'subscribed')
    assert.equal(subscribed.numeroDocumento, order.numeroDocumento)
    ws.close()
  })

  // Al final: consume la ventana de rate limit de esta IP/ruta.
  test('rate limiting por IP en track público devuelve 429', async ({ client, assert }) => {
    let saw429 = false
    let lastHeaders: Record<string, string> = {}
    for (let i = 0; i < 80 && !saw429; i++) {
      const res = await client.get('/api/v1/public/track/token-invalido')
      if (res.status() === 429) {
        saw429 = true
        lastHeaders = res.headers() as Record<string, string>
      }
    }
    assert.isTrue(saw429, 'debió aparecer un 429 dentro de 80 solicitudes')
    assert.property(lastHeaders, 'x-ratelimit-limit')
    assert.property(lastHeaders, 'retry-after')
  })
})
