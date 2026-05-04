import { useEffect, useRef, useState } from 'react'
import { getGoogleMapsApiKey, loadGoogleMapsApi } from '../lib/googleMapsLoader.js'
import './WarehouseMapPicker.css'

/** Caracas — referencia por defecto para LoboGold (VE). */
const DEFAULT_CENTER = { lat: 10.4806, lng: -66.9036 }

/**
 * @param {{
 *   latitude: string | number | null | undefined
 *   longitude: string | number | null | undefined
 *   onChange: (next: { latitude: number, longitude: number }) => void
 * }} props
 */
export default function WarehouseMapPicker({ latitude, longitude, onChange }) {
  const elRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState('')

  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    let cancelled = false
    setLoadError('')
    const apiKey = getGoogleMapsApiKey()
    loadGoogleMapsApi(apiKey)
      .then((google) => {
        if (cancelled || !elRef.current) return
        const hasPoint = isFiniteCoordPair(latitude, longitude)
        const center = hasPoint
          ? { lat: Number(latitude), lng: Number(longitude) }
          : DEFAULT_CENTER

        const map = new google.maps.Map(elRef.current, {
          center,
          zoom: hasPoint ? 15 : 12,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        })
        mapRef.current = map

        const marker = new google.maps.Marker({
          map,
          position: center,
          draggable: true,
        })
        markerRef.current = marker

        const emit = (lat, lng) => {
          onChangeRef.current?.({ latitude: lat, longitude: lng })
        }

        marker.addListener('dragend', () => {
          const pos = marker.getPosition()
          if (!pos) return
          emit(pos.lat(), pos.lng())
        })

        map.addListener('click', (ev) => {
          const latLng = ev.latLng
          if (!latLng) return
          marker.setPosition(latLng)
          emit(latLng.lat(), latLng.lng())
        })

        setReady(true)
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'No se pudo cargar el mapa.')
        }
      })

    return () => {
      cancelled = true
      mapRef.current = null
      markerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- init solo al montar (coords iniciales leídas en el primer render)
  }, [])

  useEffect(() => {
    if (!ready || !mapRef.current || !markerRef.current) return
    if (!isFiniteCoordPair(latitude, longitude)) return
    const lat = Number(latitude)
    const lng = Number(longitude)
    const pos = { lat, lng }
    markerRef.current.setPosition(pos)
    mapRef.current.panTo(pos)
    mapRef.current.setZoom(15)
  }, [latitude, longitude, ready])

  return (
    <div className="warehouse-map-picker">
      {loadError ? <p className="warehouse-map-picker__error">{loadError}</p> : null}
      <div ref={elRef} className="warehouse-map-picker__canvas" role="presentation" />
      <p className="warehouse-map-picker__hint">Arrastra el pin o haz clic en el mapa para fijar la ubicación.</p>
    </div>
  )
}

function isFiniteCoordPair(lat, lng) {
  if (lat === '' || lng === '') return false
  if (lat == null || lng == null) return false
  const a = Number(lat)
  const b = Number(lng)
  return Number.isFinite(a) && Number.isFinite(b)
}
