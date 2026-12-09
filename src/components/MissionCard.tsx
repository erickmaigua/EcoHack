import { Check, Navigation, Shield } from 'lucide-react'
import { useState } from 'react'
import type { Alert, BrigadierMission } from '../types/domain'
import { CATEGORIES, NEEDS, SEVERITY, capabilityLabel, km, timeAgo } from './labels'
import { Button, Field, Tag, inputCls } from './ui'

interface Props {
  alert: Alert
  mission?: BrigadierMission
  distance?: number
  /** Códigos de habilidades y equipo que declaró el brigadista, para marcar coincidencias. */
  myCodes: string[]
  onAccept?: () => Promise<void>
  onProgress?: (status: 'on_way' | 'resolved', notes: string) => Promise<void>
}

const STEPS = [
  { key: 'accepted', label: 'Aceptada' },
  { key: 'on_way', label: 'En camino' },
  { key: 'resolved', label: 'Resuelta' },
] as const

/** Tarjeta de misión (RF-07): requisitos, avance en 3 pasos y novedad de campo obligatoria. */
export default function MissionCard({ alert: a, mission: m, distance, myCodes, onAccept, onProgress }: Props) {
  const [notes, setNotes] = useState(m?.field_notes ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { label: catLabel, icon: CatIcon } = CATEGORIES[a.category]
  const stepIdx = m ? STEPS.findIndex((s) => s.key === m.mission_status) : -1
  const needs = NEEDS[a.category]

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  const advance = () => {
    if (!m || !onProgress) return
    const next = m.mission_status === 'accepted' ? 'on_way' : 'resolved'
    if (next === 'resolved' && notes.trim().length < 5) return setError('Cuenta qué encontraste y qué se hizo antes de cerrar la misión.')
    setError('')
    void run(() => onProgress(next, notes.trim()))
  }

  return (
    <article className={`rounded-card bg-superficie p-4 ${a.severity === 3 && !m ? 'ring-2 ring-senal/60' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] font-bold ${SEVERITY[a.severity].className}`}>Nivel {a.severity}</span>
        {a.origin_type === 'official' && <Tag tone="oficial" icon={Shield}>Oficial</Tag>}
        <span className="ml-auto text-[13px] text-tinta-suave">{timeAgo(a.created_at)}{distance !== undefined && `, a ${km(distance)}`}</span>
      </div>
      <h3 className="display-tight mt-2.5 flex items-center gap-2 text-[18px]"><CatIcon size={20} aria-hidden className="shrink-0 text-principal" />{catLabel}</h3>
      <p className="mt-1 text-[15px] text-tinta-suave">{a.message}</p>

      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Se necesita">
        {needs.map((c) => {
          const has = myCodes.includes(c)
          const { label, icon: Icon } = capabilityLabel(c)
          return (
            <li key={c} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] ${has ? 'bg-brig-fondo font-bold text-brig-tinta' : 'bg-superficie-2 text-tinta-suave'}`}>
              <Icon size={14} aria-hidden />{label}{has && <Check size={13} aria-label="lo tienes" />}
            </li>
          )
        })}
      </ul>

      {m ? (
        <>
          <ol className="mt-4 grid grid-cols-3 gap-1.5" aria-label="Avance de la misión">
            {STEPS.map((s, k) => (
              <li key={s.key} aria-current={k === stepIdx ? 'step' : undefined}
                className={`border-t-4 pt-1.5 text-[13px] ${k <= stepIdx ? 'border-chaleco font-bold text-tinta' : 'border-superficie-2 text-tinta-suave'}`}>
                {k + 1}. {s.label}
              </li>
            ))}
          </ol>
          {m.mission_status !== 'resolved' ? (
            <div className="mt-4 flex flex-col gap-3">
              <Field id={`n-${m.id}`} label="Novedad de campo" error={error} hint={m.mission_status === 'accepted' ? 'Puedes escribirla ahora o al llegar.' : undefined}>
                <textarea id={`n-${m.id}`} rows={2} maxLength={200} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${inputCls} py-2.5`} aria-invalid={!!error} />
                <span className="self-end text-sm tabular-nums text-tinta-suave">{notes.length}/200</span>
              </Field>
              <Button variant={m.mission_status === 'accepted' ? 'brigada' : 'primary'} icon={m.mission_status === 'accepted' ? Navigation : Check} onClick={advance} busy={busy}>
                {m.mission_status === 'accepted' ? 'Voy en camino' : 'Marcar como resuelta'}
              </Button>
            </div>
          ) : (
            m.field_notes && <p className="mt-3 rounded-control bg-superficie-2 p-3 text-[15px]">{m.field_notes}</p>
          )}
        </>
      ) : (
        onAccept && <Button variant="brigada" className="mt-4 w-full" onClick={() => run(onAccept)} busy={busy}>Aceptar misión</Button>
      )}
    </article>
  )
}
