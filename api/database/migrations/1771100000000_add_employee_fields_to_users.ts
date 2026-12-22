import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    const hasPhone = await this.schema.hasColumn(this.tableName, 'phone')
    const hasEmployeeCode = await this.schema.hasColumn(this.tableName, 'employee_code')
    const hasPosition = await this.schema.hasColumn(this.tableName, 'position')
    const hasNotes = await this.schema.hasColumn(this.tableName, 'notes')

    this.schema.alterTable(this.tableName, (table) => {
      if (!hasPhone) table.string('phone', 40).nullable()
      if (!hasEmployeeCode) table.string('employee_code', 50).nullable()
      if (!hasPosition) table.string('position', 100).nullable()
      if (!hasNotes) table.string('notes', 500).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('phone')
      table.dropColumn('employee_code')
      table.dropColumn('position')
      table.dropColumn('notes')
    })
  }
}
