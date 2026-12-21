import TrackingOrder from '#models/tracking_order'
import User from '#models/user'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import { DateTime } from 'luxon'

/**
 * Token público de tracking (Fase 1).
 * En BD solo vive el SHA-256 del token completo: el token cifrado
 * (AES-256-GCM) se devuelve una sola vez al emitirlo y no se puede
 * reconstruir desde esta fila.
 */
export default class TrackingPublicToken extends BaseModel {
  static table = 'tracking_public_tokens'

  @column({ isPrimary: true })
  declare id: number

  @column({ columnName: 'order_id' })
  declare orderId: number

  @column({ columnName: 'token_hash' })
  declare tokenHash: string

  @column({ columnName: 'token_version' })
  declare tokenVersion: number

  @column.dateTime({ columnName: 'expires_at' })
  declare expiresAt: DateTime

  @column.dateTime({ columnName: 'revoked_at' })
  declare revokedAt: DateTime | null

  @column({ columnName: 'created_by_user_id' })
  declare createdByUserId: number

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => TrackingOrder, { foreignKey: 'orderId' })
  declare order: BelongsTo<typeof TrackingOrder>

  @belongsTo(() => User, { foreignKey: 'createdByUserId' })
  declare createdBy: BelongsTo<typeof User>

  get isRevoked() {
    return this.revokedAt !== null
  }

  get isExpired() {
    return this.expiresAt.toMillis() <= Date.now()
  }

  get isActive() {
    return !this.isRevoked && !this.isExpired
  }
}
