import { TRANSPORT_FEEDBACK_REACTIONS } from '#constants/transport_feedback'
import vine from '@vinejs/vine'

export const claimTrackingOrderValidator = vine.create({
  numeroDocumento: vine.string().trim().minLength(1).maxLength(64),
})

export const storeTransportObservationValidator = vine.create({
  body: vine.string().trim().minLength(1).maxLength(2000),
})

export const updateTransportReactionValidator = vine.create({
  numeroDocumento: vine.string().trim().minLength(1).maxLength(64),
  reaction: vine.enum(TRANSPORT_FEEDBACK_REACTIONS).nullable(),
})

export const updateDestinationValidator = vine.create({
  numeroDocumento: vine.string().trim().minLength(1).maxLength(64),
  destinationAddress: vine.string().trim().maxLength(500).nullable(),
  googleMapsLink: vine.string().trim().maxLength(1200).optional(),
  destinationLat: vine.number().min(-90).max(90).optional(),
  destinationLng: vine.number().min(-180).max(180).optional(),
  destinationSource: vine.enum(['admin_map', 'admin_link', 'admin_address']).optional(),
  destinationNote: vine.string().trim().maxLength(500).nullable(),
})

export const createManualTrackingOrderValidator = vine.create({
  numeroDocumento: vine.string().trim().minLength(1).maxLength(64).optional(),
  customerName: vine.string().trim().minLength(1).maxLength(255).optional(),
  cliente: vine.string().trim().minLength(1).maxLength(255).optional(),
  descripcionPedido: vine.string().trim().maxLength(2000).nullable().optional(),
  destinationAddress: vine.string().trim().maxLength(500).nullable().optional(),
  destinationLat: vine.number().min(-90).max(90).nullable().optional(),
  destinationLng: vine.number().min(-180).max(180).nullable().optional(),
  destinationNote: vine.string().trim().maxLength(500).nullable().optional(),
  invoicedAt: vine.string().trim().maxLength(64).optional(),
  fechaFacturacion: vine.string().trim().maxLength(64).optional(),
  montoTotal: vine.number().min(0).optional(),
  items: vine
    .array(
      vine.object({
        descripcionItem: vine.string().trim().minLength(1).maxLength(500).optional(),
        descripcion: vine.string().trim().minLength(1).maxLength(500).optional(),
        nombre: vine.string().trim().minLength(1).maxLength(500).optional(),
        codigoItem: vine.string().trim().maxLength(64).nullable().optional(),
        cantidad: vine.number().positive(),
        precio: vine.number().min(0).optional(),
        materialCategory: vine.string().trim().maxLength(128).nullable().optional(),
        tipoMaterial: vine.string().trim().maxLength(128).nullable().optional(),
        categoria: vine.string().trim().maxLength(128).nullable().optional(),
        codigoUnidadVenta: vine.string().trim().maxLength(64).nullable().optional(),
      })
    )
    .minLength(1),
})

export const updateErpConfigValidator = vine.create({
  mode: vine.enum(['standalone', 'bridge', 'direct'] as const).optional(),
  deliveryServiceCode: vine.string().trim().maxLength(64).nullable().optional(),
  directHost: vine.string().trim().maxLength(255).nullable().optional(),
  directPort: vine.number().min(1).max(65535).nullable().optional(),
  directDatabase: vine.string().trim().maxLength(128).nullable().optional(),
  directUsername: vine.string().trim().maxLength(128).nullable().optional(),
  directPassword: vine.string().minLength(1).maxLength(512).optional(),
})
