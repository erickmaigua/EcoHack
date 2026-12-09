import { useCallback, useEffect, useState } from 'react'
import { FALLBACK_LOCATION } from './labels'

/** Lee la posición una sola vez (ahorra batería). Si falla, usa el centro de la ciudad y lo indica. */
export function useLocation(auto = true) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [approx, setApprox] = useState(false)
  const [loading, setLoading] = useState(false)

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setCoords(FALLBACK_LOCATION)
      setApprox(true)
      return
    }
    setLoading(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({ lat: p.coords.latitude, lng: p.coords.longitude })
        setApprox(false)
        setLoading(false)
      },
      () => {
        setCoords((c) => c ?? FALLBACK_LOCATION)
        setApprox(true)
        setLoading(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 },
    )
  }, [])

  useEffect(() => {
    if (auto) locate()
  }, [auto, locate])

  return { coords: coords ?? FALLBACK_LOCATION, approx: approx || !coords, loading, locate }
}
