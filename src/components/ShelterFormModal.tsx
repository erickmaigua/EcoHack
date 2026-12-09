import { Check, LocateFixed, MapPin } from 'lucide-react'
import { useState } from 'react'
import { useShelters } from '../hooks/useShelters'
import type { ServiceCode } from '../types/domain'
import { FALLBACK_LOCATION, SERVICES } from './labels'
import Modal from './Modal'
import { Button, Field, inputCls } from './ui'

interface Props {
  open: boolean
  onClose: () => void
  onDone?: (msg: string) => void
}

type Gps = { lat: number; lng: number; accuracy: number | null }
type Errors = Partial<Record<'title' | 'address' | 'capacity' | 'gps' | 'legal' | 'form', string>>

/** Registro del domicilio como albergue (RF-03): +18, GPS en sitio y declaración legal. */
export default function ShelterFormModal({ open, onClose, onDone }: Props) {
  const { registerShelter } = useShelters()
  const [title, setTitle] = useState('')
  const [address, setAddress] = useState('')
  const [capacity, setCapacity] = useState('')
  const [services, setServices] = useState<ServiceCode[]>([])
  const [gps, setGps] = useState<Gps | null>(null)
  const [locating, setLocating] = useState(false)
  const [legal, setLegal] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  const toggle = (c: ServiceCode) => setServices((v) => (v.includes(c) ? v.filter((x) => x !== c) : [...v, c]))

  const capture = () => {
    setLocating(true)
    setErrors((e) => ({ ...e, gps: undefined }))
    if (!('geolocation' in navigator)) {
      setLocating(false)
      return setErrors((e) => ({ ...e, gps: 'Este teléfono no tiene GPS disponible.' }))
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGps({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) })
        setLocating(false)
      },
      () => {
        setLocating(false)
        setErrors((e) => ({ ...e, gps: 'No pudimos leer tu ubicación. Activa el GPS, sal a un lugar abierto y vuelve a intentar.' }))
      },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  const submit = async () => {
    const cap = Number(capacity)
    const e: Errors = {}
    if (title.trim().length < 3) e.title = 'Escribe un nombre para reconocer tu albergue.'
    if (address.trim().length < 5) e.address = 'Escribe una referencia para llegar.'
    if (!Number.isInteger(cap) || cap < 1) e.capacity = 'Indica cuántas personas caben, al menos una.'
    if (!gps) e.gps = 'Captura la ubicación estando dentro de la casa.'
    if (!legal) e.legal = 'Debes confirmar que eres dueño o tienes autorización.'
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      await registerShelter({
        title: title.trim(),
        address_reference: address.trim(),
        lat: gps!.lat,
        lng: gps!.lng,
        total_capacity: cap,
        is_owner_or_authorized: true,
        services: services.map((service_code) => ({ service_code })),
      })
      onDone?.('Tu casa ya aparece como albergue')
      onClose()
    } catch {
      setErrors({ form: 'No se pudo guardar. Revisa los datos y vuelve a intentar.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Registrar mi casa como albergue" footer={<Button className="w-full" onClick={submit} busy={busy}>Registrar albergue</Button>}>
      <div className="flex flex-col gap-5">
        <Field id="sh-title" label="Nombre del albergue" hint="Ejemplo: Casa Familia Mendoza, barrio Zaracay" error={errors.title}>
          <input id="sh-title" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title} autoComplete="off" />
        </Field>
        <Field id="sh-address" label="Referencia para llegar" error={errors.address}>
          <input id="sh-address" className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} aria-invalid={!!errors.address} placeholder="Junto a la tienda, casa verde de dos pisos" />
        </Field>
        <Field id="sh-cap" label="¿Cuántas personas caben?" error={errors.capacity}>
          <input id="sh-cap" className={`${inputCls} max-w-40`} inputMode="numeric" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} aria-invalid={!!errors.capacity} />
        </Field>

        <fieldset>
          <legend className="mb-2 text-[15px] font-bold">¿Qué puedes ofrecer?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(SERVICES) as ServiceCode[]).map((c) => {
              const { label, icon: Icon } = SERVICES[c]
              const on = services.includes(c)
              return (
                <button key={c} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c)}
                  className={`flex min-h-12 items-center gap-2 rounded-control border-2 px-3 text-left text-[15px] ${on ? 'border-principal bg-superficie font-bold' : 'border-linea bg-superficie text-tinta-suave'}`}>
                  <Icon size={18} aria-hidden className={on ? 'text-principal' : ''} />
                  <span className="min-w-0 flex-1">{label}</span>
                  {on && <Check size={16} aria-hidden />}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="rounded-card bg-superficie p-4">
          <p className="font-bold">Ubicación exacta</p>
          <p className="mb-3 text-sm text-tinta-suave">Captúrala estando en la casa: así verificamos que el albergue existe.</p>
          {gps ? (
            <p className="mb-3 flex items-center gap-2 text-[15px]"><MapPin size={18} className="text-principal" aria-hidden />{gps.lat.toFixed(5)}, {gps.lng.toFixed(5)}{gps.accuracy !== null && <span className="text-tinta-suave">(±{gps.accuracy} m)</span>}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={LocateFixed} onClick={capture} busy={locating}>{gps ? 'Volver a capturar' : 'Capturar GPS actual'}</Button>
            {import.meta.env.DEV && !gps && (
              <Button variant="ghost" onClick={() => setGps({ ...FALLBACK_LOCATION, accuracy: null })}>Usar ubicación de prueba</Button>
            )}
          </div>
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
