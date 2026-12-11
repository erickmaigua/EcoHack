import { useCallback, useEffect, useState } from 'react'
import { FALLBACK_LOCATION } from './labels'

export type LocationSource = 'gps' | 'cached' | 'fallback'

interface StoredLocation {
  lat: number
  lng: number
  savedAt: string
}

const STORAGE_KEY = 'ecohack_last_location_v1'

function getStorage(): Storage | null {
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? globalThis.localStorage
      : null
  } catch {
    return null
  }
}

export function saveLastKnownLocation(coords: { lat: number; lng: number }): void {
  try {
    const storage = getStorage()
    if (!storage) return
    const payload: StoredLocation = {
      lat: coords.lat,
      lng: coords.lng,
      savedAt: new Date().toISOString(),
    }
    storage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}

export function loadLastKnownLocation(): StoredLocation | null {
  try {
    const storage = getStorage()
    if (!storage) return null
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredLocation>
    if (
      typeof parsed.lat === 'number' &&
      Number.isFinite(parsed.lat) &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lng) &&
      parsed.lat >= -90 &&
      parsed.lat <= 90 &&
      parsed.lng >= -180 &&
      parsed.lng <= 180
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      }
    }
    return null
  } catch {
    return null
  }
}

function formatGeolocationError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Permiso de ubicación denegado. Actívalo en el navegador o teléfono.'
    case err.POSITION_UNAVAILABLE:
      return 'No se pudo determinar tu posición GPS. Revisa que la ubicación esté encendida.'
    case err.TIMEOUT:
      return 'El GPS tardó demasiado en responder. Intenta de nuevo.'
    default:
      return 'No se pudo obtener tu ubicación actual.'
  }
}

/** Lee la posición GPS real del dispositivo y respalda la última ubicación conocida en almacenamiento local. */
export function useLocation(auto = true) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(() => {
    const cached = loadLastKnownLocation()
    return cached ? { lat: cached.lat, lng: cached.lng } : null
  })
  const [source, setSource] = useState<LocationSource>(() =>
    loadLastKnownLocation() ? 'cached' : 'fallback',
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const locate = useCallback(() => {
    setAttempt((n) => n + 1)

    if (!('geolocation' in navigator)) {
      setError('Este navegador o dispositivo no soporta geolocalización GPS.')
      const cached = loadLastKnownLocation()
      if (cached) {
        setCoords({ lat: cached.lat, lng: cached.lng })
        setSource('cached')
      } else {
        setCoords(null)
        setSource('fallback')
      }
      return
    }

    setLoading(true)
    setError(null)

    const onSuccess = (p: GeolocationPosition) => {
      const fresh = { lat: p.coords.latitude, lng: p.coords.longitude }
      saveLastKnownLocation(fresh)
      setCoords(fresh)
      setSource('gps')
      setError(null)
      setLoading(false)
    }

    const onFinalError = (err: GeolocationPositionError) => {
      setError(formatGeolocationError(err))
      const cached = loadLastKnownLocation()
      if (cached) {
        setCoords({ lat: cached.lat, lng: cached.lng })
        setSource('cached')
      } else {
        setCoords(null)
        setSource('fallback')
      }
      setLoading(false)
    }

    // Intenta primero con alta precisión (GPS real, sin caché vieja) y si falla hace respaldo rápido
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          onFinalError(err)
          return
        }
        navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 30000,
        })
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    )
  }, [])

  useEffect(() => {
    if (auto) locate()
  }, [auto, locate])

  return {
    /** Coordenadas reales del GPS o última conocida; es null si todavía no hay ubicación real. */
    deviceCoords: coords,
    /** Coordenadas con respaldo de ciudad para calcular distancias cuando aún no hay GPS. */
    coords: coords ?? FALLBACK_LOCATION,
    approx: source !== 'gps',
    source,
    loading,
    error,
    attempt,
    locate,
  }
}