import { recordServerTime } from './serverTime.js'

const TOKEN_KEY = 'tracking_access_token'
const USER_KEY = 'tracking_user'

/**
 * Base del API.
 * - Cadena vacía / sin definir en desarrollo: mismo origen que Vite → `fetch('/api/...')` y el proxy
 *   de Vite reenvía a Adonis (ver `vite.config.js`).
 * - URL absoluta: el navegador llama directo (útil si el API está en otro host/puerto sin proxy).
 * - Producción sin definir: rutas relativas `/api/...` (p. ej. Nginx del mismo dominio).
 */
export function getApiBase() {
  const raw = import.meta.env.VITE_API_BASE_URL
  if (raw === '') {
    return ''
  }
  if (raw === undefined || raw === null) {
    return ''
  }
  return String(raw).replace(/\/$/, '')
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function getCurrentUser() {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function setCurrentUser(user) {
  if (!user) {
    localStorage.removeItem(USER_KEY)
    return
  }
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function setSession(token, user) {
  setToken(token)
  setCurrentUser(user)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

const API_UNAVAILABLE_MSG =
  'La API no responde en el destino del proxy (ECONNREFUSED). Arranca Adonis (puerto por defecto 3333): desde la raíz del repo `npm run dev` (API + web) o `npm run dev:api`. Si solo corres Vite dentro de `web/`, levanta la API aparte. Si Adonis usa otro puerto, en `web/.env` define `VITE_PROXY_TARGET=http://127.0.0.1:TU_PUERTO` y reinicia Vite.'

function shouldLogApiCalls() {
  const raw = import.meta.env.VITE_API_LOGS
  if (raw == null) return true
  const v = String(raw).trim().toLowerCase()
  if (v === '' || v === '1' || v === 'true' || v === 'yes' || v === 'on') return true
  if (v === '0' || v === 'false' || v === 'no' || v === 'off') return false
  return true
}

function logApiSuccess({ method, url, status, elapsedMs }) {
  if (!shouldLogApiCalls()) return
  console.info(`[api][ok] ${method} ${url} -> ${status} (${elapsedMs}ms)`)
}

function logApiError({ method, url, status, elapsedMs, message }) {
  if (!shouldLogApiCalls()) return
  const statusText = status == null ? 'network' : String(status)
  console.error(`[api][error] ${method} ${url} -> ${statusText} (${elapsedMs}ms) | ${message}`)
}

function isConnectionRefusedSnippet(s) {
  return String(s || '').toLowerCase().includes('econnrefused')
}

/** Mensaje claro cuando fetch falla antes de HTTP (API caída, CORS, URL incorrecta, preview sin proxy, etc.). */
function mapNetworkError(err) {
  if (!(err instanceof TypeError) && !(err instanceof Error)) {
    return null
  }
  const m = String(err.message || '').toLowerCase()
  if (isConnectionRefusedSnippet(m)) {
    return API_UNAVAILABLE_MSG
  }
  if (
    m.includes('failed to fetch') ||
    m.includes('load failed') ||
    m.includes('networkerror') ||
    m.includes('network request failed') ||
    m.includes('error de red') ||
    m.includes('la conexión de red') ||
    m.includes('internet disconnected')
  ) {
    return 'No se pudo conectar con el servidor. Comprueba que la API esté en marcha y la URL base (VITE_API_BASE_URL / proxy de Vite).'
  }
  return null
}

/**
 * @param {string} path - path starting with /api/...
 * @param {RequestInit} [options]
 */
export async function apiFetch(path, options = {}) {
  const base = getApiBase()
  const pathPart = path.startsWith('/') ? path : `/${path}`
  const url = base === '' ? pathPart : `${base}${pathPart}`
  const method = String(options.method || 'GET').toUpperCase()
  const startedAt = Date.now()
  const token = getToken()
  const headers = new Headers(options.headers)

  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json')
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  let res
  try {
    res = await fetch(url, { ...options, headers })
  } catch (err) {
    const mapped = mapNetworkError(err)
    const outErr = mapped ? new Error(mapped) : err
    const message =
      outErr instanceof Error ? outErr.message : typeof outErr === 'string' ? outErr : 'Error de red'
    logApiError({
      method,
      url,
      status: null,
      elapsedMs: Date.now() - startedAt,
      message,
    })
    throw outErr
  }

  if (res.status === 204) {
    return null
  }

  const text = await res.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!res.ok) {
    const msg =
      typeof data === 'object' && data !== null && 'message' in data
        ? String(data.message)
        : typeof data === 'string'
          ? data
          : res.statusText
    logApiError({
      method,
      url,
      status: res.status,
      elapsedMs: Date.now() - startedAt,
      message: msg || `HTTP ${res.status}`,
    })
    if (isConnectionRefusedSnippet(text) || isConnectionRefusedSnippet(msg)) {
      throw new Error(API_UNAVAILABLE_MSG)
    }
    throw new Error(msg || `HTTP ${res.status}`)
  }

  if (data && typeof data === 'object' && data !== null && 'serverTime' in data && data.serverTime) {
    recordServerTime(String(data.serverTime))
  }

  logApiSuccess({
    method,
    url,
    status: res.status,
    elapsedMs: Date.now() - startedAt,
  })

  return data
}

/**
 * Respuestas de `ctx.serialize()` en Adonis: `{ data: { ... } }`.
 * Devuelve el objeto interno (p. ej. `{ user, token }` en login).
 */
export function unwrapSerializedBody(json) {
  if (json && typeof json === 'object' && 'data' in json && json.data != null) {
    return json.data
  }
  return json
}
