import { BaseModel, column } from '@adonisjs/lucid/orm'
import { DateTime } from 'luxon'

export const ERP_MODES = {
  STANDALONE: 'standalone',
  BRIDGE: 'bridge',
  DIRECT: 'direct',
} as const

export type ErpMode = (typeof ERP_MODES)[keyof typeof ERP_MODES]

export default class ErpConfiguration extends BaseModel {
  static table = 'erp_configurations'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare mode: ErpMode

  @column({ columnName: 'bridge_key_hash', serializeAs: null })
  declare bridgeKeyHash: string | null

  @column.dateTime({ columnName: 'bridge_key_created_at' })
  declare bridgeKeyCreatedAt: DateTime | null

  @column.dateTime({ columnName: 'bridge_key_rotated_at' })
  declare bridgeKeyRotatedAt: DateTime | null

  @column({ columnName: 'delivery_service_code' })
  declare deliveryServiceCode: string | null

  @column.dateTime({ columnName: 'last_sync_at' })
  declare lastSyncAt: DateTime | null

  @column({ columnName: 'last_error' })
  declare lastError: string | null

  @column({ columnName: 'sync_status' })
  declare syncStatus: string | null

  @column({ columnName: 'sync_count' })
  declare syncCount: number

  @column({ columnName: 'direct_host' })
  declare directHost: string | null

  @column({ columnName: 'direct_port' })
  declare directPort: number | null

  @column({ columnName: 'direct_database' })
  declare directDatabase: string | null

  @column({ columnName: 'direct_username' })
  declare directUsername: string | null

  @column({ columnName: 'direct_password_ciphertext', serializeAs: null })
  declare directPasswordCiphertext: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null
}
