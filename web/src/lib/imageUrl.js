const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0'])

export function resolveSafeImageUrl(rawUrl, fallbackUrl) {
  const fallback = String(fallbackUrl ?? '').trim() || '/vehicle-placeholder.svg'
  const raw = String(rawUrl ?? '').trim()
  if (!raw) return fallback
  if (raw.startsWith('data:image/')) return raw
  if (raw.startsWith('/')) return raw
  try {
    const baseOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost'
    const parsed = new URL(raw, baseOrigin)
    const host = parsed.hostname.toLowerCase()
    if (LOOPBACK_HOSTS.has(host) && parsed.origin !== baseOrigin) {
      return fallback
    }
    return parsed.toString()
  } catch {
    return fallback
  }
}
