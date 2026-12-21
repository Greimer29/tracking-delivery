import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiFetch, getCurrentUser } from '../lib/api'
import { stopDriverLocationTracking } from '../lib/driverLocationTracking.js'

const DriverShiftContext = createContext(null)

export function DriverShiftProvider({ children }) {
  const user = getCurrentUser()
  const isDriver = user?.role === 'driver'

  const [shift, setShift] = useState(null)
  const [loading, setLoading] = useState(!!isDriver)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!isDriver) {
      setShift(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/v1/fleet/shifts/current')
      setShift(res?.shift ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el turno')
      setShift(null)
    } finally {
      setLoading(false)
    }
  }, [isDriver])

  useEffect(() => {
    refresh()
  }, [refresh])

  const startShift = useCallback(async (vehicleId) => {
    const res = await apiFetch('/api/v1/fleet/shifts/start', {
      method: 'POST',
      body: JSON.stringify({ vehicleId }),
    })
    setShift(res?.shift ?? null)
    return res
  }, [])

  const endShift = useCallback(async () => {
    await stopDriverLocationTracking()
    await apiFetch('/api/v1/fleet/shifts/end', { method: 'POST' })
    setShift(null)
  }, [])

  const value = useMemo(
    () => ({
      isDriver,
      shift,
      loading,
      error,
      refresh,
      startShift,
      endShift,
      /** Repartidor sin turno abierto (tras cargar API). */
      needsShiftChoice: isDriver && !loading && !shift,
    }),
    [isDriver, shift, loading, error, refresh, startShift, endShift]
  )

  return <DriverShiftContext.Provider value={value}>{children}</DriverShiftContext.Provider>
}

export function useDriverShift() {
  const ctx = useContext(DriverShiftContext)
  if (!ctx) {
    throw new Error('useDriverShift debe usarse dentro de DriverShiftProvider')
  }
  return ctx
}
