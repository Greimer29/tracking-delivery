import DriverShift from '#models/driver_shift'
import TrackingOrder from '#models/tracking_order'
import TrackingOrderItem from '#models/tracking_order_item'
import TrackingOrderLocationPoint from '#models/tracking_order_location_point'
import User, { APPROVAL_STATUSES, USER_ROLES } from '#models/user'
import Vehicle from '#models/vehicle'
import VehicleFuelLog from '#models/vehicle_fuel_log'
import rateLimiterService from '#services/rate_limiter_service'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime } from 'luxon'

/**
 * Fase 3: flota/combustible, turnos obligatorios y reportes.
 */
const suffix = `${Date.now()}`
const bodyOf = (res: { body: () => unknown }): any => res.body()
let admin: User
let supervisor: User
let driver: User
let vehicle: Vehicle
let shift: DriverShift
let numero: string

async function makeUser(role: string, label: string) {
  return User.create({
    email: `f3-${label}-${suffix}@local.test`,
    fullName: label,
    password: 'password123',
    role,
    approvalStatus: APPROVAL_STATUSES.APPROVED,
  } as never)
}

test.group('Fase 3 · flota, turnos y reportes', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    rateLimiterService.reset()
    admin = await makeUser(USER_ROLES.ADMIN, 'admin')
    supervisor = await makeUser(USER_ROLES.SUPERVISOR, 'supervisor')
    driver = await makeUser(USER_ROLES.DRIVER, 'driver')
  })

  test('alta vehículo con combustible y validación de límites', async ({ client, assert }) => {
    const bad = await client
      .post('/api/v1/fleet/vehicles')
      .loginAs(admin)
      .json({
        code: `MC-F3-BAD-${suffix.slice(-6)}`,
        name: 'Mala',
        tankCapacityLiters: 40,
        currentFuelLiters: 50,
      })
    bad.assertStatus(400)

    const created = await client
      .post('/api/v1/fleet/vehicles')
      .loginAs(admin)
      .json({
        code: `MC-F3-${suffix.slice(-6)}`,
        name: 'Motocarrucha F3',
        tankCapacityLiters: 40,
        currentFuelLiters: 20,
        avgConsumptionKmPerLiter: 10,
      })
    created.assertStatus(201)
    const data = bodyOf(created).data
    assert.equal(data.fuelPercent, 50)
    assert.isFalse(data.lowFuel)
    vehicle = await Vehicle.findOrFail(data.id)
    const initial = await VehicleFuelLog.query()
      .where('vehicleId', vehicle.id)
      .where('type', 'initial')
      .first()
    assert.isNotNull(initial)
    assert.equal(Number(initial!.litersAfter), 20)
  })

  test('claim sin turno abierto devuelve 409; con turno persiste shift/vehicle', async ({
    client,
    assert,
  }) => {
    const created = await client
      .post('/api/v1/tracking/pedidos')
      .loginAs(supervisor)
      .json({
        customerName: 'Cliente F3',
        destinationLat: 8.2,
        destinationLng: -62.0,
        invoicedAt: DateTime.now().minus({ minutes: 60 }).toISO(),
        items: [{ descripcion: 'Cemento', cantidad: 5, tipoMaterial: 'cemento' }],
      })
    created.assertStatus(201)
    numero = bodyOf(created).data.numeroDocumento

    const noShift = await client
      .post('/api/v1/tracking/pedidos/claim')
      .loginAs(driver)
      .json({ numeroDocumento: numero })
    noShift.assertStatus(409)
    assert.include(bodyOf(noShift).message, 'turno abierto')

    const started = await client
      .post('/api/v1/fleet/shifts/start')
      .loginAs(driver)
      .json({ vehicleId: vehicle.id })
    started.assertStatus(200)
    shift = await DriverShift.query()
      .where('userId', driver.id)
      .whereNull('endedAt')
      .firstOrFail()

    const claim = await client
      .post('/api/v1/tracking/pedidos/claim')
      .loginAs(driver)
      .json({ numeroDocumento: numero })
    claim.assertStatus(200)
    assert.equal(bodyOf(claim).shiftId, shift.id)
    assert.equal(bodyOf(claim).vehicleId, vehicle.id)
    const order = await TrackingOrder.findByOrFail('numeroDocumento', numero)
    assert.equal(Number(order.shiftId), shift.id)
    assert.equal(Number(order.vehicleId), vehicle.id)
  })

  test('completar delivery descuenta combustible por distancia GPS y registra log', async ({
    client,
    assert,
  }) => {
    const order = await TrackingOrder.findByOrFail('numeroDocumento', numero)
    const t0 = DateTime.now().minus({ minutes: 20 })
    for (const [i, lat] of [8.0, 8.1, 8.2].entries()) {
      await TrackingOrderLocationPoint.create({
        trackingOrderId: order.id,
        vehicleId: vehicle.id,
        latitude: lat,
        longitude: -62.0,
        accuracyMeters: 10,
        recordedAt: t0.plus({ minutes: i * 10 }),
      } as never)
    }
    const complete = await client
      .post('/api/v1/tracking/pedidos/complete')
      .loginAs(driver)
      .json({ numeroDocumento: numero })
    complete.assertStatus(200)

    await vehicle.refresh()
    // ~22.24 km / 10 km/L = ~2.22 L desde 20 L.
    assert.isBelow(Number(vehicle.currentFuelLiters), 18.5)
    assert.isAbove(Number(vehicle.currentFuelLiters), 17)
    const log = await VehicleFuelLog.query()
      .where('vehicleId', vehicle.id)
      .where('type', 'consumption')
      .where('orderId', order.id)
      .first()
    assert.isNotNull(log)
    assert.isAbove(Number(log!.distanceKm), 20)
    assert.equal(Number(log!.shiftId), shift.id)
  })

  test('gasto gasolina por litros, por monto/precio, full reset y calibración', async ({
    client,
    assert,
  }) => {
    await vehicle.refresh()
    const before = Number(vehicle.currentFuelLiters)

    const byLiters = await client
      .post('/api/v1/fleet/expenses')
      .loginAs(driver)
      .json({
        vehicleId: vehicle.id,
        expenseType: 'gasolina',
        amount: 12.5,
        litersAdded: 5,
      })
    byLiters.assertStatus(201)
    assert.approximately(bodyOf(byLiters).fuel.currentFuelLiters, before + 5, 0.01)

    const byAmount = await client
      .post('/api/v1/fleet/expenses')
      .loginAs(driver)
      .json({
        vehicleId: vehicle.id,
        expenseType: 'gasolina',
        amount: 25,
        pricePerLiter: 2.5,
      })
    byAmount.assertStatus(201)
    assert.approximately(bodyOf(byAmount).fuel.currentFuelLiters, before + 15, 0.01)

    // Gasto no combustible no mueve el tanque.
    const parts = await client
      .post('/api/v1/fleet/expenses')
      .loginAs(driver)
      .json({ vehicleId: vehicle.id, expenseType: 'pieza', amount: 30 })
    parts.assertStatus(201)
    assert.isNull(bodyOf(parts).fuel)

    const full = await client
      .post('/api/v1/fleet/expenses')
      .loginAs(driver)
      .json({
        vehicleId: vehicle.id,
        expenseType: 'gasolina',
        amount: 10,
        litersAdded: 1,
        fullTankReset: true,
      })
    full.assertStatus(201)
    assert.equal(bodyOf(full).fuel.currentFuelLiters, 40)
    assert.equal(bodyOf(full).fuel.fuelPercent, 100)

    const forbidden = await client
      .post(`/api/v1/fleet/vehicles/${vehicle.id}/fuel-calibration`)
      .loginAs(driver)
      .json({ fuelPercent: 25 })
    forbidden.assertStatus(403)

    const calibrated = await client
      .post(`/api/v1/fleet/vehicles/${vehicle.id}/fuel-calibration`)
      .loginAs(supervisor)
      .json({ fuelPercent: 25, note: 'Lectura manual del flotante' })
    calibrated.assertStatus(200)
    assert.equal(bodyOf(calibrated).data.currentFuelLiters, 10)
    assert.isFalse(bodyOf(calibrated).data.lowFuel)
    const log = await VehicleFuelLog.query()
      .where('vehicleId', vehicle.id)
      .where('type', 'calibration')
      .first()
    assert.isNotNull(log)
  })

  test('reportes: autorización, tiempos, materiales y penalización por reacción negativa', async ({
    client,
    assert,
  }) => {
    // Pedido entregado sembrado con reacción negativa y positiva.
    for (const [label, reaction] of [
      ['NEG', 'angry'],
      ['POS', 'like'],
    ] as const) {
      const order = await TrackingOrder.create({
        numeroDocumento: `F3-${label}-${suffix}`,
        source: 'manual',
        customerName: 'Cliente reporte',
        invoicedAt: DateTime.now().minus({ minutes: 120 }),
        transportStartedAt: DateTime.now().minus({ minutes: 30 }),
        sadevCompletedPushedAt: DateTime.now(),
        status: 2,
        isSync: false,
        montoTotal: 0,
        vehicleId: vehicle.id,
        shiftId: shift.id,
        claimedByUserId: driver.id,
        adminReaction: reaction,
      } as never)
      await TrackingOrderItem.create({
        trackingOrderId: order.id,
        lineIndex: 0,
        descripcionItem: 'Cemento',
        cantidad: 10,
        precio: 5,
        materialCategory: 'cemento',
      } as never)
    }

    const anon = await client.get('/api/v1/admin/reports/employees')
    anon.assertStatus(401)
    const asDriver = await client.get('/api/v1/admin/reports/employees').loginAs(driver)
    asDriver.assertStatus(403)

    const employees = await client
      .get('/api/v1/admin/reports/employees')
      .loginAs(supervisor)
    employees.assertStatus(200)
    const row = bodyOf(employees).data.employees.find(
      (e: any) => e.employeeId === driver.id
    )
    assert.isDefined(row)
    assert.isAtLeast(row.deliveredOrders, 3)
    assert.isAbove(row.avgInvoiceToDeliveryMinutes, 0)
    assert.isAbove(row.avgClaimToDeliveryMinutes, 0)
    assert.equal(row.reactions.positive, 1)
    assert.equal(row.reactions.negative, 1)
    // 100 + 2*1 - 10*1 = 92
    assert.equal(row.performanceScore, 92)
    const cemento = row.materials.find((m: any) => m.category === 'cemento')
    assert.isDefined(cemento)
    assert.isAtLeast(cemento.quantity, 25)

    const vehicles = await client.get('/api/v1/admin/reports/vehicles').loginAs(admin)
    vehicles.assertStatus(200)
    const vRow = bodyOf(vehicles).data.vehicles.find((v: any) => v.vehicleId === vehicle.id)
    assert.isDefined(vRow)
    assert.isAbove(vRow.estimatedDistanceKm, 20)
    assert.isAbove(vRow.fuelConsumedLiters, 0)
    assert.isAbove(vRow.fuelRefilledLiters, 0)
    assert.equal(vRow.fuelPercent, 25)

    const shifts = await client.get('/api/v1/admin/reports/shifts').loginAs(supervisor)
    shifts.assertStatus(200)
    const sRow = bodyOf(shifts).data.shifts.find((s: any) => s.shiftId === shift.id)
    assert.isDefined(sRow)
    assert.isAtLeast(sRow.deliveredOrders, 3)
    assert.equal(sRow.negativeReactions, 1)
    assert.isAbove(sRow.alerts.length, 0)

    const badRange = await client
      .get('/api/v1/admin/reports/employees?from=2026-12-22&to=2026-12-21')
      .loginAs(admin)
    badRange.assertStatus(422)
  })
  test('historial de combustible: admin/supervisor y driver de su turno (Fase 4)', async ({
    client,
    assert,
  }) => {
    const asAdmin = await client.get(`/api/v1/fleet/vehicles/${vehicle.id}/fuel-logs`).loginAs(admin)
    asAdmin.assertStatus(200)
    const body = bodyOf(asAdmin)
    assert.equal(body.vehicle.id, vehicle.id)
    assert.isAbove(body.logs.length, 0)
    assert.isDefined(body.logs[0].litersAfter)

    const anon = await client.get(`/api/v1/fleet/vehicles/${vehicle.id}/fuel-logs`)
    anon.assertStatus(401)

    // El driver del grupo cerró su turno en tests previos o sigue en el suyo:
    // sin turno activo con este vehículo debe recibir 403.
    const openShift = await DriverShift.query()
      .where('userId', driver.id)
      .whereNull('endedAt')
      .first()
    const asDriver = await client.get(`/api/v1/fleet/vehicles/${vehicle.id}/fuel-logs`).loginAs(driver)
    if (openShift && Number(openShift.vehicleId) === vehicle.id) {
      asDriver.assertStatus(200)
    } else {
      asDriver.assertStatus(403)
    }
  })
})
