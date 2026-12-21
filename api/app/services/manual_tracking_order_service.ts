import { DateTime } from 'luxon'
import { randomBytes } from 'node:crypto'

/**
 * Pedidos manuales standalone (Fase 2): sin ERP ni SQL Server.
 * Se persisten en las mismas tablas que los pedidos ERP con
 * source='manual', así listado/claim/entrega/token público funcionan
 * igual. Modelos con import dinámico (boot, ver public_token_service).
 */
async function models() {
  const [{ default: TrackingOrder }, { default: TrackingOrderItem }] = await Promise.all([
    import('#models/tracking_order'),
    import('#models/tracking_order_item'),
  ])
  const { default: db } = await import('@adonisjs/lucid/services/db')
  return { TrackingOrder, TrackingOrderItem, db }
}

export type ManualOrderInput = {
  numeroDocumento?: string
  customerName?: string
  cliente?: string
  descripcionPedido?: string | null
  destinationAddress?: string | null
  destinationLat?: number | null
  destinationLng?: number | null
  destinationNote?: string | null
  invoicedAt?: string
  fechaFacturacion?: string
  montoTotal?: number
  items: Array<{
    descripcionItem?: string
    descripcion?: string
    nombre?: string
    codigoItem?: string | null
    cantidad: number
    precio?: number
    materialCategory?: string | null
    tipoMaterial?: string | null
    categoria?: string | null
    codigoUnidadVenta?: string | null
  }>
}

export class ManualOrderError extends Error {
  code: 'conflict' | 'invalid'
  constructor(code: 'conflict' | 'invalid', message: string) {
    super(message)
    this.code = code
  }
}

class ManualTrackingOrderService {
  private generateNumeroDocumento() {
    const stamp = DateTime.now().toFormat('yyyyMMddHHmmss')
    return `MAN-${stamp}-${randomBytes(3).toString('hex').toUpperCase()}`
  }

  async create(input: ManualOrderInput) {
    const { TrackingOrder, TrackingOrderItem, db } = await models()
    const customerName = (input.customerName ?? input.cliente ?? '').trim()
    if (!customerName) {
      throw new ManualOrderError('invalid', 'customerName (cliente) es requerido')
    }
    const invoicedRaw = input.invoicedAt ?? input.fechaFacturacion
    let invoicedAt = DateTime.now()
    if (invoicedRaw) {
      const parsed = DateTime.fromISO(invoicedRaw)
      if (!parsed.isValid) {
        throw new ManualOrderError('invalid', 'invoicedAt/fechaFacturacion inválida (ISO 8601)')
      }
      invoicedAt = parsed
    }

    const items = input.items.map((item, index) => {
      const descripcionItem = (item.descripcionItem ?? item.descripcion ?? item.nombre ?? '').trim()
      if (!descripcionItem) {
        throw new ManualOrderError('invalid', `items[${index}]: descripcion/nombre requerido`)
      }
      return {
        lineIndex: index,
        codigoItem: item.codigoItem ?? null,
        descripcionItem,
        cantidad: Number(item.cantidad),
        precio: Number(item.precio ?? 0),
        materialCategory: item.materialCategory ?? item.tipoMaterial ?? item.categoria ?? null,
        codigoUnidadVenta: item.codigoUnidadVenta ?? null,
      }
    })
    const montoTotal =
      input.montoTotal ?? items.reduce((sum, i) => sum + i.cantidad * i.precio, 0)

    let numeroDocumento = (input.numeroDocumento ?? '').trim()
    if (numeroDocumento) {
      const existing = await TrackingOrder.query()
        .where('numeroDocumento', numeroDocumento)
        .first()
      if (existing) {
        throw new ManualOrderError('conflict', `Ya existe un pedido ${numeroDocumento}`)
      }
    } else {
      // Autogenerado único; reintenta ante colisión improbable.
      for (let attempt = 0; attempt < 5 && !numeroDocumento; attempt++) {
        const candidate = this.generateNumeroDocumento()
        const exists = await TrackingOrder.query().where('numeroDocumento', candidate).first()
        if (!exists) numeroDocumento = candidate
      }
      if (!numeroDocumento) {
        throw new ManualOrderError('conflict', 'No se pudo generar un código único, reintenta')
      }
    }

    const order = await db.transaction(async (trx) => {
      const created = await TrackingOrder.create(
        {
          numeroDocumento,
          source: 'manual',
          customerName,
          invoicedAt,
          descripcionPedido: input.descripcionPedido ?? customerName,
          montoTotal,
          status: 0,
          isSync: false,
          destinationAddress: input.destinationAddress ?? null,
          destinationLat: input.destinationLat ?? null,
          destinationLng: input.destinationLng ?? null,
          destinationSource:
            input.destinationLat != null && input.destinationLng != null ? 'manual' : null,
          destinationNote: input.destinationNote ?? null,
        } as never,
        { client: trx }
      )
      for (const item of items) {
        await TrackingOrderItem.create(
          { trackingOrderId: created.id, ...item } as never,
          { client: trx }
        )
      }
      return created
    })

    await order.load('items', (q) => q.orderBy('lineIndex', 'asc'))
    return order
  }
}

export default new ManualTrackingOrderService()
