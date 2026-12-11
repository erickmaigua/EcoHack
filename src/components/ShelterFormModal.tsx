import { Check, Info, LocateFixed, MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useShelters } from '../hooks/useShelters'
import OfflineMap from '../map/OfflineMap'
import {
  isWithinEcuadorBounds,
} from '../services/shelterService'
import type { ServiceCode } from '../types/domain'
import { SHELTER_TYPES, capacityTextError, type ShelterType } from '../types/shelterTypes'
import { FALLBACK_LOCATION, SERVICES } from './labels'
import Modal from './Modal'
import { Button, Field, inputCls } from './ui'
import { useLocation } from './useLocation'

interface Props {
  open: boolean
  onClose: () => void
  onDone?: (msg: string) => void
}

type Gps = { lat: number; lng: number; accuracy: number | null; mode: 'gps' | 'map' }
type Errors = Partial<Record<'title' | 'address' | 'type' | 'capacity' | 'gps' | 'legal' | 'form', string>>

/** Registro del domicilio o inmueble como albergue (RF-03): +18, ubicación exacta (GPS o mapa) y declaración legal. */
export default function ShelterFormModal({ open, onClose, onDone }: Props) {
  const { registerShelter } = useShelters()
  const { coords } = useLocation(false)
  const [title, setTitle] = useState('')
  const [address, setAddress] = useState('')
  const [shelterType, setShelterType] = useState<ShelterType | ''>('')
  const [capacity, setCapacity] = useState('')
  const [services, setServices] = useState<ServiceCode[]>([])
  const [locMode, setLocMode] = useState<'gps' | 'map'>('gps')
  const [gps, setGps] = useState<Gps | null>(null)
  const [locating, setLocating] = useState(false)
  const [legal, setLegal] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle('')
    setAddress('')
    setShelterType('')
    setCapacity('')
    setServices([])
    setLocMode('gps')
    setGps(null)
    setLocating(false)
    setLegal(false)
    setErrors({})
  }, [open])

  // Se recalcula al escribir o cambiar de tipo; el número escrito nunca se modifica.
  const capacityMessage = capacity ? capacityTextError(capacity, shelterType || undefined) ?? undefined : errors.capacity

  const toggle = (c: ServiceCode) => setServices((v) => (v.includes(c) ? v.filter((x) => x !== c) : [...v, c]))

  const capture = () => {
    setLocating(true)
    setErrors((e) => ({ ...e, gps: undefined }))
    if (!('geolocation' in navigator)) {
      setLocating(false)
      return setErrors((e) => ({ ...e, gps: 'Este teléfono no tiene GPS disponible. Puedes marcar el punto en el mapa.' }))
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGps({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: Math.round(p.coords.accuracy),
          mode: 'gps',
        })
        setLocating(false)
      },
      () => {
        setLocating(false)
        setErrors((e) => ({ ...e, gps: 'No pudimos leer tu GPS. Puedes salir a un lugar abierto o marcar el inmueble en el mapa.' }))
      },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const switchToMap = () => {
    setLocMode('map')
    setErrors((e) => ({ ...e, gps: undefined }))
    if (!gps) {
      setGps({ lat: coords.lat, lng: coords.lng, accuracy: null, mode: 'map' })
    }
  }

  const submit = async () => {
    const e: Errors = {}
    if (title.trim().length < 3) e.title = 'Escribe un nombre para reconocer tu albergue.'
    if (address.trim().length < 8) e.address = 'Escribe una referencia clara (al menos 8 caracteres) para llegar.'
    if (!shelterType) e.type = 'Elige el tipo de inmueble.'
    const invalidCapacity = capacityTextError(capacity, shelterType || undefined)
    if (invalidCapacity) e.capacity = invalidCapacity
    if (!gps) {
      e.gps = 'Captura el GPS o marca la ubicación exacta del inmueble en el mapa.'
    } else if (!isWithinEcuadorBounds(gps.lat, gps.lng)) {
      e.gps = 'El punto marcado debe estar dentro de Ecuador.'
    }
    if (!legal) e.legal = 'Debes confirmar que eres dueño o tienes autorización.'
    setErrors(e)
    if (Object.keys(e).length || !shelterType) return
    setBusy(true)
    try {
      const created = await registerShelter({
        title: title.trim(),
        address_reference: address.trim(),
        lat: gps!.lat,
        lng: gps!.lng,
        shelter_type: shelterType,
        total_capacity: Number(capacity),
        is_owner_or_authorized: true,
        services: services.map((service_code) => ({ service_code })),
      })
      onDone?.(
        created.is_verified
          ? 'Albergue registrado y verificado automáticamente'
          : 'Albergue registrado (pendiente de completar datos para verificación)'
      )
      onClose()
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'No se pudo guardar. Revisa los datos y vuelve a intentar.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Registrar inmueble como albergue" footer={<Button className="w-full" onClick={submit} busy={busy}>Registrar albergue</Button>}>
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-2.5 rounded-card border border-principal/30 bg-superficie p-3.5 text-[14px] text-tinta-suave">
          <Info size={18} className="mt-0.5 shrink-0 text-principal" aria-hidden />
          <p>
            Registra únicamente viviendas, casas comunales o locales seguros bajo tu responsabilidad directa. Si completas referencia clara y servicios básicos, el sistema lo <strong className="text-tinta">verifica automáticamente</strong>.
          </p>
        </div>

        <Field id="sh-title" label="Nombre del albergue" hint="Ejemplo: Casa Familia Mendoza, barrio Zaracay" error={errors.title}>
          <input id="sh-title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title} autoComplete="off" />
        </Field>
        <Field id="sh-address" label="Referencia para llegar" hint="Ejemplo: Calle 3 y Av. Quito, junto a la tienda, casa verde de dos pisos" error={errors.address}>
          <input id="sh-address" className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} aria-invalid={!!errors.address} placeholder="Junto a la tienda, casa verde de dos pisos" />
        </Field>
        <Field id="sh-type" label="Tipo de inmueble" error={errors.type} hint={shelterType ? `Máximo para este tipo: ${SHELTER_TYPES[shelterType].max} personas` : undefined}>
          <select
            id="sh-type"
            className={inputCls}
            required
            value={shelterType}
            onChange={(e) => {
              setShelterType(e.target.value as ShelterType | '')
              setErrors((prev) => ({ ...prev, type: undefined }))
            }}
            aria-invalid={!!errors.type}
          >
            <option value="" disabled>Elige un tipo</option>
            {Object.entries(SHELTER_TYPES).map(([code, { label }]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        </Field>
        <Field id="sh-cap" label="¿Cuántas personas caben?" error={capacityMessage}>
          <input id="sh-cap" className={`${inputCls} max-w-40`} inputMode="numeric" type="text" autoComplete="off" value={capacity} onChange={(e) => setCapacity(e.target.value)} aria-invalid={!!capacityMessage} />
        </Field>

        <fieldset>
          <legend className="mb-2 text-[15px] font-bold">¿Qué puedes ofrecer?</legend>
          <p className="mb-2 text-sm text-tinta-suave">Marca al menos un servicio disponible para agilizar la verificación automática.</p>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(SERVICES) as ServiceCode[]).map((c) => {
              const { label, icon: Icon } = SERVICES[c]
              const on = services.includes(c)
              return (
                <button key={c} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c)}
                  className={`flex min-h-12 items-center gap-2 rounded-control border-2 bg-superficie px-3 text-left text-[15px] ${on ? 'border-principal bg-superficie font-bold' : 'border-linea bg-superficie text-tinta-suave'}`}>
                  <Icon size={18} aria-hidden className={on ? 'text-principal' : ''} />
                  <span className="min-w-0 flex-1">{label}</span>
                  {on && <Check size={16} aria-hidden />}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="rounded-card bg-superficie p-4">
          <p className="font-bold">Ubicación exacta del inmueble</p>
          <p className="mb-3 text-sm text-tinta-suave">Captúrala estando en el lugar o marca el punto exacto en el mapa (útil si registras otro inmueble).</p>

          <div className="mb-3 grid grid-cols-2 gap-1 rounded-control bg-superficie-2 p-1" role="radiogroup" aria-label="Método de ubicación del albergue">
            <button
              type="button"
              role="radio"
              aria-checked={locMode === 'gps'}
              onClick={() => setLocMode('gps')}
              className={`flex min-h-10 items-center justify-center gap-1.5 rounded-[9px] px-2 text-[14px] ${locMode === 'gps' ? 'bg-superficie font-bold text-tinta ring-1 ring-linea' : 'text-tinta-suave'}`}
            >
              <LocateFixed size={15} aria-hidden />
              <span>GPS en sitio</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={locMode === 'map'}
              onClick={switchToMap}
              className={`flex min-h-10 items-center justify-center gap-1.5 rounded-[9px] px-2 text-[14px] ${locMode === 'map' ? 'bg-superficie font-bold text-tinta ring-1 ring-linea' : 'text-tinta-suave'}`}
            >
              <MapPin size={15} aria-hidden />
              <span>Marcar en mapa</span>
            </button>
          </div>

          {locMode === 'gps' ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={LocateFixed} onClick={capture} busy={locating}>
                {gps?.mode === 'gps' ? 'Volver a capturar GPS' : 'Capturar GPS actual'}
              </Button>
              {import.meta.env.DEV && !gps && (
                <Button variant="ghost" onClick={() => setGps({ ...FALLBACK_LOCATION, accuracy: null, mode: 'gps' })}>Usar ubicación de prueba</Button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-[13px] text-tinta-suave">Toca sobre la casa o local en el mapa para fijar las coordenadas exactas.</p>
              <div className="overflow-hidden rounded-control border border-linea">
                <OfflineMap
                  userLocation={coords}
                  pickedLocation={gps ? { lat: gps.lat, lng: gps.lng } : coords}
                  onPickLocation={(pt) => {
                    setGps({ lat: pt.lat, lng: pt.lng, accuracy: null, mode: 'map' })
                    setErrors((prev) => ({ ...prev, gps: undefined }))
                  }}
                  className="h-52 w-full bg-slate-900 z-0"
                />
              </div>
            </div>
          )}
          {gps && (
            <p className="mt-3 flex items-center gap-2 text-[14px] text-tinta-suave">
              <MapPin size={16} className="shrink-0 text-principal" aria-hidden />
              <span>
                {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)}
                {gps.accuracy !== null ? ` (±${gps.accuracy} m)` : ' (punto en mapa)'}
              </span>
            </p>
          )}
          {errors.gps && <p className="mt-2 text-sm font-bold text-senal-texto">{errors.gps}</p>}
        </div>

        <div>
          <label className={`flex cursor-pointer items-start gap-3 rounded-card border-2 p-4 ${errors.legal ? 'border-senal' : 'border-linea'} bg-superficie`}>
            <input type="checkbox" checked={legal} onChange={(e) => setLegal(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--principal)]" />
            <span className="text-[15px]">Declaro que soy propietario de este inmueble o que tengo autorización expresa del dueño para usarlo como refugio temporal.</span>
          </label>
          {errors.legal && <p className="mt-1.5 text-sm font-bold text-senal-texto">{errors.legal}</p>}
        </div>
        {errors.form && <p className="text-sm font-bold text-senal-texto">{errors.form}</p>}
      </div>
    </Modal>
  )
}