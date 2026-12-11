import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useOfflineStatus } from '../hooks/useOfflineStatus'

export type ApagonMode = 'auto' | 'on' | 'off'

interface Ctx {
  mode: ApagonMode
  setMode: (m: ApagonMode) => void
  active: boolean
}

const ApagonCtx = createContext<Ctx>({ mode: 'auto', setMode: () => {}, active: false })
const KEY = 'minga-apagon'

type BatteryLike = { level: number; charging: boolean; addEventListener: (t: string, f: () => void) => void; removeEventListener: (t: string, f: () => void) => void }

/** Modo apagón: se activa solo sin red y con batería bajo 30 %, o a mano desde el perfil. */
export function ApagonProvider({ children }: { children: ReactNode }) {
  const { isOnline } = useOfflineStatus()
  const [mode, setModeState] = useState<ApagonMode>(() => {
    try {
      return (localStorage.getItem(KEY) as ApagonMode) || 'auto'
    } catch {
      return 'auto'
    }
  })
  const [lowBattery, setLowBattery] = useState(false)

  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> }
    if (!nav.getBattery) return
    let bat: BatteryLike | null = null
    const read = () => bat && setLowBattery(!bat.charging && bat.level < 0.3)
    nav.getBattery().then((b) => {
      bat = b
      read()
      b.addEventListener('levelchange', read)
      b.addEventListener('chargingchange', read)
    })
    return () => {
      bat?.removeEventListener('levelchange', read)
      bat?.removeEventListener('chargingchange', read)
    }
  }, [])

  const active = mode === 'on' || (mode === 'auto' && !isOnline && lowBattery)

  useEffect(() => {
    document.documentElement.classList.toggle('apagon', active)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', active ? '#062520' : '#0F3B34')
  }, [active])

  const setMode = (m: ApagonMode) => {
    setModeState(m)
    try {
      localStorage.setItem(KEY, m)
    } catch {
      /* ignorar */
    }
  }

  return <ApagonCtx.Provider value={{ mode, setMode, active }}>{children}</ApagonCtx.Provider>
}

export const useApagon = () => useContext(ApagonCtx)
