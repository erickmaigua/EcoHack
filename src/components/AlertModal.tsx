import { LocateFixed, MapPin } from 'lucide-react'
import { useState } from 'react'
import { useAdmin } from '../hooks/useAdmin'
import { useAlerts } from '../hooks/useAlerts'
import type { AlertCategory, Severity } from '../types/domain'
import { CATEGORIES, SEVERITY } from './labels'
import Modal from './Modal'
import { Button, Field, inputCls } from './ui'
import { useLocation } from './useLocation'

interface Props {
  open: boolean
  onClose: () => void
  onDone?: (msg: string) => void
  /** Alerta oficial: solo desde el panel de administración. */
  official?: boolean
}

const MAX = 140

/** Reporte ligero (< 2 KB): categoría, severidad 1–3, GPS y mensaje de 140 caracteres (RF-06). */
export default function AlertModal({ open, onClose, onDone, official }: Props) {
  const { createAlert } = useAlerts()
  const { publishOfficialAlert } = useAdmin()
  const { coords, approx, loading, locate } = useLocation(open)
  const [category, setCategory] = useState<AlertCategory | null>(null)
  const [severity, setSeverity] = useState<Severity | null>(null)
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<{ category?: string; severity?: string; message?: string }>({})
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    const e: typeof errors = {}
    if (!category) e.category = 'Elige qué está pasando.'
    if (!severity) e.severity = 'Elige qué tan grave es.'
    if (message.trim().length < 5) e.message = 'Describe en pocas palabras qué ves.'
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      const data = { category: category!, severity: severity!, message: message.trim(), lat: coords.lat, lng: coords.lng }
      await (official ? publishOfficialAlert(data) : createAlert(data))
      onDone?.(official ? 'Alerta oficial publicada' : 'Alerta enviada. Los brigadistas cercanos la verán.')
      setCategory(null)
      setSeverity(null)
      setMessage('')
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const left = MAX - message.length

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={official ? 'Emitir alerta oficial' : 'Pedir ayuda'}
      footer={
        <Button variant={official ? 'oficial' : 'sos'} className="w-full" onClick={submit} busy={busy}>
          {official ? 'Publicar alerta oficial' : 'Enviar SOS'}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-tinta-suave">Si hay peligro para la vida, llama también al <strong className="text-tinta">911</strong>.</p>
        <fieldset>
          <legend className="mb-2 text-[15px] font-bold">¿Qué está pasando?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(CATEGORIES) as AlertCategory[]).map((c) => {
              const { label, icon: Icon } = CATEGORIES[c]
              const on = category === c
              return (
                <button key={c} type="button" role="radio" aria-checked={on} onClick={() => setCategory(c)}
                  className={`flex min-h-16 flex-col items-start justify-center gap-1 rounded-control border-2 bg-superficie px-3 py-2 text-left text-[15px] ${on ? 'border-principal font-bold' : 'border-linea'}`}>
                  <Icon size={20} aria-hidden className="text-principal" />
                  {label}
                </button>
              )
            })}
          </div>
          {errors.category && <p className="mt-1.5 text-sm font-bold text-senal-texto">{errors.category}</p>}
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-[15px] font-bold">¿Qué tan grave es?</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup">
            {([1, 2, 3] as Severity[]).map((n) => (
              <button key={n} type="button" role="radio" aria-checked={severity === n} onClick={() => setSeverity(n)}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-control border-2 bg-superficie text-[14px] ${severity === n ? 'border-principal font-bold' : 'border-linea'}`}>
                <span className={`grid size-7 place-items-center rounded-md display-tight text-[15px] ${SEVERITY[n].className}`}>{n}</span>
                {SEVERITY[n].label}
              </button>
            ))}
          </div>
          {errors.severity && <p className="mt-1.5 text-sm font-bold text-senal-texto">{errors.severity}</p>}
        </fieldset>

        <Field id="al-msg" label="Mensaje corto" error={errors.message}>
          <textarea id="al-msg" rows={3} maxLength={MAX} value={message} onChange={(e) => setMessage(e.target.value)} aria-invalid={!!errors.message} aria-describedby="al-count"
            className={`${inputCls} py-3`} placeholder="El agua ya entró a las casas de la calle 3" />
          <p id="al-count" className={`text-right text-sm tabular-nums ${left <= 10 ? 'font-bold text-senal-texto' : 'text-tinta-suave'}`}>{message.length}/{MAX}</p>
        </Field>

        <div className="flex items-center gap-3 rounded-card bg-superficie p-3.5">
          <MapPin size={20} className="shrink-0 text-principal" aria-hidden />
          <p className="min-w-0 flex-1 text-[15px]">
            {loading ? 'Buscando tu ubicación…' : approx ? 'Ubicación aproximada: centro de la ciudad' : 'Se enviará tu ubicación actual'}
          </p>
          <button type="button" onClick={locate} className="grid size-11 place-items-center rounded-full text-principal hover:bg-superficie-2" aria-label="Volver a leer la ubicación">
            <LocateFixed size={20} aria-hidden />
          </button>
        </div>
      </div>
    </Modal>
  )
}
