/** Mismo nombre en todas las pestañas del origen (mismo host). */
const CHANNEL_NAME = 'tracking-delivery-orders-v1'

let postChannel = null

function getPostChannel() {
  if (typeof BroadcastChannel === 'undefined') return null
  if (!postChannel) {
    postChannel = new BroadcastChannel(CHANNEL_NAME)
  }
  return postChannel
}

/**
 * Notifica a otras pestañas del mismo sitio que cambió la reacción de un pedido.
 * @param {{ numeroDocumento: string, adminReaction: string|null, adminFeedbackAt: string|null }} payload
 */
export function broadcastTransportReaction(payload) {
  try {
    getPostChannel()?.postMessage({ type: 'transportReaction', payload })
  } catch {
    /* ignore */
  }
}

/**
 * @param {(msg: { type: string, payload: unknown }) => void} handler
 * @returns {() => void}
 */
export function subscribeOrdersLiveSync(handler) {
  if (typeof BroadcastChannel === 'undefined') {
    return () => {}
  }
  const bc = new BroadcastChannel(CHANNEL_NAME)
  const onMessage = (ev) => {
    const d = ev?.data
    if (!d || typeof d !== 'object') return
    handler(d)
  }
  bc.addEventListener('message', onMessage)
  return () => {
    bc.removeEventListener('message', onMessage)
    bc.close()
  }
}
