import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Fase 3: flota/combustible, turnos obligatorios y reportes.
 * - vehicles: capacidad, nivel actual y rendimiento promedio (km/L).
 *   Capacidad 0 = tanque sin configurar (fuel_percent null).
 * - vehicle_fuel_logs: historial auditable de recargas, consumos por
 *   delivery, calibraciones manuales y nivel inicial.
 * - tracking_orders.shift_id: trazabilidad empleado <-> vehículo <-> pedido
 *   (vehicle_id ya existía desde 1769305000000).
 */
export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      if (!(await db.schema.hasColumn('vehicles', 'tank_capacity_liters'))) {
        await db.schema.alterTable('vehicles', (table) => {
          table.decimal('tank_capacity_liters', 10, 2).notNullable().defaultTo(0)
          table.decimal('current_fuel_liters', 10, 2).notNullable().defaultTo(0)
          table.decimal('avg_consumption_km_per_liter', 10, 3).nullable()
        })
      }
      if (!(await db.schema.hasColumn('tracking_orders', 'shift_id'))) {
        await db.schema.alterTable('tracking_orders', (table) => {
          table
            .integer('shift_id')
            .unsigned()
            .nullable()
            .references('id')
            .inTable('driver_shifts')
            .onDelete('SET NULL')
          table.index(['shift_id'], 'tracking_orders_shift_id_idx')
        })
      }
    })

    this.schema.createTable('vehicle_fuel_logs', (table) => {
      table.bigIncrements('id').notNullable()
      table
        .integer('vehicle_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('vehicles')
        .onDelete('CASCADE')
      // refill | consumption | calibration | initial
      table.string('type', 24).notNullable()
      table.decimal('liters_delta', 10, 3).notNullable().defaultTo(0)
      table.decimal('liters_before', 10, 3).notNullable().defaultTo(0)
      table.decimal('liters_after', 10, 3).notNullable().defaultTo(0)
      table.decimal('distance_km', 12, 3).nullable()
      table
        .bigInteger('order_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('tracking_orders')
        .onDelete('SET NULL')
      table
        .integer('expense_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('vehicle_expenses')
        .onDelete('SET NULL')
      table
        .integer('shift_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('driver_shifts')
        .onDelete('SET NULL')
      table.string('note', 500).nullable()
      table.integer('created_by_user_id').unsigned().nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
      table.index(['vehicle_id', 'created_at'], 'vehicle_fuel_logs_vehicle_created_idx')
      table.index(['order_id', 'type'], 'vehicle_fuel_logs_order_type_idx')
    })

    // Historial de puntos GPS por pedido: tracking_order_locations solo
    // guarda la última posición (única por documento), insuficiente
    // para distancia recorrida. Aquí se acumula cada punto publicado.
    this.schema.createTable('tracking_order_location_points', (table) => {
      table.bigIncrements('id').notNullable()
      table
        .bigInteger('tracking_order_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('tracking_orders')
        .onDelete('CASCADE')
      table.integer('vehicle_id').unsigned().nullable()
      table.decimal('latitude', 10, 7).notNullable()
      table.decimal('longitude', 10, 7).notNullable()
      table.decimal('accuracy_meters', 10, 2).nullable()
      table.decimal('speed_mps', 10, 2).nullable()
      table.timestamp('recorded_at').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
      table.index(['tracking_order_id', 'recorded_at'], 'order_location_points_order_idx')
    })
  }

  async down() {
    this.schema.dropTable('tracking_order_location_points')
    this.schema.dropTable('vehicle_fuel_logs')
    this.defer(async (db) => {
      if (await db.schema.hasColumn('tracking_orders', 'shift_id')) {
        await db.schema.alterTable('tracking_orders', (table) => {
          table.dropColumn('shift_id')
        })
      }
      if (await db.schema.hasColumn('vehicles', 'tank_capacity_liters')) {
        await db.schema.alterTable('vehicles', (table) => {
          table.dropColumn('tank_capacity_liters')
          table.dropColumn('current_fuel_liters')
          table.dropColumn('avg_consumption_km_per_liter')
        })
      }
    })
  }
}
