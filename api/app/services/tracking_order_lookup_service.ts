import TrackingOrder from '#models/tracking_order'
import TrackingPublicToken from '#models/tracking_public_token'
import { USER_ROLES } from '#models/user'
import publicTokenService from '#services/public_token_service'
import { enrichOrderListRows } from '#services/tracking_order_transport_meta_service'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

const MAX_MATCHES = 15

export type LookupKind =
  'empty' | 'tracking_url' | 'tracking_token' | 'code_or_customer' | 'code_only'

/**
 * Extrae el token de un enlace pegado:
 *   http://localhost:8080/track/<token>
 *   https://dominio/#/track/<token>?x=1
 *   /api/v1/public/track/<token>/location
 * También acepta el token "pelado".
 */
export function parseLookupInput(raw: string): { value: string; fromUrl: boolean } {
  let s = String(raw ?? '').trim()
  if (!s) return { value: '', fromUrl: false }
  const m = s.match(/track\/([^/\s?#&]+)/i)
  if (m) {
    let token = m[1]
    try {
      token = decodeURIComponent(token)
    } catch {
      /* se deja tal cual */
    }
    return { value: token.trim(), fromUrl: true }
  }
  s = s.replace(/^["'\x60<]+|["'\x60>]+$/g, '').trim()
  return { value: s, fromUrl: false }
}

function looksLikePublicToken(s: string) {
  return /^v\d+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s)
}

export function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (c) => '\\' + c)
}

function projectDriverOrder(order: Record<string, unknown>): Record<string, unknown> {
  const vehicle = order.vehicle as Record<string, unknown> | null | undefined
  return {
    id: order.id,
    numeroDocumento: order.numeroDocumento,
    status: order.status,
    source: order.source,
    customerName: order.customerName,
    destinationAddress: order.destinationAddress,
    montoTotal: order.montoTotal,
    claimedByUserId: order.claimedByUserId,
    vehicleId: order.vehicleId,
    invoicedAt: order.invoicedAt,
    createdAt: order.createdAt,
    vehicle: vehicle
      ? {
          id: vehicle.id,
          code: vehicle.code,
          name: vehicle.name,
        }
      : null,
  }
}

async function loadManagerOrders(ids: number[]) {
  if (!ids.length) return [] as Record<string, unknown>[]
  const rows = await TrackingOrder.query()
    .whereIn('id', ids)
    .preload('items', (q) => q.orderBy('lineIndex', 'asc'))
    .preload('vehicle')
    .preload('claimedByUser')
  const serialized = rows.map((r) => r.serialize() as Record<string, unknown>)
  const enriched = await enrichOrderListRows(serialized)
  const byId = new Map(enriched.map((r) => [Number(r.id), r]))
  return ids.map((id) => byId.get(id)).filter((r): r is Record<string, unknown> => Boolean(r))
}

async function loadDriverOrders(ids: number[]) {
  if (!ids.length) return [] as Record<string, unknown>[]
  const rows = await TrackingOrder.query().whereIn('id', ids).preload('vehicle')
  const byId = new Map(
    rows.map((r) => [Number(r.id), projectDriverOrder(r.serialize() as Record<string, unknown>)])
  )
  return ids.map((id) => byId.get(id)).filter((r): r is Record<string, unknown> => Boolean(r))
}

class TrackingOrderLookupService {
  /**
   * POST /api/v1/tracking-orders/lookup  (JSON body: { q: string })
   * - Admin / Supervisor: busca en todos los pedidos por código/factura, cliente,
   *   descripción, dirección o enlace/token público ACTIVO (vigente y no revocado).
   * - Repartidor: restringido a sus propios pedidos o la cola pendiente sin asignar
   *   (status = 0 y claimed_by_user_id IS NULL), SOLO por código/factura y con
   *   proyección mínima segura.
   */
  async lookup({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    if (!user.isApproved) {
      return response.forbidden({ message: 'Cuenta no aprobada' })
    }

    const isManager = user.role === USER_ROLES.ADMIN || user.role === USER_ROLES.SUPERVISOR
    const isDriver = user.role === USER_ROLES.DRIVER
    if (!isManager && !isDriver) {
      return response.forbidden({ message: 'Rol no autorizado' })
    }

    const body = (request.body() ?? {}) as Record<string, unknown>
    const raw = typeof body.q === 'string' ? body.q : ''
    const { value, fromUrl } = parseLookupInput(raw)

    if (!value) {
      return response.ok({
        kind: 'empty' as LookupKind,
        exactMatch: null,
        matches: [],
        serverTime: DateTime.utc().toISO(),
      })
    }

    const isTokenLike = looksLikePublicToken(value) || fromUrl

    // Repartidores: solo búsqueda por código en sus pedidos o pendientes sin asignar.
    if (isDriver) {
      if (isTokenLike) {
        return response.ok({
          kind: 'code_only' as LookupKind,
          exactMatch: null,
          matches: [],
          serverTime: DateTime.utc().toISO(),
        })
      }

      const orderedIds: number[] = []
      const push = (id: number) => {
        if (Number.isFinite(id) && !orderedIds.includes(id)) orderedIds.push(id)
      }
      let exactId: number | null = null

      const like = '%' + escapeLike(value) + '%'
      const upper = value.toUpperCase()

      const exactRows = await TrackingOrder.query()
        .where((b) => {
          b.where('claimedByUserId', user.id).orWhere((p) => {
            p.where('status', 0).whereNull('claimedByUserId')
          })
        })
        .whereRaw('UPPER(numero_documento) = ?', [upper])
        .orderBy('id', 'desc')
        .limit(MAX_MATCHES)
      for (const r of exactRows) {
        push(r.id)
        if (exactId === null) exactId = r.id
      }

      if (orderedIds.length < MAX_MATCHES) {
        const prefixRows = await TrackingOrder.query()
          .where((b) => {
            b.where('claimedByUserId', user.id).orWhere((p) => {
              p.where('status', 0).whereNull('claimedByUserId')
            })
          })
          .whereRaw('numero_documento LIKE ?', [escapeLike(value) + '%'])
          .orderBy('id', 'desc')
          .limit(MAX_MATCHES)
        for (const r of prefixRows) push(r.id)

        const containsRows = await TrackingOrder.query()
          .where((b) => {
            b.where('claimedByUserId', user.id).orWhere((p) => {
              p.where('status', 0).whereNull('claimedByUserId')
            })
          })
          .whereRaw('numero_documento LIKE ?', [like])
          .orderBy('id', 'desc')
          .limit(MAX_MATCHES)
        for (const r of containsRows) push(r.id)
      }

      if (exactId === null && orderedIds.length === 1) {
        exactId = orderedIds[0]
      }

      const matches = await loadDriverOrders(orderedIds.slice(0, MAX_MATCHES))
      const exactMatch =
        exactId !== null ? (matches.find((m) => Number(m.id) === exactId) ?? null) : null

      return response.ok({
        kind: 'code_only' as LookupKind,
        exactMatch,
        matches,
        serverTime: DateTime.utc().toISO(),
      })
    }

    // Admin / Supervisor
    let kind: LookupKind = 'code_or_customer'
    const orderedIds: number[] = []
    const push = (id: number) => {
      if (Number.isFinite(id) && !orderedIds.includes(id)) orderedIds.push(id)
    }
    let exactId: number | null = null

    if (isTokenLike) {
      kind = fromUrl ? 'tracking_url' : 'tracking_token'
      const record = await TrackingPublicToken.query()
        .where('tokenHash', publicTokenService.hashToken(value))
        .first()

      // Solo se resuelve si existe la fila en BD y está activa (no revocada y no expirada).
      // Nunca se hace fallback por descifrado ni se devuelven pedidos de tokens revocados/expirados.
      const isActive =
        record !== null && record.revokedAt === null && record.expiresAt.toMillis() > Date.now()

      if (isActive) {
        const orderId = Number(record.orderId)
        push(orderId)
        exactId = orderId
      }
    } else {
      const like = '%' + escapeLike(value) + '%'
      const upper = value.toUpperCase()

      // 1) Código exacto (sin distinguir mayúsculas)
      const exactRows = await TrackingOrder.query()
        .whereRaw('UPPER(numero_documento) = ?', [upper])
        .orderBy('id', 'desc')
        .limit(MAX_MATCHES)
      for (const r of exactRows) {
        push(r.id)
        if (exactId === null) exactId = r.id
      }

      // 2) Código por prefijo o contenido (p. ej. sufijo "21BC6A")
      if (orderedIds.length < MAX_MATCHES) {
        const prefixRows = await TrackingOrder.query()
          .whereRaw('numero_documento LIKE ?', [escapeLike(value) + '%'])
          .orderBy('id', 'desc')
          .limit(MAX_MATCHES)
        for (const r of prefixRows) push(r.id)

        const containsRows = await TrackingOrder.query()
          .whereRaw('numero_documento LIKE ?', [like])
          .orderBy('id', 'desc')
          .limit(MAX_MATCHES)
        for (const r of containsRows) push(r.id)
      }

      // 3) Cliente / descripción / dirección
      if (orderedIds.length < MAX_MATCHES && value.length >= 2) {
        const textRows = await TrackingOrder.query()
          .where((b) => {
            b.whereRaw('customer_name LIKE ?', [like])
              .orWhereRaw('descripcion_pedido LIKE ?', [like])
              .orWhereRaw('destination_address LIKE ?', [like])
          })
          .orderBy('id', 'desc')
          .limit(MAX_MATCHES)
        for (const r of textRows) push(r.id)
      }

      if (exactId === null && orderedIds.length === 1) {
        exactId = orderedIds[0]
      }
    }

    const matches = await loadManagerOrders(orderedIds.slice(0, MAX_MATCHES))
    const exactMatch =
      exactId !== null ? (matches.find((m) => Number(m.id) === exactId) ?? null) : null

    return response.ok({
      kind,
      exactMatch,
      matches,
      serverTime: DateTime.utc().toISO(),
    })
  }
}

export default new TrackingOrderLookupService()
