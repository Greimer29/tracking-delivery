import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { dirname } from 'node:path'

/**
 * Cola persistente del Bridge Local en SQLite (Fase 2).
 * Sustituye la cola JSON (_bridge_queue/failed_invoices.json), frágil
 * ante cortes/reinicios. Idempotente por numero_documento: re-encolar
 * la misma factura actualiza su fila, nunca duplica.
 *
 * Ruta: BRIDGE_QUEUE_DB_PATH o _bridge_queue/bridge_queue.sqlite3
 * (ignorado por git). Si existe la cola JSON legacy se importa una vez
 * y el archivo se renombra a .imported.
 */
export type BridgeQueueRow = {
  numeroDocumento: string
  invoice: Record<string, unknown>
  attemptCount: number
  nextRetryAt: string
  lastError: string | null
  status: 'pending' | 'dead'
}

type Db = {
  prepare: (sql: string) => {
    run: (...args: unknown[]) => unknown
    get: (...args: unknown[]) => unknown
    all: (...args: unknown[]) => unknown[]
  }
  exec: (sql: string) => void
  close: () => void
}

export class BridgeQueueService {
  #dbPath: string
  #legacyJsonPath: string | null
  #db: Db | null = null

  constructor(options: { dbPath?: string; legacyJsonPath?: string | null } = {}) {
    this.#dbPath = options.dbPath ?? process.env.BRIDGE_QUEUE_DB_PATH ?? ''
    this.#legacyJsonPath = options.legacyJsonPath ?? null
  }

  async #open(): Promise<Db> {
    if (this.#db) return this.#db
    let dbPath = this.#dbPath
    let legacyJsonPath = this.#legacyJsonPath
    if (!dbPath) {
      const { default: app } = await import('@adonisjs/core/services/app')
      dbPath = app.makePath('_bridge_queue', 'bridge_queue.sqlite3')
      if (legacyJsonPath === null) {
        legacyJsonPath = app.makePath('_bridge_queue', 'failed_invoices.json')
      }
    }
    mkdirSync(dirname(dbPath), { recursive: true })
    // better-sqlite3 no trae tipos; se usa vía la interfaz Db local.
    const Database = (await import('better-sqlite3' as string)).default
    const db = new Database(dbPath) as unknown as Db
    db.exec(`
      CREATE TABLE IF NOT EXISTS bridge_queue (
        numero_documento TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        attempts INTEGER NOT NULL DEFAULT 0,
        next_retry_at TEXT NOT NULL,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS bridge_meta (
        key TEXT PRIMARY KEY,
        value TEXT
      );
    `)
    this.#db = db
    if (legacyJsonPath) this.#importLegacyJson(legacyJsonPath)
    return db
  }

  #importLegacyJson(path: string) {
    try {
      if (!existsSync(path)) return
      const rows = JSON.parse(readFileSync(path, 'utf8')) as Array<{
        invoice: { numeroDocumento: string }
        attemptCount: number
        nextAttemptAt: string
        lastError: string
      }>
      const now = new Date().toISOString()
      for (const row of rows) {
        if (!row?.invoice?.numeroDocumento) continue
        this.#db!
          .prepare(
            `INSERT OR IGNORE INTO bridge_queue
             (numero_documento, payload, status, attempts, next_retry_at, last_error, created_at, updated_at)
             VALUES (?, ?, 'pending', ?, ?, ?, ?, ?)`
          )
          .run(
            row.invoice.numeroDocumento,
            JSON.stringify(row.invoice),
            row.attemptCount ?? 1,
            row.nextAttemptAt ?? now,
            row.lastError ?? null,
            now,
            now
          )
      }
      renameSync(path, `${path}.imported`)
    } catch {
      // Legacy ilegible: no bloquear el bridge; queda el archivo intacto.
    }
  }

  async enqueue(
    invoice: { numeroDocumento: string } & Record<string, unknown>,
    attemptCount: number,
    nextRetryAt: string,
    lastError: string
  ) {
    const db = await this.#open()
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO bridge_queue
       (numero_documento, payload, status, attempts, next_retry_at, last_error, created_at, updated_at)
       VALUES (?, ?, 'pending', ?, ?, ?, ?, ?)
       ON CONFLICT(numero_documento) DO UPDATE SET
         payload = excluded.payload,
         status = 'pending',
         attempts = excluded.attempts,
         next_retry_at = excluded.next_retry_at,
         last_error = excluded.last_error,
         updated_at = excluded.updated_at`
    ).run(
      invoice.numeroDocumento,
      JSON.stringify(invoice),
      attemptCount,
      nextRetryAt,
      lastError,
      now,
      now
    )
  }

  async due(nowIso = new Date().toISOString()): Promise<BridgeQueueRow[]> {
    const db = await this.#open()
    const rows = db
      .prepare(
        `SELECT * FROM bridge_queue WHERE status = 'pending' AND next_retry_at <= ? ORDER BY next_retry_at ASC`
      )
      .all(nowIso) as Array<Record<string, unknown>>
    return rows.map((r) => this.#map(r))
  }

  async all(): Promise<BridgeQueueRow[]> {
    const db = await this.#open()
    const rows = db
      .prepare(`SELECT * FROM bridge_queue ORDER BY next_retry_at ASC`)
      .all() as Array<Record<string, unknown>>
    return rows.map((r) => this.#map(r))
  }

  async count() {
    return (await this.all()).length
  }

  async markSuccess(numeroDocumento: string) {
    const db = await this.#open()
    db.prepare(`DELETE FROM bridge_queue WHERE numero_documento = ?`).run(numeroDocumento)
  }

  async markFailure(
    numeroDocumento: string,
    attemptCount: number,
    nextRetryAt: string,
    lastError: string,
    dead = false
  ) {
    const db = await this.#open()
    db.prepare(
      `UPDATE bridge_queue SET attempts = ?, next_retry_at = ?, last_error = ?,
       status = ?, updated_at = ? WHERE numero_documento = ?`
    ).run(
      attemptCount,
      nextRetryAt,
      lastError,
      dead ? 'dead' : 'pending',
      new Date().toISOString(),
      numeroDocumento
    )
  }

  async getMeta(key: string): Promise<string | null> {
    const db = await this.#open()
    const row = db.prepare(`SELECT value FROM bridge_meta WHERE key = ?`).get(key) as
      | { value: string }
      | undefined
    return row?.value ?? null
  }

  async setMeta(key: string, value: string) {
    const db = await this.#open()
    db.prepare(
      `INSERT INTO bridge_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(key, value)
  }

  close() {
    try {
      this.#db?.close()
    } catch {}
    this.#db = null
  }

  #map(r: Record<string, unknown>): BridgeQueueRow {
    return {
      numeroDocumento: String(r.numero_documento),
      invoice: JSON.parse(String(r.payload)),
      attemptCount: Number(r.attempts),
      nextRetryAt: String(r.next_retry_at),
      lastError: (r.last_error as string) ?? null,
      status: r.status === 'dead' ? 'dead' : 'pending',
    }
  }
}

export default new BridgeQueueService()
