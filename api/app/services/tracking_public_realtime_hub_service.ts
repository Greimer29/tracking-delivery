import trackingRealtimeMetricsService from '#services/tracking_realtime_metrics_service'
import { shouldAcceptRealtimeEventOrder, toEventMillis } from '#services/tracking_realtime_ordering'
import env from '#start/env'
import { Secret } from '@adonisjs/core/helpers'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import type { Socket } from 'node:net'
import { WebSocketServer, type RawData, type WebSocket } from 'ws'

/**
 * Hub WebSocket de tracking (Fase 1: cerrado por defecto).
 *
 * Suscripción válida, una de dos vías:
 *  - Cliente público: { type: 'subscribe', token: '<token cifrado>' }
 *    o handshake /ws/public-tracking?token=<token cifrado>.
 *    Se valida contra tracking_public_tokens (hash, expiración,
 *    revocación, gracia tras entrega) y solo recibe eventos de ese pedido,
 *    con payload saneado (sin ids internos ni metadata).
 *  - Panel interno: { type: 'subscribe', accessToken: '<oat_...>',
 *    numeroDocumento } con access token de usuario aprobado.
 *    Recibe el payload completo, solo de ese pedido.
 *
 * Sin suscripción válida no se recibe ningún evento (antes los clientes
 * sin suscribir recibían el broadcast de todos los pedidos).
 */

type SocketCtx = {
  ws: WebSocket
  subscribedDoc: string | null
  kind: 'public' | 'internal' | null
  isAlive: boolean
}

function parseDoc(value: unknown) {
  return String(value ?? '').trim()
}

/** Payload seguro para clientes públicos: ubicación + estado, nada interno. */
function sanitizeForPublic(payload: Record<string, unknown>) {
  const location = (payload.location ?? null) as Record<string, unknown> | null
  const order = (payload.order ?? null) as Record<string, unknown> | null
  return {
    emittedAt: payload.emittedAt ?? null,
    status: order?.status ?? null,
    location: location
      ? {
          latitude: location.latitude ?? null,
          longitude: location.longitude ?? null,
          accuracyMeters: location.accuracyMeters ?? null,
          speedMps: location.speedMps ?? null,
          recordedAt: location.recordedAt ?? null,
        }
      : null,
  }
}

class TrackingPublicRealtimeHubService {
  #server: WebSocketServer | null = null
  #clients = new Set<SocketCtx>()
  #started = false
  #lastEmittedAtByDoc = new Map<string, number>()
  #lastEventIdByDoc = new Map<string, string>()
  #upgradeHandlerAttached = false

  start(nodeServer?: {
    on: (event: 'upgrade', listener: (req: IncomingMessage, socket: Socket, head: Buffer) => void) => void
  }) {
    if (this.#started) return
    this.#started = true

    if (nodeServer) {
      this.#server = new WebSocketServer({
        noServer: true,
      })
      if (!this.#upgradeHandlerAttached) {
        nodeServer.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
          try {
            const host = request.headers.host ?? 'localhost'
            const url = new URL(request.url ?? '/', `http://${host}`)
            if (url.pathname !== '/ws/public-tracking') {
              return
            }
            this.#server?.handleUpgrade(request, socket, head, (ws) => {
              this.#server?.emit('connection', ws, request)
            })
          } catch {
            try {
              socket.destroy()
            } catch {}
          }
        })
        this.#upgradeHandlerAttached = true
      }
      console.log('[public-ws] attached to HTTP server path /ws/public-tracking')
    } else {
      const port = env.get('PORT') + 1
      this.#server = new WebSocketServer({
        port,
        host: '0.0.0.0',
        path: '/ws/public-tracking',
      })
      console.log(`[public-ws] listening on ${port}`)
    }

    this.#server.on('connection', (ws: WebSocket, request?: IncomingMessage) =>
      this.#onConnection(ws, request)
    )
    this.#server.on('error', (error: Error) => {
      // Mantener el API vivo aunque el puerto WS falle (p. ej. ya ocupado).
      console.error('[public-ws] error', error?.message ?? error)
    })
    setInterval(() => this.#heartbeat(), 25_000).unref?.()
  }

  async #subscribePublic(ctx: SocketCtx, token: string) {
    // Dinámico: este hub se importa en app.booting (bin/server.ts) y una
    // cadena estática hacia modelos/servicios deja singletons de Adonis
    // (hash/db) sin resolver.
    const { default: publicTokenService } = await import('#services/public_token_service')
    const { order } = await publicTokenService.verify(token)
    ctx.subscribedDoc = order.numeroDocumento
    ctx.kind = 'public'
    ctx.ws.send(
      JSON.stringify({
        type: 'subscribed',
        status: order.status,
        ts: new Date().toISOString(),
      })
    )
  }

  async #subscribeInternal(ctx: SocketCtx, accessToken: string, numeroDocumento: string) {
    // Import dinámico: cargar el modelo User durante el boot deja el
    // singleton `hash` sin resolver y rompe verifyCredentials.
    const { default: User } = await import('#models/user')
    const verified = await User.accessTokens.verify(new Secret(accessToken))
    if (!verified || verified.isExpired()) {
      throw new Error('access token inválido')
    }
    const user = await User.find(verified.tokenableId)
    if (!user || !user.isApproved) {
      throw new Error('usuario no aprobado')
    }
    const doc = parseDoc(numeroDocumento)
    if (!doc) {
      throw new Error('numeroDocumento requerido')
    }
    ctx.subscribedDoc = doc
    ctx.kind = 'internal'
    ctx.ws.send(
      JSON.stringify({
        type: 'subscribed',
        numeroDocumento: doc,
        ts: new Date().toISOString(),
      })
    )
  }

  #reject(ctx: SocketCtx) {
    trackingRealtimeMetricsService.markWsPayloadError()
    try {
      ctx.ws.send(
        JSON.stringify({ type: 'error', message: 'Suscripción no autorizada' })
      )
      ctx.ws.close(4401, 'unauthorized')
    } catch {}
  }

  #onConnection(ws: WebSocket, request?: IncomingMessage) {
    const ctx: SocketCtx = { ws, subscribedDoc: null, kind: null, isAlive: true }
    trackingRealtimeMetricsService.markWsConnection()
    this.#clients.add(ctx)
    ws.on('pong', () => {
      ctx.isAlive = true
    })

    // Handshake con ?token=<token público>: suscribe o cierra.
    try {
      const host = request?.headers.host ?? 'localhost'
      const url = new URL(request?.url ?? '/', `http://${host}`)
      const handshakeToken = url.searchParams.get('token')
      if (handshakeToken) {
        this.#subscribePublic(ctx, handshakeToken).catch(() => this.#reject(ctx))
      }
    } catch {}

    ws.on('message', (raw: RawData) => {
      void (async () => {
        try {
          const payload = JSON.parse(String(raw))
          if (payload?.type === 'subscribe') {
            if (typeof payload.token === 'string' && payload.token) {
              await this.#subscribePublic(ctx, payload.token)
              return
            }
            if (typeof payload.accessToken === 'string' && payload.accessToken) {
              await this.#subscribeInternal(ctx, payload.accessToken, payload.numeroDocumento)
              return
            }
            this.#reject(ctx)
            return
          }
          if (payload?.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', ts: new Date().toISOString() }))
          }
        } catch {
          this.#reject(ctx)
        }
      })()
    })

    ws.on('close', () => {
      this.#clients.delete(ctx)
    })
  }

  #heartbeat() {
    for (const client of this.#clients) {
      if (client.ws.readyState !== client.ws.OPEN) {
        this.#clients.delete(client)
        continue
      }
      if (!client.isAlive) {
        try {
          client.ws.terminate()
        } finally {
          this.#clients.delete(client)
        }
        continue
      }
      client.isAlive = false
      client.ws.ping()
    }
  }

  #shouldSkipOutOfOrder(doc: string, payload: Record<string, unknown>) {
    const incomingEventMs = toEventMillis(payload?.emittedAt ?? payload?.receivedAt)
    const incomingEventId = String(payload?.eventId ?? '')
    const previousEventMs = this.#lastEmittedAtByDoc.get(doc) ?? 0
    const previousEventId = this.#lastEventIdByDoc.get(doc) ?? ''
    const accepted = shouldAcceptRealtimeEventOrder({
      previousEventMs,
      incomingEventMs,
      previousEventId,
      incomingEventId,
    })
    if (!accepted) {
      trackingRealtimeMetricsService.markEventDroppedOutOfOrder()
      return true
    }
    if (incomingEventMs > 0) this.#lastEmittedAtByDoc.set(doc, incomingEventMs)
    if (incomingEventId) this.#lastEventIdByDoc.set(doc, incomingEventId)
    return false
  }

  publishOrderUpdate(numeroDocumento: string, payload: Record<string, unknown>) {
    const doc = parseDoc(numeroDocumento)
    if (!doc) return
    if (this.#shouldSkipOutOfOrder(doc, payload)) return
    trackingRealtimeMetricsService.markEventPublished()
    const emittedMs = toEventMillis(payload?.emittedAt)
    if (emittedMs > 0) {
      trackingRealtimeMetricsService.setLastEventLatencyMs(Math.max(0, Date.now() - emittedMs))
    }
    const internalMsg = JSON.stringify({
      type: 'order_update',
      numeroDocumento: doc,
      payload,
    })
    const publicMsg = JSON.stringify({
      type: 'order_update',
      payload: sanitizeForPublic(payload),
    })
    for (const client of this.#clients) {
      // Aislamiento estricto: solo suscriptores de ESTE pedido.
      if (!client.subscribedDoc || client.subscribedDoc !== doc) continue
      if (client.ws.readyState === client.ws.OPEN) {
        client.ws.send(client.kind === 'public' ? publicMsg : internalMsg)
      }
    }
  }

  /** Cierra servidor y clientes (tests / apagado limpio). */
  stop() {
    for (const client of this.#clients) {
      try { client.ws.terminate() } catch {}
    }
    this.#clients.clear()
    this.#server?.close()
    this.#server = null
    this.#started = false
  }

  /** Solo para tests: clientes conectados actualmente. */
  get clientCount() {
    return this.#clients.size
  }
}

export default new TrackingPublicRealtimeHubService()
