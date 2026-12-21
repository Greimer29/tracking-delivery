import { RoutingService, type RoutingFetcher } from '#services/routing_service'
import { test } from '@japa/runner'

const origin = { latitude: 8.0, longitude: -62.0 }
const destination = { latitude: 8.1, longitude: -62.0 }
const line: [number, number][] = [
  [-62.0, 8.0],
  [-62.0, 8.05],
  [-62.0, 8.1],
]

const okJson = (payload: unknown): RoutingFetcher =>
  async () => ({ ok: true, status: 200, json: async () => payload })

test.group('RoutingService (Fase 5)', () => {
  test('ORS mockeado: ruta por calles normalizada, clave solo en header servidor', async ({
    assert,
  }) => {
    let seenAuth = ''
    let seenUrl = ''
    const fetcher: RoutingFetcher = async (url, init) => {
      seenUrl = url
      seenAuth = init.headers.Authorization
      return {
        ok: true,
        status: 200,
        json: async () => ({
          features: [
            {
              geometry: { type: 'LineString', coordinates: line },
              properties: { summary: { distance: 12345.6, duration: 900 } },
            },
          ],
        }),
      }
    }
    const svc = new RoutingService({ provider: 'ors', orsApiKey: 'clave-test', fetcher })
    const route = await svc.computeRoute(origin, destination)
    assert.equal(route.provider, 'ors')
    assert.isFalse(route.degraded)
    assert.equal(route.distanceMeters, 12345.6)
    assert.equal(route.durationSeconds, 900)
    assert.deepEqual(route.geometry.coordinates, line)
    assert.include(seenUrl, 'driving-car')
    assert.equal(seenAuth, 'clave-test')
    assert.notInclude(JSON.stringify(route), 'clave-test')
  })

  test('OSRM mockeado: ruta normalizada sin API key', async ({ assert }) => {
    const svc = new RoutingService({
      provider: 'osrm',
      osrmBaseUrl: 'https://osrm.example.test/',
      fetcher: okJson({
        code: 'Ok',
        routes: [{ geometry: { type: 'LineString', coordinates: line }, distance: 11000, duration: 800 }],
      }),
    })
    const route = await svc.computeRoute(origin, destination)
    assert.equal(route.provider, 'osrm')
    assert.isFalse(route.degraded)
    assert.equal(route.distanceMeters, 11000)
  })

  test('sin ORS_API_KEY degrada a línea directa sin llamar red ni lanzar', async ({ assert }) => {
    let calls = 0
    const svc = new RoutingService({
      provider: 'ors',
      orsApiKey: null,
      fetcher: async () => {
        calls++
        throw new Error('no debería llamarse')
      },
    })
    const route = await svc.computeRoute(origin, destination)
    assert.equal(calls, 0)
    assert.isTrue(route.degraded)
    assert.equal(route.provider, 'degraded')
    assert.equal(route.geometry.coordinates.length, 2)
    // ~11.12 km haversine x1.3, ETA a 25 km/h.
    assert.isAbove(route.distanceMeters, 14000)
    assert.isBelow(route.distanceMeters, 15000)
    assert.isAbove(route.durationSeconds, 1800)
  })

  test('proveedor falla, HTTP error o timeout -> degradado, nunca 500', async ({ assert }) => {
    const httpError = new RoutingService({
      provider: 'osrm',
      fetcher: async () => ({ ok: false, status: 503, json: async () => ({}) }),
    })
    assert.isTrue((await httpError.computeRoute(origin, destination)).degraded)

    const invalid = new RoutingService({ provider: 'osrm', fetcher: okJson({ code: 'NoRoute' }) })
    assert.isTrue((await invalid.computeRoute(origin, destination)).degraded)

    const slow = new RoutingService({
      provider: 'osrm',
      timeoutMs: 10,
      fetcher: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')))
        }),
    })
    assert.isTrue((await slow.computeRoute(origin, destination)).degraded)
  })

  test('caché: sin desvío reutiliza; desvío >50 m recalcula', async ({ assert }) => {
    let calls = 0
    let now = 1_000_000
    const svc = new RoutingService({
      provider: 'osrm',
      now: () => now,
      fetcher: async () => {
        calls++
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 'Ok',
            routes: [{ geometry: { type: 'LineString', coordinates: line }, distance: 11000, duration: 800 }],
          }),
        }
      },
    })
    const first = await svc.routeForOrder('order:1', origin, destination)
    assert.isFalse(first.cached)
    // Avanza sobre la línea (desvío ~0) antes de 30 s: reutiliza.
    now += 10_000
    const reused = await svc.routeForOrder('order:1', { latitude: 8.02, longitude: -62.0 }, destination)
    assert.isTrue(reused.cached)
    assert.equal(calls, 1)
    // Desvío ~111 m al este de la polilínea: recalcula aunque no pasen 30 s.
    const deviated = await svc.routeForOrder('order:1', { latitude: 8.02, longitude: -61.999 }, destination)
    assert.isFalse(deviated.cached)
    assert.equal(calls, 2)
  })

  test('caché: >=30 s con movimiento >=25 m recalcula; sin movimiento no', async ({ assert }) => {
    let calls = 0
    let now = 2_000_000
    const svc = new RoutingService({
      provider: 'osrm',
      now: () => now,
      fetcher: async () => {
        calls++
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 'Ok',
            routes: [{ geometry: { type: 'LineString', coordinates: line }, distance: 11000, duration: 800 }],
          }),
        }
      },
    })
    await svc.routeForOrder('order:2', origin, destination)
    now += 31_000
    const still = await svc.routeForOrder('order:2', origin, destination)
    assert.isTrue(still.cached)
    assert.equal(calls, 1)
    // ~111 m al norte sobre la línea tras 31 s: movimiento real, recalcula.
    const moved = await svc.routeForOrder('order:2', { latitude: 8.001, longitude: -62.0 }, destination)
    assert.isFalse(moved.cached)
    assert.equal(calls, 2)
  })
})
