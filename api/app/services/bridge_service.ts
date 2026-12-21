import bridgeQueueService from '#services/bridge_queue_service'
import type { PedidoCompuesto } from '#services/sadev_service'
import saDevService from '#services/sadev_service'
import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const BRIDGE_DIR = app.makePath('_bridge_queue')
const LOG_PATH = app.makePath('storage', 'logs', 'bridge.log')

class BridgeService {
  private async ensureBridgeDirs() {
    await mkdir(BRIDGE_DIR, { recursive: true })
    await mkdir(app.makePath('storage', 'logs'), { recursive: true })
  }

  private async writeLog(message: string) {
    await this.ensureBridgeDirs()
    const line = `[${DateTime.now().toISO()}] ${message}\n`
    let current = ''
    try {
      current = await readFile(LOG_PATH, 'utf8')
    } catch {}
    await writeFile(LOG_PATH, current + line, 'utf8')
  }



  private maxRetries() {
    const value = env.get('BRIDGE_MAX_RETRIES')
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return Math.min(10, Math.max(1, Math.trunc(value)))
    }
    return 5
  }

  private pullLimit() {
    const value = env.get('BRIDGE_PULL_LIMIT')
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return Math.min(500, Math.max(1, Math.trunc(value)))
    }
    return 100
  }

  private railwayBaseUrl() {
    return env.get('BRIDGE_RAILWAY_BASE_URL')?.trim() || ''
  }

  private railwayApiKey() {
    return env.get('BRIDGE_RAILWAY_API_KEY')?.trim() || ''
  }





  private backoffSeconds(attemptCount: number) {
    // 1s, 2s, 4s, 8s, 16s, 32s
    return Math.min(32, 2 ** Math.max(0, attemptCount - 1))
  }

  async fetchPendingInvoicesFromSqlServer(): Promise<PedidoCompuesto[]> {
    const lastSuccessfulSyncAt = await bridgeQueueService.getMeta('lastSuccessfulSyncAt')
    await this.writeLog(
      `fetchPendingInvoicesFromSqlServer start lastSuccessfulSyncAt=${lastSuccessfulSyncAt ?? 'null'}`
    )

    const rows = await saDevService.listPedidosCompuestos({
      limit: this.pullLimit(),
      corporateStatuses: [0],
      excludeDeliveredCorporateRows: true,
      excludeHandoffCorporateRows: true,
    })

    await this.writeLog(`fetchPendingInvoicesFromSqlServer ok rows=${rows.length}`)
    return rows
  }

  async pushToRailway(invoice: PedidoCompuesto) {
    const baseUrl = this.railwayBaseUrl()
    if (!baseUrl) {
      throw new Error('BRIDGE_RAILWAY_BASE_URL no configurada')
    }

    const apiKey = this.railwayApiKey()
    if (!apiKey) {
      throw new Error('BRIDGE_RAILWAY_API_KEY no configurada')
    }

    const target = `${baseUrl.replace(/\/+$/, '')}/api/v1/internal/orders/from-corporate`
    const response = await fetch(target, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-bridge-api-key': apiKey,
      },
      body: JSON.stringify({ invoice }),
    })

    if (!response.ok) {
      const body = await response.text()
      throw new Error(`HTTP ${response.status} ${response.statusText}: ${body}`)
    }

    let payload: Record<string, unknown> | null = null
    try {
      payload = (await response.json()) as Record<string, unknown>
    } catch {}

    await this.writeLog(
      `pushToRailway ok numeroDocumento=${invoice.numeroDocumento} synced=${String(
        payload?.synced ?? 'n/a'
      )} unchanged=${String(payload?.unchanged ?? 'n/a')}`
    )
  }

  private async markSadevAsSynced(invoice: PedidoCompuesto) {
    const syncedStatus = saDevService.handoffSyncedStatusValue()
    const affected = await saDevService.updateSaDevStatus(invoice.numeroDocumento, syncedStatus)
    if (affected <= 0) {
      throw new Error(
        `SADEV no actualizado para NumeroD=${invoice.numeroDocumento} (rowsAffected=${affected})`
      )
    }
    await this.writeLog(
      `markSadevAsSynced ok numeroDocumento=${invoice.numeroDocumento} status=${syncedStatus} rows=${affected}`
    )
  }

  private async pushAndMarkSynced(invoice: PedidoCompuesto) {
    await this.pushToRailway(invoice)
    await this.markSadevAsSynced(invoice)
  }


  async handleRetry(invoice: PedidoCompuesto, error: unknown, attemptCount = 1) {
    const message = error instanceof Error ? error.message : String(error)
    const nextAttemptAt = DateTime.now().plus({ seconds: this.backoffSeconds(attemptCount) }).toISO()!

    await bridgeQueueService.enqueue(
      invoice as unknown as { numeroDocumento: string } & Record<string, unknown>,
      attemptCount,
      nextAttemptAt,
      message
    )

    await this.writeLog(
      `handleRetry queued numeroDocumento=${invoice.numeroDocumento} attempts=${attemptCount} nextAttemptAt=${nextAttemptAt} error=${message}`
    )
  }

  private async processQueue() {
    const maxRetries = this.maxRetries()
    const due = await bridgeQueueService.due()
    for (const row of due) {
      const invoice = row.invoice as unknown as PedidoCompuesto
      if (row.attemptCount > maxRetries) {
        await bridgeQueueService.markFailure(
          row.numeroDocumento,
          row.attemptCount,
          row.nextRetryAt,
          row.lastError ?? 'max_retries',
          true
        )
        await this.writeLog(
          `processQueue dead numeroDocumento=${row.numeroDocumento} attempts=${row.attemptCount} reason=max_retries`
        )
        continue
      }
      try {
        await this.pushAndMarkSynced(invoice)
        await bridgeQueueService.markSuccess(row.numeroDocumento)
      } catch (error) {
        const nextAttempt = row.attemptCount + 1
        const message = error instanceof Error ? error.message : String(error)
        const dead = nextAttempt > maxRetries
        const nextRetryAt = DateTime.now().plus({ seconds: this.backoffSeconds(nextAttempt) }).toISO()!
        await bridgeQueueService.markFailure(
          row.numeroDocumento,
          nextAttempt,
          nextRetryAt,
          message,
          dead
        )
        await this.writeLog(
          `processQueue ${dead ? 'exhausted' : 'retry'} numeroDocumento=${row.numeroDocumento} attempts=${nextAttempt} nextAttemptAt=${nextRetryAt}`
        )
      }
    }
  }

  async runCycle() {
    await this.processQueue()
    const invoices = await this.fetchPendingInvoicesFromSqlServer()
    let sent = 0
    for (const invoice of invoices) {
      try {
        await this.pushAndMarkSynced(invoice)
        sent++
      } catch (error) {
        await this.handleRetry(invoice, error, 1)
      }
    }

    await bridgeQueueService.setMeta('lastSuccessfulSyncAt', DateTime.now().toISO()!)
    await this.writeLog(`runCycle complete sent=${sent} fetched=${invoices.length}`)

    return {
      fetched: invoices.length,
      sent,
    }
  }

  intervalSeconds() {
    const value = env.get('BRIDGE_INTERVAL_SECONDS')
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return Math.max(5, Math.min(300, Math.trunc(value)))
    }
    return 30
  }
}

export default new BridgeService()
