import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Fase 2: Configurar ERP + pedidos manuales standalone.
 * - erp_configurations: singleton (id=1) con modo standalone|bridge|direct.
 *   La clave bridge se guarda solo como SHA-256 y la contraseña direct
 *   cifrada AES-256-GCM (nunca en claro).
 * - tracking_orders: origen (erp|manual), cliente y fecha de facturación
 *   para el cronómetro factura -> entrega en modo standalone.
 * - tracking_order_items: categoría/tipo de material.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('erp_configurations', (table) => {
      table.bigIncrements('id').notNullable()
      table.string('mode', 16).notNullable().defaultTo('standalone')
      table.string('bridge_key_hash', 64).nullable()
      table.timestamp('bridge_key_created_at').nullable()
      table.timestamp('bridge_key_rotated_at').nullable()
      table.string('delivery_service_code', 64).nullable()
      table.timestamp('last_sync_at').nullable()
      table.text('last_error').nullable()
      table.string('sync_status', 32).nullable()
      table.integer('sync_count').notNullable().defaultTo(0)
      table.string('direct_host', 255).nullable()
      table.integer('direct_port').nullable()
      table.string('direct_database', 128).nullable()
      table.string('direct_username', 128).nullable()
      table.text('direct_password_ciphertext').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })

    this.defer(async (db) => {
      const hasSource = await db.schema.hasColumn('tracking_orders', 'source')
      if (!hasSource) {
        await db.schema.alterTable('tracking_orders', (table) => {
          table.string('source', 16).notNullable().defaultTo('erp')
          table.string('customer_name', 255).nullable()
          table.timestamp('invoiced_at').nullable()
        })
      }
      const hasCategory = await db.schema.hasColumn('tracking_order_items', 'material_category')
      if (!hasCategory) {
        await db.schema.alterTable('tracking_order_items', (table) => {
          table.string('material_category', 128).nullable()
        })
      }
    })
  }

  async down() {
    this.schema.dropTable('erp_configurations')
    this.defer(async (db) => {
      if (await db.schema.hasColumn('tracking_order_items', 'material_category')) {
        await db.schema.alterTable('tracking_order_items', (table) => {
          table.dropColumn('material_category')
        })
      }
      if (await db.schema.hasColumn('tracking_orders', 'source')) {
        await db.schema.alterTable('tracking_orders', (table) => {
          table.dropColumn('source')
          table.dropColumn('customer_name')
          table.dropColumn('invoiced_at')
        })
      }
    })
  }
}
