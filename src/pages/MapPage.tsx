import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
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
import OfflineMap, { type MapPin } from '../map/OfflineMap'
import type { ShelterWithServices } from '../types/domain'

type Layer = 'shelters' | 'alerts' | 'zones'
const LAYERS: { key: Layer; label: string }[] = [
  { key: 'shelters', label: 'Albergues' },
  { key: 'alerts', label: 'Alertas' },
  { key: 'zones', label: 'Zonas de riesgo' },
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

      <div className="relative min-h-0 flex-1 p-3 lg:p-6">
        <OfflineMap
          shelters={layers.includes('shelters') ? shelters : []}
          alerts={layers.includes('alerts') ? alerts : []}
          riskZones={layers.includes('zones') ? riskZones : []}
          userLocation={deviceCoords}
          onLocateUser={handleLocateMe}
          locatingUser={loading}
          onSelectPin={setPin}
        />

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