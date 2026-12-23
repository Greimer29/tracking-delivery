import TrackingOrder from '#models/tracking_order'
import { enrichOrderListRows } from '#services/tracking_order_transport_meta_service'
import { applyQueueOrderForList } from '#services/tracking_orders_queue_order'
import {
  isGeocodingConfigured,
} from '#services/google_geocoding_service'
import type { HttpContext } from '@adonisjs/core/http'
import { escapeLike, parseLookupInput } from '#services/tracking_order_lookup_service'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

class TrackingOrderQueryService {
  /**
   * GET: lista pedidos desde MySQL tracking (ya persistidos).
   */
  async index(ctx: HttpContext) {
    const { auth, request, response } = ctx
    auth.getUserOrFail()
    const page = Math.max(1, Number(request.input('page', 1)) || 1)
    const perPageRaw = Number(request.input('perPage', 20))
    const perPage = Number.isNaN(perPageRaw) ? 20 : Math.min(Math.max(perPageRaw, 1), 500)

    const query = applyQueueOrderForList(
      TrackingOrder.query()
        .preload('items', (q) => q.orderBy('lineIndex', 'asc'))
        .preload('vehicle')
        .preload('claimedByUser')
    )

    const numeroDocumento = request.input('numeroD')
    if (numeroDocumento) {
      query.where('numeroDocumento', numeroDocumento)
    }

    const estado = request.input('codEsta')
    if (estado) {
      query.where('estadoCodigo', estado)
    }

    const tipo = request.input('tipofac')
    if (tipo) {
      query.where('tipoFactura', tipo)
    }

    // ?q= búsqueda server-side sobre toda la tabla (código, cliente, descripción, dirección).
    const rawQ = String(request.input('q', '') ?? '').trim()
    if (rawQ) {
      const { value } = parseLookupInput(rawQ)
      const like = '%' + escapeLike(value) + '%'
      query.where((b) => {
        b.whereRaw('numero_documento LIKE ?', [like])
          .orWhereRaw('customer_name LIKE ?', [like])
          .orWhereRaw('descripcion_pedido LIKE ?', [like])
          .orWhereRaw('destination_address LIKE ?', [like])
      })
    }

    const paginated = await query.paginate(page, perPage)
    const body = paginated.serialize() as {
      meta: unknown
      data: Record<string, unknown>[]
    }

    if (Array.isArray(body.data) && body.data.length > 0) {
      const ids = body.data.map((r) => Number(r.id)).filter((x) => Number.isFinite(x))
      const countMap = new Map<number, number>()
      if (ids.length) {
        const rows = await db
          .from('tracking_order_observations')
          .select('tracking_order_id')
          .count('* as cnt')
          .whereIn('tracking_order_id', ids)
          .groupBy('tracking_order_id')

        for (const row of rows as { tracking_order_id: number | bigint; cnt: string | number }[]) {
          countMap.set(Number(row.tracking_order_id), Number(row.cnt))
        }
      }
      const withCounts = body.data.map((row) => ({
        ...row,
        transportObservationsCount: countMap.get(Number(row.id)) ?? 0,
      }))
      body.data = await enrichOrderListRows(withCounts)
    }

    return response.ok({
      ...body,
      serverTime: DateTime.utc().toISO()!,
    })
  }

  async dashboard(ctx: HttpContext) {
    const { response } = ctx
    const [pending, inProgress, completed, total, synced] = await Promise.all([
      TrackingOrder.query().where('status', 0).count('* as total').first(),
      TrackingOrder.query().where('status', 1).count('* as total').first(),
      TrackingOrder.query().where('status', 2).count('* as total').first(),
      TrackingOrder.query().count('* as total').first(),
      TrackingOrder.query().where('isSync', true).count('* as total').first(),
    ])

    return response.ok({
      cards: {
        pending: Number(pending?.$extras.total ?? 0),
        inProgress: Number(inProgress?.$extras.total ?? 0),
        completed: Number(completed?.$extras.total ?? 0),
        total: Number(total?.$extras.total ?? 0),
        synced: Number(synced?.$extras.total ?? 0),
      },
      geocodingAvailable: isGeocodingConfigured(),
      serverTime: DateTime.utc().toISO()!,
    })
  }

}

export default new TrackingOrderQueryService()
