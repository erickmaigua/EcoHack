import { X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AlertModal from '../components/AlertModal'
import MissionCard from '../components/MissionCard'
import PageHeader from '../components/PageHeader'
import ShelterCard from '../components/ShelterCard'
import ShelterCheckInModal from '../components/ShelterCheckInModal'
import SosButton from '../components/SosButton'
import { useToast } from '../components/Toast'
import { distanceKm } from '../components/labels'
import { useLocation } from '../components/useLocation'
import { useAdmin } from '../hooks/useAdmin'
import { useAlerts } from '../hooks/useAlerts'
import { useAuth } from '../hooks/useAuth'
import { useShelters } from '../hooks/useShelters'
import type Map3DComponent from '../map/Map3D'
import OfflineMap, { type MapPin } from '../map/OfflineMap'
import { REASONS, unavailableReason, type MapMode } from '../map/mapTiler'
import type { ShelterWithServices } from '../types/domain'

type Layer = 'shelters' | 'alerts' | 'zones'
const LAYERS: { key: Layer; label: string }[] = [
  { key: 'shelters', label: 'Albergues' },
  { key: 'alerts', label: 'Alertas' },
  { key: 'zones', label: 'Zonas de riesgo' },
]

const MODES: { key: MapMode; label: string }[] = [
  { key: 'map', label: 'Mapa' },
  { key: 'satellite', label: 'Satélite' },
  { key: '3d', label: '3D' },
]

export default function MapPage() {
  const { user, capabilities } = useAuth()
  const { shelters, myActiveStay } = useShelters()
  const { alerts, missions, acceptMission } = useAlerts()
  const { riskZones } = useAdmin()
  const { deviceCoords, coords, loading, error, attempt, locate } = useLocation()
  const toast = useToast()
  const [layers, setLayers] = useState<Layer[]>(['shelters', 'alerts', 'zones'])
  const [pin, setPin] = useState<MapPin | null>(null)
  const [checkIn, setCheckIn] = useState<ShelterWithServices | null>(null)
  const [sos, setSos] = useState(false)
  const manualLocateRef = useRef(false)
  const [mode, setMode] = useState<MapMode>('map')
  const [pendingMode, setPendingMode] = useState<MapMode | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [Map3D, setMap3D] = useState<typeof Map3DComponent | null>(null)
  const modeRequestRef = useRef(0)

  const fallBack = useCallback((reason: string) => {
    modeRequestRef.current += 1
    setPendingMode(null)
    setMode('map')
    setNotice(reason)
  }, [])

  const selectMode = async (next: MapMode) => {
    const request = ++modeRequestRef.current
    setNotice(null)
    if (next === 'map') {
      setPendingMode(null)
      return setMode('map')
    }
    setPendingMode(next)
    const reason = await unavailableReason(next)
    // Si mientras tanto se eligió otro modo, esta respuesta ya no vale.
    if (request !== modeRequestRef.current) return
    if (reason) return fallBack(reason)
    if (next === '3d') {
      try {
        const { default: component } = await import('../map/Map3D')
        if (request !== modeRequestRef.current) return
        setMap3D(() => component)
      } catch {
        return fallBack(REASONS.load)
      }
    }
    setPendingMode(null)
    setMode(next)
  }

  useEffect(() => {
    if (mode === 'map') return
    const onOffline = () => fallBack(REASONS.offline)
    window.addEventListener('offline', onOffline)
    return () => window.removeEventListener('offline', onOffline)
  }, [mode, fallBack])

  useEffect(() => {
    if (manualLocateRef.current && !loading && error) {
      toast(error)
      manualLocateRef.current = false
    }
  }, [loading, error, attempt, toast])

  const handleLocateMe = () => {
    manualLocateRef.current = true
    locate()
  }

  const toggle = (l: Layer) => setLayers((v) => (v.includes(l) ? v.filter((x) => x !== l) : [...v, l]))
  const shelter = pin?.type === 'shelter' ? shelters.find((s) => s.id === pin.id) : undefined
  const alert = pin?.type === 'alert' ? alerts.find((a) => a.id === pin.id) : undefined
  const myCodes = useMemo(() => capabilities.map((c) => c.code), [capabilities])

  const mapData = useMemo(
    () => ({
      shelters: layers.includes('shelters') ? shelters : [],
      alerts: layers.includes('alerts') ? alerts : [],
      riskZones: layers.includes('zones') ? riskZones : [],
      userLocation: deviceCoords,
    }),
    [layers, shelters, alerts, riskZones, deviceCoords]
  )

  return (
    <div className="flex h-[calc(100dvh-64px-env(safe-area-inset-bottom))] flex-col lg:h-dvh">
      <PageHeader title="Albergues cerca de ti">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 lg:mx-0 lg:px-0" role="group" aria-label="Capas del mapa">
          {LAYERS.map(({ key, label }) => {
            const on = layers.includes(key)
            return (
              <button key={key} type="button" aria-pressed={on} onClick={() => toggle(key)}
                className={`min-h-10 shrink-0 rounded-full px-4 text-[14px] font-bold ${on ? 'bg-guadua text-manglar' : 'bg-cabecera-pildora text-on-cabecera/80'}`}>
                {label}
              </button>
            )
          })}
        </div>
      </PageHeader>

      <p className="px-3 pt-3 text-[13px] leading-snug text-tinta lg:px-6">
        <strong>Cobertura parcial de zonas de inundación:</strong> solo Guayas, Los Ríos, Manabí y Santo Domingo de los
        Tsáchilas. Lo que no está pintado no está libre de riesgo. Fuente:{' '}
        <a className="underline" href="https://balcon.mag.gob.ec/geonetwork/srv/spa/catalog.search#/metadata/ddfa46d8-a8ce-4a9f-8107-618047e8b29b" target="_blank" rel="noreferrer">MAG 2024</a>
        {' '}(datos simplificados),{' '}
        <a className="underline" href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>.
      </p>

      <div className="flex justify-center px-3 pt-2 lg:justify-start lg:px-6">
        <div className="grid w-full max-w-sm grid-cols-3 gap-1 rounded-full bg-superficie-2 p-1 ring-1 ring-linea" role="radiogroup" aria-label="Tipo de mapa">
          {MODES.map(({ key, label }) => {
            const on = (pendingMode ?? mode) === key
            return (
              <button key={key} type="button" role="radio" aria-checked={on} onClick={() => void selectMode(key)}
                className={`min-h-10 rounded-full text-[14px] ${on ? 'bg-superficie font-bold text-tinta ring-1 ring-linea' : 'text-tinta-suave'}`}>
                {pendingMode === key ? 'Cargando…' : label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="relative min-h-0 flex-1 p-3 lg:p-6">
        {mode === '3d' && Map3D ? (
          <Map3D {...mapData} onLocateUser={handleLocateMe} locatingUser={loading} onSelectPin={setPin} onFail={fallBack} />
        ) : (
          <OfflineMap
            {...mapData}
            onLocateUser={handleLocateMe}
            locatingUser={loading}
            onSelectPin={setPin}
            satellite={mode === 'satellite'}
            onSatelliteError={() => fallBack(REASONS.service)}
          />
        )}

        {notice && (
          <div role="alert" className="absolute inset-x-6 top-20 z-[600] mx-auto flex max-w-md items-center gap-2 rounded-card bg-superficie py-2 pr-2 pl-4 text-[14px] font-bold text-tinta shadow-md ring-1 ring-linea lg:inset-x-10">
            <span className="min-w-0 flex-1">{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="grid size-11 shrink-0 place-items-center rounded-full" aria-label="Cerrar aviso">
              <X size={18} aria-hidden />
            </button>
          </div>
        )}

        {pin && (shelter || alert) && (
          <div className="sube absolute inset-x-3 bottom-3 z-10 flex max-h-[75%] flex-col gap-2 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-96">
            <button type="button" onClick={() => setPin(null)} className="grid size-11 shrink-0 place-items-center self-end rounded-full bg-superficie text-tinta ring-1 ring-linea" aria-label="Cerrar detalle">
              <X size={20} aria-hidden />
            </button>
            <div className="min-h-0 overflow-y-auto rounded-card">
            {shelter && (
              <ShelterCard
                shelter={shelter}
                compact
                distance={distanceKm(coords, shelter)}
                onCheckIn={() => setCheckIn(shelter)}
                checkInDisabledReason={myActiveStay ? 'Ya tienes un check-in activo. Haz la salida en Albergues para cambiarte.' : undefined}
              />
            )}
            {alert && (
              <MissionCard
                alert={alert}
                mission={missions.find((m) => m.alert_id === alert.id)}
                distance={distanceKm(coords, alert)}
                myCodes={myCodes}
                onAccept={user?.brigadier_certified && alert.status === 'pending' ? async () => { await acceptMission(alert.id); toast('Misión aceptada') } : undefined}
              />
            )}
            </div>
          </div>
        )}
      </div>

      {!pin && <SosButton onClick={() => setSos(true)} />}
      <AlertModal open={sos} onClose={() => setSos(false)} onDone={toast} />
      <ShelterCheckInModal shelter={checkIn} onClose={() => setCheckIn(null)} onDone={toast} />
    </div>
  )
}
