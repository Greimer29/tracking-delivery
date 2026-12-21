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
