import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'tracking_public_tokens'

  async up() {
    const hasTable = await this.schema.hasTable(this.tableName)
    if (hasTable) return
    this.schema.createTable(this.tableName, (table) => {
      table.bigIncrements('id').notNullable()
      table
        .bigInteger('order_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('tracking_orders')
        .onDelete('CASCADE')
      // SHA-256 hex del token completo; el token nunca se guarda en claro.
      table.string('token_hash', 64).notNullable().unique()
      table.integer('token_version').notNullable().defaultTo(1)
      table.timestamp('expires_at').notNullable()
      table.timestamp('revoked_at').nullable()
      table
        .integer('created_by_user_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()

      table.index(['order_id', 'revoked_at'], 'tracking_public_tokens_order_revoked_idx')
      table.index(['expires_at'], 'tracking_public_tokens_expires_idx')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
