import { useState } from 'react'
import { useShelters } from '../hooks/useShelters'
import type { ShelterWithServices } from '../types/domain'
import Modal from './Modal'
import { Button, Field, Stepper, inputCls } from './ui'

interface Props {
  shelter: ShelterWithServices | null
  onClose: () => void
  onDone?: (msg: string) => void
}

/** Registro de ingreso del ciudadano y su grupo familiar (shelter_stays). */
export default function ShelterCheckInModal({ shelter, onClose, onDone }: Props) {
  const { checkInToShelter } = useShelters()
  const [people, setPeople] = useState(1)
  const [needs, setNeeds] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const free = shelter ? shelter.total_capacity - shelter.occupied_spots : 0
  const max = Math.min(15, Math.max(1, free))

  const submit = async () => {
    if (!shelter) return
    if (people > free) return setError(`Solo quedan ${free} cupos. Reduce el número de personas.`)
    setBusy(true)
    setError('')
    try {
      await checkInToShelter({ shelter_id: shelter.id, people_count: people, special_needs: needs.trim() || undefined })
      onDone?.(`Check-in hecho en ${shelter.title}`)
      setPeople(1)
      setNeeds('')
      onClose()
    } catch {
      setError('El albergue ya no tiene cupos suficientes. Elige otro.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={!!shelter}
      onClose={onClose}
      title="Hacer check-in"
      footer={<Button className="w-full" onClick={submit} busy={busy}>Confirmar ingreso de {people} {people === 1 ? 'persona' : 'personas'}</Button>}
    >
      {shelter && (
        <div className="flex flex-col gap-5">
          <p className="text-tinta-suave">
            Vas a registrar tu ingreso en <strong className="text-tinta">{shelter.title}</strong>. Quedan {free} cupos.
          </p>
          <div className="flex items-center justify-between gap-3 rounded-card bg-superficie p-4">
            <div>
              <p className="font-bold">¿Cuántas personas entran?</p>
              <p className="text-sm text-tinta-suave">Cuéntate a ti. Máximo 15.</p>
            </div>
            <Stepper label="Personas" value={people} min={1} max={max} onChange={setPeople} />
          </div>
          <Field id="needs" label="Necesidades especiales (opcional)" hint="Ejemplo: adulto mayor, niño menor de 5 años, silla de ruedas." error={error}>
            <textarea id="needs" rows={3} maxLength={200} value={needs} onChange={(e) => setNeeds(e.target.value)} className={`${inputCls} py-3`} aria-describedby={error ? 'needs-error' : 'needs-hint'} />
          </Field>
        </div>
      )}
    </Modal>
  )
}
