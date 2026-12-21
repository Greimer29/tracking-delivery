import type TrackingOrder from '#models/tracking_order'
import env from '#start/env'
import { DateTime } from 'luxon'
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto'

/**
 * Tokens públicos de tracking (Fase 1): cifrados, opacos y revocables.
 *
 * Formato:  v1.<iv>.<ciphertext>.<authTag>   (base64url, AES-256-GCM)
 * Payload cifrado: { tokenId, orderId, scope: "public_track", exp,
 *                    tokenVersion, iat }
 * AAD: "public_track:v1" (ata el cifrado al scope/versión).
 *
 * En BD (tracking_public_tokens) solo se guarda SHA-256(token completo),
 * expiración y revocación: verificar exige descifrar Y que la fila exista,
 * no esté revocada ni expirada. Así la revocación es inmediata aunque el
 * token siga siendo criptográficamente válido.
 *
 * Clave: PUBLIC_TOKEN_ENCRYPTION_KEY = base64 de 32 bytes
 * (generar con `openssl rand -base64 32`). Sin clave válida el servicio
 * falla cerrado: nunca emite ni acepta tokens.
 */

/**
 * Modelos con import dinámico: cargarlos estáticamente desde un servicio
 * que a su vez carga el controlador de pedidos durante el boot deja el
 * singleton `hash` de Adonis sin resolver y rompe el login.
 */
async function models() {
  const [{ default: TrackingOrder }, { default: TrackingPublicToken }] = await Promise.all([
    import('#models/tracking_order'),
    import('#models/tracking_public_token'),
  ])
  return { TrackingOrder, TrackingPublicToken }
}

export const PUBLIC_TOKEN_SCOPE = 'public_track'
export const PUBLIC_TOKEN_VERSION = 1
const AAD = Buffer.from(`${PUBLIC_TOKEN_SCOPE}:v${PUBLIC_TOKEN_VERSION}`, 'utf8')

export type PublicTokenPayload = {
  tokenId: string
  orderId: number
  scope: typeof PUBLIC_TOKEN_SCOPE
  exp: number // epoch segundos
  tokenVersion: number
  iat: number // epoch segundos
}

export class PublicTokenError extends Error {
  constructor(message = 'Token público inválido') {
    super(message)
    this.name = 'PublicTokenError'
  }
}

export type PublicTokenServiceOptions = {
  /** Clave base64 de 32 bytes. Por defecto: env PUBLIC_TOKEN_ENCRYPTION_KEY. */
  encryptionKeyBase64?: string
  ttlHours?: number
  deliveredGraceHours?: number
  now?: () => number // epoch ms, inyectable para tests
}

function b64url(buf: Buffer) {
  return buf.toString('base64url')
}

export class PublicTokenService {
  #options: PublicTokenServiceOptions

  constructor(options: PublicTokenServiceOptions = {}) {
    this.#options = options
  }

  #nowMs() {
    return this.#options.now ? this.#options.now() : Date.now()
  }

  ttlHours() {
    const value = this.#options.ttlHours ?? env.get('PUBLIC_TOKEN_TTL_HOURS') ?? 24
    return Number.isFinite(value) && value > 0 ? value : 24
  }

  deliveredGraceHours() {
    const value =
      this.#options.deliveredGraceHours ?? env.get('PUBLIC_TOKEN_DELIVERED_GRACE_HOURS') ?? 2
    return Number.isFinite(value) && value >= 0 ? value : 2
  }

  #key(): Buffer {
    const raw =
      'encryptionKeyBase64' in this.#options
        ? this.#options.encryptionKeyBase64
        : env.get('PUBLIC_TOKEN_ENCRYPTION_KEY')
    if (!raw) {
      throw new PublicTokenError(
        'PUBLIC_TOKEN_ENCRYPTION_KEY no configurada (base64 de 32 bytes: openssl rand -base64 32)'
      )
    }
    let key: Buffer
    try {
      key = Buffer.from(String(raw).trim(), 'base64')
    } catch {
      throw new PublicTokenError('PUBLIC_TOKEN_ENCRYPTION_KEY inválida (se espera base64)')
    }
    if (key.length !== 32) {
      throw new PublicTokenError(
        `PUBLIC_TOKEN_ENCRYPTION_KEY debe decodificar a 32 bytes (AES-256); decodificó a ${key.length}`
      )
    }
    return key
  }

  hashToken(token: string) {
    return createHash('sha256').update(String(token), 'utf8').digest('hex')
  }

  /** Cifra un payload y devuelve el token opaco. Puro (sin BD). */
  encryptPayload(payload: PublicTokenPayload): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.#key(), iv)
    cipher.setAAD(AAD)
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(payload), 'utf8'),
      cipher.final(),
    ])
    const tag = cipher.getAuthTag()
    return `v${PUBLIC_TOKEN_VERSION}.${b64url(iv)}.${b64url(ciphertext)}.${b64url(tag)}`
  }

  /**
   * Descifra y valida estructura/scope/versión/expiración del payload.
   * Lanza PublicTokenError genérico ante cualquier manipulación.
   */
  decryptToken(token: string): PublicTokenPayload {
    const parts = String(token ?? '').trim().split('.')
    if (parts.length !== 4 || parts[0] !== `v${PUBLIC_TOKEN_VERSION}`) {
      throw new PublicTokenError()
    }
    let payload: PublicTokenPayload
    try {
      const iv = Buffer.from(parts[1], 'base64url')
      const ciphertext = Buffer.from(parts[2], 'base64url')
      const tag = Buffer.from(parts[3], 'base64url')
      if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
        throw new Error('formato')
      }
      const decipher = createDecipheriv('aes-256-gcm', this.#key(), iv)
      decipher.setAAD(AAD)
      decipher.setAuthTag(tag)
      const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
      payload = JSON.parse(plain)
    } catch (error) {
      if (error instanceof PublicTokenError) throw error
      throw new PublicTokenError()
    }
    if (
      !payload ||
      typeof payload.tokenId !== 'string' ||
      !Number.isInteger(payload.orderId) ||
      payload.scope !== PUBLIC_TOKEN_SCOPE ||
      payload.tokenVersion !== PUBLIC_TOKEN_VERSION ||
      !Number.isFinite(payload.exp)
    ) {
      throw new PublicTokenError()
    }
    if (payload.exp * 1000 <= this.#nowMs()) {
      throw new PublicTokenError('Token público expirado')
    }
    return payload
  }

  /**
   * Momento de entrega del pedido (status=2). No hay columna delivered_at:
   * se usa sadev_completed_pushed_at si existe y si no updated_at, que es
   * cuando complete() guardó el status=2. Limitación documentada en README.
   */
  deliveredAt(order: TrackingOrder): DateTime | null {
    if (order.status !== 2) return null
    return order.sadevCompletedPushedAt ?? order.updatedAt ?? null
  }

  /** Límite de expiración por entrega (entregado + gracia), o null. */
  deliveredExpiryCap(order: TrackingOrder): DateTime | null {
    const delivered = this.deliveredAt(order)
    if (!delivered) return null
    return delivered.plus({ hours: this.deliveredGraceHours() })
  }

  /**
   * Emite un token nuevo para el pedido y revoca los anteriores activos
   * (un solo enlace vigente por pedido). Devuelve el token en claro una
   * única vez; en BD queda solo su hash.
   */
  async issue(order: TrackingOrder, createdByUserId: number) {
    const now = DateTime.fromMillis(this.#nowMs())
    let expiresAt: DateTime = now.plus({ hours: this.ttlHours() }) as DateTime
    const cap = this.deliveredExpiryCap(order)
    if (cap) {
      if (cap.toMillis() <= this.#nowMs()) {
        throw new PublicTokenError(
          'El pedido ya fue entregado y venció el período de gracia del enlace público'
        )
      }
      if (cap < expiresAt) expiresAt = cap
    }

    const payload: PublicTokenPayload = {
      tokenId: randomUUID(),
      orderId: order.id,
      scope: PUBLIC_TOKEN_SCOPE,
      exp: Math.floor(expiresAt.toSeconds()),
      tokenVersion: PUBLIC_TOKEN_VERSION,
      iat: Math.floor(now.toSeconds()),
    }
    const token = this.encryptPayload(payload)
    const tokenHash = this.hashToken(token)

    const { TrackingPublicToken } = await models()
    const { default: db } = await import('@adonisjs/lucid/services/db')
    const record = await db.transaction(async (trx) => {
      await TrackingPublicToken.query({ client: trx })
        .where('orderId', order.id)
        .whereNull('revokedAt')
        .update({ revokedAt: now.toUTC().toFormat('yyyy-MM-dd HH:mm:ss') })
      return TrackingPublicToken.create(
        {
          orderId: order.id,
          tokenHash,
          tokenVersion: PUBLIC_TOKEN_VERSION,
          expiresAt,
          revokedAt: null,
          createdByUserId,
        },
        { client: trx }
      )
    })

    return { token, record, payload }
  }

  /** Token activo (no revocado, no expirado) del pedido, si existe. */
  async activeForOrder(orderId: number) {
    const { TrackingPublicToken } = await models()
    const rows = await TrackingPublicToken.query()
      .where('orderId', orderId)
      .whereNull('revokedAt')
      .orderBy('createdAt', 'desc')
    return rows.find((row) => row.expiresAt.toMillis() > this.#nowMs()) ?? null
  }

  /** Revoca al instante todos los tokens no revocados del pedido. */
  async revokeForOrder(orderId: number) {
    const { TrackingPublicToken } = await models()
    const now = DateTime.fromMillis(this.#nowMs())
    const affected = await TrackingPublicToken.query()
      .where('orderId', orderId)
      .whereNull('revokedAt')
      .update({ revokedAt: now.toUTC().toFormat('yyyy-MM-dd HH:mm:ss') })
    return Number(affected[0] ?? 0)
  }

  /**
   * Al entregar el pedido: acorta expires_at de los tokens activos a
   * entregado + gracia (si eso es antes que su expiración actual).
   */
  async shortenAfterDelivery(order: TrackingOrder) {
    const cap = this.deliveredExpiryCap(order)
    if (!cap) return 0
    const { TrackingPublicToken } = await models()
    const affected = await TrackingPublicToken.query()
      .where('orderId', order.id)
      .whereNull('revokedAt')
      .where('expiresAt', '>', cap.toUTC().toFormat('yyyy-MM-dd HH:mm:ss'))
      .update({ expiresAt: cap.toUTC().toFormat('yyyy-MM-dd HH:mm:ss') })
    return Number(affected[0] ?? 0)
  }

  /**
   * Verificación completa contra BD. Devuelve { payload, record, order }
   * o lanza PublicTokenError genérico (sin filtrar si el pedido existe).
   */
  async verify(token: string) {
    const payload = this.decryptToken(token)
    const { TrackingOrder, TrackingPublicToken } = await models()
    const record = await TrackingPublicToken.query()
      .where('tokenHash', this.hashToken(token))
      .first()
    if (!record || record.isRevoked) {
      throw new PublicTokenError()
    }
    if (record.orderId !== payload.orderId || record.tokenVersion !== payload.tokenVersion) {
      throw new PublicTokenError()
    }
    if (record.expiresAt.toMillis() <= this.#nowMs()) {
      throw new PublicTokenError('Token público expirado')
    }
    const order = await TrackingOrder.find(payload.orderId)
    if (!order) {
      throw new PublicTokenError()
    }
    // Defensa en profundidad: aunque la fila no se haya acortado al
    // entregar, el enlace muere entregado + gracia.
    const cap = this.deliveredExpiryCap(order)
    if (cap && cap.toMillis() <= this.#nowMs()) {
      throw new PublicTokenError('Token público expirado')
    }
    return { payload, record, order }
  }

  /** Comparación de hashes en tiempo constante (uso interno/tests). */
  hashesEqual(a: string, b: string) {
    const ba = Buffer.from(a, 'hex')
    const bb = Buffer.from(b, 'hex')
    return ba.length === bb.length && timingSafeEqual(ba, bb)
  }
}

export default new PublicTokenService()
