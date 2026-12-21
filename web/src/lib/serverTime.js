/**
 * Offset entre el reloj del navegador y el servidor: `getSyncedNowMs() ≈ tiempo del servidor en ms`.
 * Se actualiza con `recordServerTime` al recibir `serverTime` (ISO) en respuestas del API.
 */
let offsetMs = 0

export function recordServerTime(iso) {
  if (typeof iso !== 'string' || !iso.trim()) return
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return
  offsetMs = t - Date.now()
}

/**
 * "Ahora" alineado con el servidor; usar para cronómetros y tiempos relativos comunes a todos los clientes.
 */
export function getSyncedNowMs() {
  return Date.now() + offsetMs
}
