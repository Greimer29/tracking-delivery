import { FuelEstimator } from '#services/fuel_estimator_service'
import { test } from '@japa/runner'

const fuel = new FuelEstimator()

test.group('FuelEstimator', () => {
  test('fuel_percent y nivel bajo; capacidad 0 => null', ({ assert }) => {
    assert.equal(fuel.fuelPercent(20, 40), 50)
    assert.equal(fuel.fuelPercent(8, 40), 20)
    assert.isTrue(fuel.isLowFuel(8, 40))
    assert.isFalse(fuel.isLowFuel(9, 40))
    assert.isNull(fuel.fuelPercent(0, 0))
    assert.isFalse(fuel.isLowFuel(0, 0))
  })

  test('recarga por litros con clamp a capacidad', ({ assert }) => {
    const r = fuel.refill({ current: 35, capacity: 40, litersAdded: 10 })
    assert.equal(r.after, 40)
    assert.equal(r.effectiveDelta, 5)
    assert.equal(r.litersAdded, 10)
  })

  test('recarga por monto/precio por litro', ({ assert }) => {
    assert.equal(fuel.litersFromAmount(50, 2.5), 20)
    const r = fuel.refill({ current: 5, capacity: 40, amount: 50, pricePerLiter: 2.5 })
    assert.equal(r.after, 25)
  })

  test('full_tank_reset calibra al 100%', ({ assert }) => {
    const r = fuel.refill({ current: 3, capacity: 40, litersAdded: 10, fullTankReset: true })
    assert.equal(r.after, 40)
    assert.equal(r.effectiveDelta, 37)
  })

  test('consumo distancia/rendimiento con piso en 0', ({ assert }) => {
    const r = fuel.consumption({
      current: 20,
      capacity: 40,
      distanceKm: 100,
      avgConsumptionKmPerLiter: 10,
    })
    assert.equal(r.litersConsumed, 10)
    assert.equal(r.after, 10)
    const floor = fuel.consumption({
      current: 2,
      capacity: 40,
      distanceKm: 100,
      avgConsumptionKmPerLiter: 10,
    })
    assert.equal(floor.after, 0)
    assert.equal(floor.effectiveDelta, -2)
    const noAvg = fuel.consumption({ current: 20, capacity: 40, distanceKm: 100 })
    assert.equal(noAvg.litersConsumed, 0)
    assert.equal(noAvg.after, 20)
  })

  test('distancia GPS filtrada: duplicados, precisión y saltos imposibles', ({ assert }) => {
    const t0 = Date.now()
    const points = [
      { latitude: 8.0, longitude: -62.0, recordedAt: t0, accuracyMeters: 10 },
      // duplicado jitter
      { latitude: 8.00001, longitude: -62.0, recordedAt: t0 + 10_000, accuracyMeters: 10 },
      // ~11.1 km al norte en 10 min: válido
      { latitude: 8.1, longitude: -62.0, recordedAt: t0 + 600_000, accuracyMeters: 10 },
      // salto imposible (~111 km en 10 s)
      { latitude: 9.1, longitude: -62.0, recordedAt: t0 + 610_000, accuracyMeters: 10 },
      // precisión mala: descartado
      { latitude: 8.2, longitude: -62.0, recordedAt: t0 + 900_000, accuracyMeters: 500 },
      { latitude: 8.2, longitude: -62.0, recordedAt: t0 + 1_200_000, accuracyMeters: 10 },
    ]
    const { distanceKm, pointsUsed } = fuel.gpsDistanceKm(points)
    assert.isAbove(distanceKm, 20)
    assert.isBelow(distanceKm, 24)
    assert.equal(pointsUsed, 3)
  })

  test('fallback origen->destino con factor de rodeo', ({ assert }) => {
    const estimate = fuel.estimateRouteKm(
      { latitude: 8.0, longitude: -62.0 },
      { latitude: 8.1, longitude: -62.0 }
    )
    // haversine ~11.12 km x 1.3
    assert.isAbove(estimate, 14)
    assert.isBelow(estimate, 15)
    const delivery = fuel.deliveryDistanceKm({
      points: [],
      origin: { latitude: 8.0, longitude: -62.0 },
      destination: { latitude: 8.1, longitude: -62.0 },
    })
    assert.equal(delivery.source, 'estimate')
    assert.equal(
      fuel.deliveryDistanceKm({ points: [], origin: null, destination: null }).source,
      'none'
    )
  })
})
