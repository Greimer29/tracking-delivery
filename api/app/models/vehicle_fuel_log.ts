import TrackingOrder from '#models/tracking_order'
import Vehicle from '#models/vehicle'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import { DateTime } from 'luxon'

export const FUEL_LOG_TYPES = {
  REFILL: 'refill',
  CONSUMPTION: 'consumption',
  CALIBRATION: 'calibration',
  INITIAL: 'initial',
} as const

export default class VehicleFuelLog extends BaseModel {
  static table = 'vehicle_fuel_logs'

  @column({ isPrimary: true })
  declare id: number

  @column({ columnName: 'vehicle_id' })
  declare vehicleId: number

  @column()
  declare type: (typeof FUEL_LOG_TYPES)[keyof typeof FUEL_LOG_TYPES]

  @column({ columnName: 'liters_delta' })
  declare litersDelta: number

  @column({ columnName: 'liters_before' })
  declare litersBefore: number

  @column({ columnName: 'liters_after' })
  declare litersAfter: number

  @column({ columnName: 'distance_km' })
  declare distanceKm: number | null

  @column({ columnName: 'order_id' })
  declare orderId: number | null

  @column({ columnName: 'expense_id' })
  declare expenseId: number | null

  @column({ columnName: 'shift_id' })
  declare shiftId: number | null

  @column()
  declare note: string | null

  @column({ columnName: 'created_by_user_id' })
  declare createdByUserId: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => Vehicle, { foreignKey: 'vehicleId' })
  declare vehicle: BelongsTo<typeof Vehicle>

  @belongsTo(() => TrackingOrder, { foreignKey: 'orderId' })
  declare order: BelongsTo<typeof TrackingOrder>
}
