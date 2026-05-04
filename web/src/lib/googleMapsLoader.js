/**
 * Carga perezosa de Google Maps JS API (misma estrategia que OrderLiveMapPage).
 * Compartido por páginas de mapa y componentes (p. ej. selección de depósito).
 */
export function getGoogleMapsApiKey() {
  return String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim()
}

export function loadGoogleMapsApi(apiKey) {
  if (!apiKey) {
    return Promise.reject(
      new Error(
        'Falta VITE_GOOGLE_MAPS_API_KEY. En local: web/.env y reinicia Vite. En Docker: reconstruye la imagen web tras guardar web/.env (o usa build-arg / .env en la raíz del compose).'
      )
    )
  }
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Maps solo está disponible en el navegador.'))
  }
  if (window.google?.maps) return Promise.resolve(window.google)
  if (window.__googleMapsLoadPromise) return window.__googleMapsLoadPromise

  window.__googleMapsLoadPromise = new Promise((resolve, reject) => {
    const callbackName = '__trackingGoogleMapsReady'
    window[callbackName] = () => {
      resolve(window.google)
      delete window[callbackName]
    }

    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&loading=async&callback=${callbackName}`
    script.async = true
    script.defer = true
    script.onerror = () => {
      reject(new Error('No se pudo cargar Google Maps JS API'))
      delete window[callbackName]
    }
    document.head.appendChild(script)
  })

  return window.__googleMapsLoadPromise
}
