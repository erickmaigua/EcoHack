import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type { ShelterWithServices } from '../types/domain'
import { SERVICES, km } from './labels'
import { Button, Meter, Stepper, Tag } from './ui'

interface Props {
  shelter: ShelterWithServices
  distance?: number
  /** Si el albergue es del usuario, muestra los botones + / − de ocupación. */
  onUpdateSpots?: (n: number) => Promise<void>
  onCheckIn?: () => void
  checkInDisabledReason?: string
  compact?: boolean
}

const STATUS = {
  open: { label: 'Abierto', tone: 'ok' as const },
  full: { label: 'Lleno', tone: 'neutral' as const },
  closed: { label: 'Cerrado', tone: 'neutral' as const },
}

export default function ShelterCard({
  shelter: s,
  distance,
  onUpdateSpots,
  onCheckIn,
  checkInDisabledReason,
  compact = false,
}: Props) {
  const [busy, setBusy] = useState(false)
  const free = s.total_capacity - s.occupied_spots
  const open = s.status === 'open'
  const verified = s.is_verified

  const change = async (n: number) => {
    if (!onUpdateSpots) return
    setBusy(true)
    try {
      await onUpdateSpots(n)
    } finally {
      setBusy(false)
    }
  }

  return (
    <article
      className={`rounded-card bg-superficie ${compact ? 'p-3.5' : 'p-4'} ${verified ? 'border-2 border-principal' : 'ring-1 ring-linea'} ${open ? '' : 'opacity-85'}`}
      aria-label={s.title}
    >
      {verified && (
        <div className="mb-2.5 flex items-center gap-1.5 rounded-control bg-superficie-2 px-2.5 py-1 text-[13px] font-bold text-principal">
          <ShieldCheck size={16} aria-hidden className="shrink-0" />
          <span>Albergue verificado</span>
        </div>
      )}

      <div className="flex items-start gap-2">
        <div className="min-w-0">
          <h3 className="display-tight text-[18px]">{s.title}</h3>
          <p className="text-[15px] text-tinta-suave">
            {s.address_reference}
            {distance !== undefined && <span className="whitespace-nowrap">, a {km(distance)}</span>}
          </p>
        </div>
        <div className="ml-auto flex flex-col items-end gap-1">
          <Tag tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Tag>
          {!verified && <Tag tone="neutral">En revisión</Tag>}
        </div>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="flex items-baseline gap-2">
          <span className="display-tight text-[32px] leading-none tabular-nums">{open ? free : s.occupied_spots}</span>
          <span className="text-[15px] text-tinta-suave">
            {open ? `cupos libres de ${s.total_capacity}` : `de ${s.total_capacity} ocupados`}
          </span>
        </p>
        {onUpdateSpots && (
          <Stepper label="Personas dentro" value={s.occupied_spots} min={0} max={s.total_capacity} onChange={change} busy={busy} />
        )}
      </div>

      <div className="mt-2">
        <Meter value={s.occupied_spots} max={s.total_capacity} muted={!open} />

        {s.services.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Servicios">
            {s.services.map((x) => {
              const { label, icon: Icon } = SERVICES[x.service_code]
              return (
                <li
                  key={x.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-superficie-2 px-2.5 py-1 text-[13px] text-tinta"
                >
                  <Icon size={14} aria-hidden className="text-principal" />
                  {label}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {onCheckIn && (
        <div className="mt-4">
          <Button className="w-full" onClick={onCheckIn} disabled={!open || !!checkInDisabledReason}>
            {!open ? (s.status === 'full' ? 'Sin cupos' : 'Cerrado') : 'Hacer check-in'}
          </Button>
          {open && checkInDisabledReason && <p className="mt-1.5 text-sm text-tinta-suave">{checkInDisabledReason}</p>}
        </div>
      )}
    </article>
  )
}