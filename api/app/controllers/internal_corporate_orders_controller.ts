import trackingOrderSyncService from '#services/tracking_order_sync_service'
import WarehouseLookupService from '#services/warehouse_lookup_service'
import type { PedidoCompuesto } from '#services/sadev_service'
import env from '#start/env'
import type { HttpContext } from '@adonisjs/core/http'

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

    // Fase 2: clave rotativa de Configurar ERP (hash en BD). La clave
    // vieja/rotada se rechaza al instante. Fallback env solo dev local
    // con flag explícito y sin clave en BD (ver erp_config_service).
    const { default: erpConfigService } = await import('#services/erp_config_service')
    if ((await erpConfigService.mode()) === 'standalone') {
      return response.conflict({
        message: 'Modo standalone: la ingesta ERP está deshabilitada.',
      })
    }
    const providedApiKey = request.header('x-bridge-api-key') ?? ''
    if (!(await erpConfigService.verifyBridgeKey(providedApiKey))) {
      await erpConfigService.recordSync(false, 'Clave bridge rechazada en ingesta interna')
      return response.unauthorized({ message: 'No autorizado' })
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

    let result
    try {
      result = await trackingOrderSyncService.upsertPedidos([normalized])
    } catch (error) {
      await erpConfigService.recordSync(
        false,
        error instanceof Error ? error.message : String(error)
      )
      throw error
    }
    await erpConfigService.recordSync(true, null, 1)

    return response.ok({
      message: 'Factura corporativa procesada',
      numeroDocumento: normalized.numeroDocumento,
      synced: result.synced,
      unchanged: result.unchanged,
      sourceCount: result.sourceCount,
    })
  }
}
