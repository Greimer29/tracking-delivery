import { BridgeQueueService } from '#services/bridge_queue_service'
import { ErpConfigService } from '#services/erp_config_service'
import { test } from '@japa/runner'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Fase 2: cola SQLite del bridge + cifrado ERP en reposo. */
test.group('Fase 2 · cola SQLite bridge', () => {
  test('encolar, idempotencia, reintento y persistencia al reabrir', async ({ assert }) => {
    const dir = mkdtempSync(join(tmpdir(), 'lobogo-bridge-'))
    const dbPath = join(dir, 'queue.sqlite3')
    try {
      const queue = new BridgeQueueService({ dbPath, legacyJsonPath: null })
      const invoice = { numeroDocumento: 'F-100', montoTotal: 10, items: [] }
      const past = new Date(Date.now() - 1000).toISOString()
      await queue.enqueue(invoice, 1, past, 'red caída')
      // Re-encolar la misma factura no duplica: actualiza la fila.
      await queue.enqueue(invoice, 2, past, 'red caída otra vez')
      assert.equal(await queue.count(), 1)
      const due = await queue.due()
      assert.lengthOf(due, 1)
      assert.equal(due[0].attemptCount, 2)
      assert.equal(due[0].lastError, 'red caída otra vez')

      // Reintento con backoff: deja de estar due.
      const future = new Date(Date.now() + 60_000).toISOString()
      await queue.markFailure('F-100', 3, future, 'sigue caída')
      assert.lengthOf(await queue.due(), 0)
      queue.close()

      // Persistencia: reabrir el archivo conserva la fila.
      const reopened = new BridgeQueueService({ dbPath, legacyJsonPath: null })
      const rows = await reopened.all()
      assert.lengthOf(rows, 1)
      assert.equal(rows[0].attemptCount, 3)
      await reopened.markSuccess('F-100')
      assert.equal(await reopened.count(), 0)
      reopened.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('importa cola JSON legacy una vez', async ({ assert }) => {
    const dir = mkdtempSync(join(tmpdir(), 'lobogo-bridge-legacy-'))
    const dbPath = join(dir, 'queue.sqlite3')
    const legacyPath = join(dir, 'failed_invoices.json')
    try {
      writeFileSync(
        legacyPath,
        JSON.stringify([
          {
            invoice: { numeroDocumento: 'LEG-1', items: [] },
            attemptCount: 2,
            nextAttemptAt: new Date().toISOString(),
            lastError: 'legacy',
          },
        ])
      )
      const queue = new BridgeQueueService({ dbPath, legacyJsonPath: legacyPath })
      const rows = await queue.all()
      assert.lengthOf(rows, 1)
      assert.equal(rows[0].numeroDocumento, 'LEG-1')
      queue.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('cifrado ERP: roundtrip, tampering y fail-closed sin clave', async ({ assert }) => {
    const key = Buffer.alloc(32, 7).toString('base64')
    const service = new ErpConfigService({ encryptionKeyBase64: key })
    const ciphertext = service.encryptSecret('clave-sql-server')
    assert.match(ciphertext, /^v1\./)
    assert.notInclude(ciphertext, 'clave-sql-server')
    assert.equal(service.decryptSecret(ciphertext), 'clave-sql-server')

    const parts = ciphertext.split('.')
    const ct = Buffer.from(parts[2], 'base64url')
    ct[0] = ct[0] ^ 0xff
    parts[2] = ct.toString('base64url')
    assert.throws(() => service.decryptSecret(parts.join('.')))

    const noKey = new ErpConfigService({ encryptionKeyBase64: '' })
    assert.throws(() => noKey.encryptSecret('x'), /ERP_CONFIG_ENCRYPTION_KEY/)
    assert.equal(service.hashBridgeKey('abc').length, 64)
  })
})
