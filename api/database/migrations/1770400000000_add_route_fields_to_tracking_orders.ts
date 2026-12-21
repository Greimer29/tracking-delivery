import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Idempotente a propósito: en Fase 0 se resolvieron prefijos de timestamp
 * duplicados renombrando archivos (ver README, "Migraciones renombradas").
 * Una base existente puede volver a ejecutar esta migración si el nombre
 * registrado en `adonis_schema` no coincide; las guardas hasColumn evitan
 * que eso rompa con "duplicate column".
 */
export default class extends BaseSchema {
  protected tableName = 'tracking_orders'

  async up() {
    this.defer(async (db) => {
      const columns: Array<[string, (table: any) => void]> = [
        ['origin_depot_code', (t) => t.string('origin_depot_code', 64).nullable().index()],
        ['origin_name', (t) => t.string('origin_name', 180).nullable()],
        ['origin_address', (t) => t.text('origin_address').nullable()],
        ['origin_lat', (t) => t.decimal('origin_lat', 12, 8).nullable()],
        ['origin_lng', (t) => t.decimal('origin_lng', 12, 8).nullable()],
        ['destination_address', (t) => t.text('destination_address').nullable()],
        ['destination_lat', (t) => t.decimal('destination_lat', 12, 8).nullable()],
        ['destination_lng', (t) => t.decimal('destination_lng', 12, 8).nullable()],
        ['destination_source', (t) => t.string('destination_source', 32).nullable()],
        ['destination_maps_link', (t) => t.text('destination_maps_link').nullable()],
      ]

      for (const [name, define] of columns) {
        const exists = await db.schema.hasColumn(this.tableName, name)
        if (!exists) {
          await db.schema.alterTable(this.tableName, (table) => define(table))
        }
      }
    })
  }

  async down() {
    this.defer(async (db) => {
      const names = [
        'origin_depot_code',
        'origin_name',
        'origin_address',
        'origin_lat',
        'origin_lng',
        'destination_address',
        'destination_lat',
        'destination_lng',
        'destination_source',
        'destination_maps_link',
      ]

      for (const name of names) {
        const exists = await db.schema.hasColumn(this.tableName, name)
        if (exists) {
          await db.schema.alterTable(this.tableName, (table) => {
            table.dropColumn(name)
          })
        }
      }
    })
  }
}
