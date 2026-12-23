export type Role = 'admin' | 'supervisor' | 'driver'
export interface User {
  id: number
  fullName: string | null
  email: string
  role: Role
  approvalStatus?: string
  initials?: string
  avatarUrl?: string | null
}
export interface FuelInfo {
  tankCapacityLiters: number
  currentFuelLiters: number
  avgConsumptionKmPerLiter: number | null
  fuelPercent: number | null
  lowFuel: boolean
}
export interface Vehicle extends Partial<FuelInfo> {
  id: number
  code: string
  name: string
  imageUrl?: string | null
  operationalStatus: string
  odometerKm?: number
  expenses?: { overall: number; fuel: number; parts: number; breakdown: number }
}
export interface OrderItem {
  id?: number
  codigoItem?: string | null
  descripcionItem: string
  cantidad: number
  precio?: number
  materialCategory?: string | null
  codigoUnidadVenta?: string | null
}
export interface Order {
  id: number
  numeroDocumento: string
  source: 'erp' | 'manual'
  customerName: string | null
  descripcionPedido: string | null
  montoTotal: number | null
  invoicedAt: string | null
  destinationAddress: string | null
  destinationLat: number | null
  destinationLng: number | null
  destinationNote?: string | null
  vehicleId: number | null
  shiftId: number | null
  claimedByUserId: number | null
  transportStartedAt: string | null
  adminReaction: string | null
  status: number
  createdAt: string
  updatedAt: string
  items: OrderItem[]
  vehicle: Vehicle | null
  claimedBy: { id: number; fullName: string | null; email: string } | null
  transportObservationsCount?: number
}
export interface Shift {
  id: number
  vehicleId: number
  startedAt: string
  vehicle: Vehicle | null
}

export interface Coord {
  latitude: number
  longitude: number
}

/** Ruta por calles (Fase 5): GeoJSON + distancia/ETA del backend. */
export interface RouteResult {
  geometry: { type: 'LineString'; coordinates: [number, number][] }
  distanceMeters: number
  durationSeconds: number
  provider: 'ors' | 'osrm' | 'degraded'
  degraded: boolean
  updatedAt: string
  origin: Coord
  destination: Coord
  cached: boolean
}

export type DashboardPeriod = 'today' | '7d' | '30d'

export interface DashboardKpis {
  totalOrders: number
  pendingOrders: number
  inProgressOrders: number
  deliveredOrders: number
  cancelledOrders: number
  completionRatePct: number
  avgDeliveryMinutes: number | null
  totalOrderValue: number
  totalExpenses: number
  expenseRatioPct: number
  netEvaluation: number
  activeDriversCount: number
  activeVehiclesCount: number
  pendingUsersCount: number
  negativeReactionsCount: number
  lowFuelVehiclesCount: number
}

export interface DashboardLiveMapItem {
  id: number
  numeroDocumento: string
  status: number
  customerName: string | null
  montoTotal: number
  destinationAddress: string | null
  destinationLat: number | null
  destinationLng: number | null
  originLat: number | null
  originLng: number | null
  driverId: number | null
  driverName: string | null
  vehicleId: number | null
  vehicleCode: string | null
  vehicleName: string | null
  driverLat: number | null
  driverLng: number | null
  driverLocationAt: string | null
  elapsedMinutes: number | null
}

export interface DashboardActiveShift {
  id: number
  userId: number
  driverName: string
  driverEmail: string
  vehicleId: number
  vehicleCode: string
  vehicleName: string
  startedAt: string
  durationMinutes: number
  deliveredCount: number
  inProgressCount: number
  fuelPercent: number | null
  currentFuelLiters: number | null
  tankCapacityLiters: number | null
  lowFuel: boolean
}

export interface DashboardAlert {
  id: string
  severity: 'critical' | 'warning' | 'info'
  title: string
  description: string
  count: number
  route: string
}

export interface DashboardDailyPoint {
  date: string
  label: string
  ordersCount: number
  deliveredCount: number
  orderValue: number
  expenses: number
}

export interface DashboardDriverStat {
  userId: number
  fullName: string
  email: string
  deliveriesCount: number
  inProgressCount: number
  totalOrderValue: number
  avgDeliveryMinutes: number | null
  positiveReactions: number
  negativeReactions: number
}

export interface AdminDashboardData {
  period: DashboardPeriod
  range: { from: string; to: string }
  kpis: DashboardKpis
  liveMapItems: DashboardLiveMapItem[]
  activeShifts: DashboardActiveShift[]
  alerts: DashboardAlert[]
  dailySeries: DashboardDailyPoint[]
  driverLeaderboard: DashboardDriverStat[]
}

export interface AssignOptions {
  drivers: { id: number; fullName: string | null; email: string; role: Role }[]
  vehicles: { id: number; code: string; name: string; operationalStatus: string }[]
}
