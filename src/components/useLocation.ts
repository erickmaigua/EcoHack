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

/** Lee la posición GPS y respalda la última ubicación conocida en almacenamiento local para cálculo offline de distancias. */
export function useLocation(auto = true) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(() => {
    const cached = loadLastKnownLocation()
    return cached ? { lat: cached.lat, lng: cached.lng } : null
  })
  const [source, setSource] = useState<LocationSource>(() =>
    loadLastKnownLocation() ? 'cached' : 'fallback',
  )
  const [loading, setLoading] = useState(false)

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      const cached = loadLastKnownLocation()
      if (cached) {
        setCoords({ lat: cached.lat, lng: cached.lng })
        setSource('cached')
      } else {
        setCoords(FALLBACK_LOCATION)
        setSource('fallback')
      }
      return
    }
    setLoading(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const fresh = { lat: p.coords.latitude, lng: p.coords.longitude }
        saveLastKnownLocation(fresh)
        setCoords(fresh)
        setSource('gps')
        setLoading(false)
      },
      () => {
        const cached = loadLastKnownLocation()
        if (cached) {
          setCoords({ lat: cached.lat, lng: cached.lng })
          setSource('cached')
        } else {
          setCoords((c) => c ?? FALLBACK_LOCATION)
          setSource('fallback')
        }
        setLoading(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 },
    )
  }, [])

  useEffect(() => {
    if (auto) locate()
  }, [auto, locate])

  return {
    coords: coords ?? FALLBACK_LOCATION,
    approx: source !== 'gps',
    source,
    loading,
    locate,
  }
}