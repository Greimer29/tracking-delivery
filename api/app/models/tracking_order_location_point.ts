import { BaseModel, column } from '@adonisjs/lucid/orm'
import { DateTime } from 'luxon'

/** Punto GPS histórico de un pedido (Fase 3, distancia para combustible). */
export default class TrackingOrderLocationPoint extends BaseModel {
  static table = 'tracking_order_location_points'

  @column({ isPrimary: true })
  declare id: number

  @column({ columnName: 'tracking_order_id' })
  declare trackingOrderId: number

  @column({ columnName: 'vehicle_id' })
  declare vehicleId: number | null

  @column()
  declare latitude: number

  @column()
  declare longitude: number

  @column({ columnName: 'accuracy_meters' })
  declare accuracyMeters: number | null

  @column({ columnName: 'speed_mps' })
  declare speedMps: number | null

  @column.dateTime({ columnName: 'recorded_at' })
  declare recordedAt: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null
}
