import axios, { AxiosError } from 'axios'

const rawBase = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
export const apiBase = rawBase.endsWith('/api/v1') ? rawBase.slice(0, -7) : rawBase

export const TOKEN_KEY = 'tracking_access_token'
export const USER_KEY = 'tracking_user'

export const api = axios.create({ baseURL: `${apiBase}/api/v1`, timeout: 30000 })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

api.interceptors.response.use(
  (r) => r,
  (error: AxiosError) => {
    if (error.response?.status === 401 && onUnauthorized) onUnauthorized()
    return Promise.reject(error)
  },
)

export function apiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string; errors?: { message: string }[] }
      | undefined
    if (data?.errors?.length) return data.errors.map((e) => e.message).join(' · ')
    if (data?.message) return data.message
    if (!error.response) return 'No se pudo conectar con la API. Revisa que esté en marcha.'
    return `Error ${error.response.status}`
  }
  return error instanceof Error ? error.message : 'Error inesperado'
}

export function apiStatus(error: unknown): number | null {
  return axios.isAxiosError(error) ? (error.response?.status ?? null) : null
}

export function trackingWsUrl(): string {
  const explicit = import.meta.env.VITE_PUBLIC_TRACKING_WS_URL
  if (explicit) return explicit
  if (apiBase) {
    const u = new URL(apiBase)
    u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${u.origin}/ws/public-tracking`
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}/ws/public-tracking`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    ta.remove()
    return ok
  }
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })
}

export function fmtNum(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return Number(value).toLocaleString('es-VE', { maximumFractionDigits: digits, minimumFractionDigits: 0 })
}

export function fmtCurrency(value: number | null | undefined, symbol = '$'): string {
  if (value == null || Number.isNaN(Number(value))) return '—'
  const n = Number(value)
  const sign = n < 0 ? '-' : ''
  const formatted = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${sign}${symbol}${formatted}`
}

export function fmtPct(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return `${Number(value).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  })}%`
}
