import trackingOrderSyncService from '#services/tracking_order_sync_service'
import WarehouseLookupService from '#services/warehouse_lookup_service'
import type { PedidoCompuesto } from '#services/sadev_service'
import env from '#start/env'
import type { HttpContext } from '@adonisjs/core/http'
import { timingSafeEqual } from 'node:crypto'

function isInvoicePayloadValid(invoice: Partial<PedidoCompuesto> | null | undefined) {
  if (!invoice) return false
  if (!invoice.numeroDocumento || String(invoice.numeroDocumento).trim().length === 0) return false
  if (!Array.isArray(invoice.items)) return false
  return true
}

export default class InternalCorporateOrdersController {
  async fromCorporate({ request, response }: HttpContext) {
    if (env.get('EMERGENCY_DISABLE') === true) {
      return response.serviceUnavailable({
        message: 'Service temporarily disabled by administrator',
      })
    }

    const expectedApiKey = env.get('CORP_BRIDGE_API_KEY')

    if (!expectedApiKey) {
      return response.status(500).send({
        message: 'CORP_BRIDGE_API_KEY no configurada en el servicio Railway',
      })
    }

    const providedApiKey = request.header('x-bridge-api-key') ?? ''
    const expectedBuf = Buffer.from(String(expectedApiKey), 'utf8')
    const providedBuf = Buffer.from(providedApiKey, 'utf8')
    const keyMatches =
      providedBuf.length === expectedBuf.length && timingSafeEqual(providedBuf, expectedBuf)
    if (!keyMatches) {
      return response.unauthorized({
        message: 'No autorizado',
      })
    }

    const invoice = (request.input('invoice') || request.body()) as Partial<PedidoCompuesto>
    if (!isInvoicePayloadValid(invoice)) {
      return response.badRequest({
        message: 'Payload invalido: se requiere invoice con numeroDocumento e items[]',
      })
    }

    const items = invoice.items ?? []
    const codigoDeposito =
      items.find((item: any) => String(item?.codigoUbicacion ?? '').trim().length > 0)?.codigoUbicacion ??
      invoice.codigoUbicacion ??
      null

    const lookupService = new WarehouseLookupService()
    const warehouse = await lookupService.findByCode(codigoDeposito)

    const normalized: PedidoCompuesto = {
      numeroDocumento: String(invoice.numeroDocumento).trim(),
      corporateStatus: Number(invoice.corporateStatus ?? 0),
      estadoCodigo: invoice.estadoCodigo ?? null,
      tipoFactura: invoice.tipoFactura ?? null,
      codigoUbicacion: codigoDeposito ? String(codigoDeposito).trim() : null,
      depositoNombre: warehouse?.name ?? null,
      depositoDireccion: warehouse?.address ?? null,
      depositoLat: warehouse?.latitude ?? null,
      depositoLng: warehouse?.longitude ?? null,
      codigoVendedor: invoice.codigoVendedor ?? null,
      descripcionPedido: invoice.descripcionPedido ?? null,
      montoTotal: Number(invoice.montoTotal ?? 0),
      items: (invoice.items ?? []).map((item) => ({
        codigoItem: item.codigoItem ?? null,
        descripcionItem: item.descripcionItem ?? null,
        cantidad: Number(item.cantidad ?? 0),
        precio: Number(item.precio ?? 0),
        codigoUnidadVenta: item.codigoUnidadVenta ?? null,
        codigoUbicacion: item.codigoUbicacion ?? null,
      })),
    }

    const result = await trackingOrderSyncService.upsertPedidos([normalized])

    return response.ok({
      message: 'Factura corporativa procesada',
      numeroDocumento: normalized.numeroDocumento,
      synced: result.synced,
      unchanged: result.unchanged,
      sourceCount: result.sourceCount,
    })
  }
}
