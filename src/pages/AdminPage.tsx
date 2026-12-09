import { BadgeCheck, Ban, Megaphone } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import AlertModal from '../components/AlertModal'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import { timeAgo } from '../components/labels'
import { Button, Tag, inputCls } from '../components/ui'
import { useAdmin } from '../hooks/useAdmin'
import { useAuth } from '../hooks/useAuth'
import { useShelters } from '../hooks/useShelters'

const ACTIONS: Record<string, string> = {
  verify_shelter: 'Verificó albergue',
  close_shelter: 'Cerró albergue',
  publish_official_alert: 'Publicó alerta oficial',
}
const LEVEL = { 1: 'Bajo', 2: 'Medio', 3: 'Alto' } as const

/** Panel cerrado para role === 'admin' (RF-08). */
export default function AdminPage() {
  const { user } = useAuth()
  const { shelters } = useShelters()
  const { auditLogs, riskZones, verifyOrSuspendShelter } = useAdmin()
  const toast = useToast()
  const [official, setOfficial] = useState(false)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)

  if (user?.role !== 'admin') return <Navigate to="/" replace />

  const review = shelters.filter((s) => s.status !== 'closed').sort((a, b) => Number(a.is_verified) - Number(b.is_verified))
  const act = async (id: string, action: 'verify' | 'close') => {
    const reason = (reasons[id] ?? '').trim()
    if (reason.length < 4) return setErrors((e) => ({ ...e, [id]: 'Escribe el motivo; queda en la bitácora.' }))
    setErrors((e) => ({ ...e, [id]: '' }))
    setBusy(id + action)
    try {
      await verifyOrSuspendShelter(id, action, reason)
      setReasons((r) => ({ ...r, [id]: '' }))
      toast(action === 'verify' ? 'Albergue verificado' : 'Albergue cerrado')
    } finally {
      setBusy(null)
    }
  }
  const titleOf = (table: string, id: string) => (table === 'shelters' ? shelters.find((s) => s.id === id)?.title : undefined) ?? id.slice(0, 8)

  return (
    <div className="pb-28 lg:pb-10">
      <PageHeader title="Administración" aside={<Button variant="oficial" icon={Megaphone} onClick={() => setOfficial(true)} className="hidden sm:inline-flex">Emitir alerta oficial</Button>}>
        <Button variant="oficial" icon={Megaphone} onClick={() => setOfficial(true)} className="w-full sm:hidden">Emitir alerta oficial</Button>
      </PageHeader>

      <div className="mx-auto grid max-w-6xl gap-6 p-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:p-6">
        <section className="flex flex-col gap-3" aria-labelledby="h-rev">
          <h2 id="h-rev" className="display-tight text-[18px]">Albergues</h2>
          {review.map((s) => (
            <article key={s.id} className="rounded-card bg-superficie p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="display-tight mr-auto text-[16px]">{s.title}</h3>
                {s.is_verified ? <Tag tone="ok" icon={BadgeCheck}>Verificado</Tag> : <Tag tone="alerta">Sin verificar</Tag>}
              </div>
              <p className="text-[14px] text-tinta-suave">{s.address_reference}, {s.occupied_spots} de {s.total_capacity} ocupados</p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <label htmlFor={`r-${s.id}`} className="sr-only">Motivo para {s.title}</label>
                <input id={`r-${s.id}`} className={`${inputCls} sm:flex-1`} placeholder="Motivo, por ejemplo: visita en sitio" value={reasons[s.id] ?? ''}
                  onChange={(e) => setReasons((r) => ({ ...r, [s.id]: e.target.value }))} aria-invalid={!!errors[s.id]} />
                <div className="flex gap-2">
                  {!s.is_verified && <Button icon={BadgeCheck} onClick={() => act(s.id, 'verify')} busy={busy === s.id + 'verify'}>Verificar</Button>}
                  <Button variant="secondary" icon={Ban} onClick={() => act(s.id, 'close')} busy={busy === s.id + 'close'}>Cerrar</Button>
                </div>
              </div>
              {errors[s.id] && <p className="mt-1.5 text-sm font-bold text-senal-texto">{errors[s.id]}</p>}
            </article>
          ))}
        </section>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="h-zonas">
            <h2 id="h-zonas" className="display-tight mb-3 text-[18px]">Zonas de riesgo</h2>
            <ul className="divide-y divide-linea rounded-card bg-superficie">
              {riskZones.map((z) => (
                <li key={z.id} className="flex items-center gap-3 p-3.5">
                  <span className={`grid size-8 shrink-0 place-items-center rounded-md display-tight text-[14px] ${z.risk_level === 3 ? 'bg-sev-3 text-white' : z.risk_level === 2 ? 'bg-sev-2 text-[#10231F]' : 'bg-sev-1 text-[#10231F]'}`}>{z.risk_level}</span>
                  <div className="min-w-0">
                    <p className="font-bold">{z.zone_name}</p>
                    <p className="text-[14px] text-tinta-suave">{z.hazard_type}, riesgo {LEVEL[z.risk_level].toLowerCase()}, {z.canton}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="h-log">
            <h2 id="h-log" className="display-tight mb-3 text-[18px]">Bitácora</h2>
            <ol className="flex flex-col gap-2">
              {auditLogs.map((l) => (
                <li key={l.id} className="rounded-control bg-superficie p-3.5 text-[15px]">
                  <div className="flex flex-wrap gap-x-2">
                    <span className="font-bold">{ACTIONS[l.action] ?? l.action}</span>
                    <span className="text-tinta-suave">{titleOf(l.target_table, l.target_id)}</span>
                    <span className="ml-auto whitespace-nowrap text-[13px] text-tinta-suave">{timeAgo(l.created_at)}</span>
                  </div>
                  {l.reason && <p className="text-[14px] text-tinta-suave">{l.reason}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
      <AlertModal open={official} onClose={() => setOfficial(false)} onDone={toast} official />
    </div>
  )
}
