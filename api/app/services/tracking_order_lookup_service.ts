import TrackingOrder from '#models/tracking_order'
import TrackingPublicToken from '#models/tracking_public_token'
import publicTokenService from '#services/public_token_service'
import { enrichOrderListRows } from '#services/tracking_order_transport_meta_service'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

const MAX_MATCHES = 15

export type LookupKind = 'empty' | 'tracking_url' | 'tracking_token' | 'token_hash' | 'code_or_customer'

/**
 * Extrae el token de un enlace pegado:
 *   http://localhost:8080/track/<token>
 *   https://dominio/#/track/<token>?x=1
 *   /api/v1/public/track/<token>/location
 * También acepta el token o hash "pelado".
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

function looksLikeSha256(s: string) {
  return /^[a-f0-9]{64}$/i.test(s)
}

export function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (c) => '\\' + c)
}

async function loadOrders(ids: number[]) {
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

class TrackingOrderLookupService {
  /**
   * GET /tracking-orders/lookup?q=...
   * Busca en TODA la tabla tracking_orders por enlace /track/<token>, token público,
   * hash SHA-256 del token, código/factura (exacto o parcial) o nombre de cliente.
   */
  async lookup({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    if (!user.isApproved) {
      return response.forbidden({ message: 'Cuenta no aprobada' })
    }

    const raw = String(request.input('q', '') ?? '')
    const { value, fromUrl } = parseLookupInput(raw)

    if (!value) {
      return response.ok({
        query: raw,
        kind: 'empty' as LookupKind,
        exactMatch: null,
        matches: [],
        serverTime: DateTime.utc().toISO(),
      })
    }

    let kind: LookupKind = 'code_or_customer'
    let tokenOrderId: number | null = null
    let tokenState: 'active' | 'revoked' | 'expired' | 'unknown' | null = null

    const stateOf = (record: TrackingPublicToken) =>
      record.revokedAt ? 'revoked' : record.expiresAt.toMillis() <= Date.now() ? 'expired' : 'active'

    if (looksLikePublicToken(value) || fromUrl) {
      kind = fromUrl ? 'tracking_url' : 'tracking_token'
      const record = await TrackingPublicToken.query()
        .where('tokenHash', publicTokenService.hashToken(value))
        .first()
      if (record) {
        tokenOrderId = Number(record.orderId)
        tokenState = stateOf(record)
      } else {
        // Token auténtico pero sin fila: intentar descifrar para obtener el pedido.
        try {
          const payload = publicTokenService.decryptToken(value)
          tokenOrderId = Number(payload.orderId)
          tokenState = 'unknown'
        } catch {
          tokenOrderId = null
        }
      }
    } else if (looksLikeSha256(value)) {
      kind = 'token_hash'
      const record = await TrackingPublicToken.query().where('tokenHash', value.toLowerCase()).first()
      if (record) {
        tokenOrderId = Number(record.orderId)
        tokenState = stateOf(record)
      }
    }

    const orderedIds: number[] = []
    const push = (id: number) => {
      if (Number.isFinite(id) && !orderedIds.includes(id)) orderedIds.push(id)
    }
    let exactId: number | null = null

    if (tokenOrderId) {
      push(tokenOrderId)
      exactId = tokenOrderId
    }

    const isTokenQuery = kind !== 'code_or_customer'

    // Si era un enlace/token/hash que no resolvió, no buscamos por texto con ese valor.
    if (!isTokenQuery) {
      const like = '%' + escapeLike(value) + '%'
      const upper = value.toUpperCase()

      // 1) Código exacto (sin distinguir mayúsculas)
      const exactRows = await TrackingOrder.query()
        .whereRaw('UPPER(numero_documento) = ?', [upper])
        .orderBy('id', 'desc')
        .limit(MAX_MATCHES)
      for (const r of exactRows) {
        push(r.id)
        if (exactId == null) exactId = r.id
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
    }

    // Un único resultado por sufijo/cliente se considera ubicado.
    if (exactId == null && orderedIds.length === 1 && !isTokenQuery) {
      exactId = orderedIds[0]
    }

    const matches = await loadOrders(orderedIds.slice(0, MAX_MATCHES))
    const exactMatch = exactId != null ? (matches.find((m) => Number(m.id) === exactId) ?? null) : null

    return response.ok({
      query: raw,
      normalized: value,
      kind,
      tokenState,
      exactMatch,
      matches,
      serverTime: DateTime.utc().toISO(),
    })
  }
}

export default new TrackingOrderLookupService()
