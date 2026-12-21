import env from '#start/env'
import { DateTime } from 'luxon'
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto'

/**
 * Configurar ERP (Fase 2): singleton erp_configurations con 3 modos.
 * - standalone (default): sin ERP ni SQL Server; pedidos manuales.
 * - bridge: Bridge Local empuja facturas con clave rotativa (solo hash
 *   SHA-256 en BD; el claro se devuelve una sola vez al rotar).
 * - direct: SQL Server directo (VPN/Tailscale); la contraseña se guarda
 *   cifrada AES-256-GCM con ERP_CONFIG_ENCRYPTION_KEY y nunca se devuelve.
 *
 * Modelos con import dinámico (mismo motivo que public_token_service:
 * evitar cargar modelos durante el boot).
 */
async function models() {
  const { default: ErpConfiguration } = await import('#models/erp_configuration')
  return { ErpConfiguration }
}

export type ErpMode = 'standalone' | 'bridge' | 'direct'

export class ErpConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErpConfigError'
  }
}

const AAD = Buffer.from('erp_config:v1', 'utf8')

export type ErpConfigServiceOptions = {
  encryptionKeyBase64?: string
}

export class ErpConfigService {
  #options: ErpConfigServiceOptions

  constructor(options: ErpConfigServiceOptions = {}) {
    this.#options = options
  }

  #key(): Buffer {
    const raw =
      'encryptionKeyBase64' in this.#options
        ? this.#options.encryptionKeyBase64
        : env.get('ERP_CONFIG_ENCRYPTION_KEY')
    if (!raw) {
      throw new ErpConfigError(
        'ERP_CONFIG_ENCRYPTION_KEY no configurada (base64 de 32 bytes: openssl rand -base64 32)'
      )
    }
    const key = Buffer.from(String(raw).trim(), 'base64')
    if (key.length !== 32) {
      throw new ErpConfigError(
        `ERP_CONFIG_ENCRYPTION_KEY debe decodificar a 32 bytes (AES-256); decodificó a ${key.length}`
      )
    }
    return key
  }

  /** Cifra un secreto en reposo: v1.<iv>.<ciphertext>.<tag> base64url. */
  encryptSecret(plain: string): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.#key(), iv)
    cipher.setAAD(AAD)
    const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
    return `v1.${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${cipher
      .getAuthTag()
      .toString('base64url')}`
  }

  decryptSecret(payload: string): string {
    const parts = String(payload).split('.')
    if (parts.length !== 4 || parts[0] !== 'v1') {
      throw new ErpConfigError('Secreto cifrado con formato inválido')
    }
    const [, iv, ciphertext, tag] = parts
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.#key(),
      Buffer.from(iv, 'base64url')
    )
    decipher.setAAD(AAD)
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
  }

  hashBridgeKey(key: string) {
    return createHash('sha256').update(String(key), 'utf8').digest('hex')
  }

  /** Fila singleton; si no existe, standalone por defecto (sin persistir). */
  async get() {
    const { ErpConfiguration } = await models()
    const row = await ErpConfiguration.query().orderBy('id', 'asc').first()
    if (row) return row
    const fresh = new ErpConfiguration()
    fresh.mode = 'standalone'
    fresh.syncCount = 0
    return fresh
  }

  async getOrCreate() {
    const { ErpConfiguration } = await models()
    const existing = await ErpConfiguration.query().orderBy('id', 'asc').first()
    if (existing) return existing
    return ErpConfiguration.create({ mode: 'standalone', syncCount: 0 } as never)
  }

  async mode(): Promise<ErpMode> {
    const config = await this.get()
    return (config.mode as ErpMode) || 'standalone'
  }

  /** Vista segura para GET: nunca password ni hash de clave. */
  async serialize() {
    const c = await this.get()
    return {
      mode: c.mode || 'standalone',
      deliveryServiceCode: c.deliveryServiceCode ?? null,
      hasBridgeKey: Boolean(c.bridgeKeyHash),
      bridgeKeyCreatedAt: c.bridgeKeyCreatedAt?.toISO() ?? null,
      bridgeKeyRotatedAt: c.bridgeKeyRotatedAt?.toISO() ?? null,
      lastSyncAt: c.lastSyncAt?.toISO() ?? null,
      lastError: c.lastError ?? null,
      syncStatus: c.syncStatus ?? null,
      syncCount: Number(c.syncCount ?? 0),
      direct: {
        host: c.directHost ?? null,
        port: c.directPort ?? null,
        database: c.directDatabase ?? null,
        username: c.directUsername ?? null,
        hasPassword: Boolean(c.directPasswordCiphertext),
      },
    }
  }

  async update(input: {
    mode?: ErpMode
    deliveryServiceCode?: string | null
    directHost?: string | null
    directPort?: number | null
    directDatabase?: string | null
    directUsername?: string | null
    directPassword?: string
  }) {
    const config = await this.getOrCreate()
    if (input.mode !== undefined) config.mode = input.mode
    if (input.deliveryServiceCode !== undefined) {
      config.deliveryServiceCode = input.deliveryServiceCode
    }
    if (input.directHost !== undefined) config.directHost = input.directHost
    if (input.directPort !== undefined) config.directPort = input.directPort
    if (input.directDatabase !== undefined) config.directDatabase = input.directDatabase
    if (input.directUsername !== undefined) config.directUsername = input.directUsername
    if (input.directPassword !== undefined && input.directPassword !== '') {
      // Falla cerrado sin clave de cifrado: nunca guardar en claro.
      config.directPasswordCiphertext = this.encryptSecret(input.directPassword)
    }
    await config.save()
    return config
  }

  /** Genera clave bridge nueva; invalida la anterior al instante. */
  async rotateBridgeKey() {
    const config = await this.getOrCreate()
    const plain = `lobogo_bridge_${randomBytes(32).toString('base64url')}`
    const now = DateTime.now()
    if (!config.bridgeKeyCreatedAt) config.bridgeKeyCreatedAt = now
    config.bridgeKeyRotatedAt = now
    config.bridgeKeyHash = this.hashBridgeKey(plain)
    config.mode = 'bridge' // emitir clave bridge activa el modo bridge
    await config.save()
    return { bridgeKey: plain, rotatedAt: now.toISO() }
  }

  /**
   * Verifica la clave presentada por el bridge contra el hash rotativo.
   * Fallback env CORP_BRIDGE_API_KEY: solo si NO hay clave en BD, el flag
   * BRIDGE_ALLOW_ENV_KEY_FALLBACK=true y NODE_ENV != production.
   */
  async verifyBridgeKey(provided: string): Promise<boolean> {
    if (!provided) return false
    const config = await this.get()
    if (config.bridgeKeyHash) {
      const expected = Buffer.from(config.bridgeKeyHash, 'utf8')
      const actual = Buffer.from(this.hashBridgeKey(provided), 'utf8')
      return expected.length === actual.length && timingSafeEqual(expected, actual)
    }
    const fallbackAllowed =
      env.get('BRIDGE_ALLOW_ENV_KEY_FALLBACK') === true &&
      env.get('NODE_ENV') !== 'production'
    if (!fallbackAllowed) return false
    const expectedKey = env.get('CORP_BRIDGE_API_KEY')
    if (!expectedKey) return false
    const expected = Buffer.from(String(expectedKey), 'utf8')
    const actual = Buffer.from(provided, 'utf8')
    return expected.length === actual.length && timingSafeEqual(expected, actual)
  }

  async recordSync(ok: boolean, error?: string | null, count = 1) {
    try {
      const config = await this.getOrCreate()
      config.lastSyncAt = DateTime.now()
      config.syncStatus = ok ? 'ok' : 'error'
      config.lastError = ok ? null : (error ?? 'error desconocido').slice(0, 2000)
      if (ok) config.syncCount = Number(config.syncCount ?? 0) + count
      await config.save()
    } catch {
      // Registrar estado nunca debe tumbar la ingesta.
    }
  }

  /**
   * Prueba de conexión direct con timeout corto. Nunca lanza: devuelve
   * { ok, applicable, message } sin filtrar credenciales.
   */
  async testConnection(timeoutMs = 5000) {
    const config = await this.get()
    if (config.mode !== 'direct') {
      return {
        ok: false,
        applicable: false,
        mode: config.mode,
        message:
          config.mode === 'standalone'
            ? 'Modo standalone: no hay ERP que probar.'
            : 'Modo bridge: la conexión la inicia el Bridge Local; revisa lastSyncAt/lastError.',
      }
    }
    if (!config.directHost || !config.directDatabase || !config.directUsername) {
      return {
        ok: false,
        applicable: true,
        mode: config.mode,
        message: 'Configuración direct incompleta (host, base de datos y usuario requeridos).',
      }
    }
    let password = ''
    if (config.directPasswordCiphertext) {
      try {
        password = this.decryptSecret(config.directPasswordCiphertext)
      } catch (error) {
        return {
          ok: false,
          applicable: true,
          mode: config.mode,
          message: error instanceof Error ? error.message : 'No se pudo descifrar la contraseña.',
        }
      }
    }
    const sql = (await import('mssql')).default
    const pool = new sql.ConnectionPool({
      server: config.directHost,
      port: config.directPort ?? 1433,
      database: config.directDatabase,
      user: config.directUsername,
      password,
      connectionTimeout: timeoutMs,
      requestTimeout: timeoutMs,
      options: {
        encrypt: env.get('SQLSERVER_ENCRYPT') ?? false,
        trustServerCertificate: true,
      },
    } as never)
    try {
      await pool.connect()
      await pool.request().query('SELECT 1 AS ok')
      return {
        ok: true,
        applicable: true,
        mode: config.mode,
        message: 'Conexión SQL Server OK.',
      }
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error)
      return {
        ok: false,
        applicable: true,
        mode: config.mode,
        message: `No se pudo conectar a SQL Server: ${raw.slice(0, 300)}`,
      }
    } finally {
      try {
        await pool.close()
      } catch {}
    }
  }
}

export default new ErpConfigService()
