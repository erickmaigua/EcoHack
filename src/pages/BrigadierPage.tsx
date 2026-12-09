import { HardHat, Lock, SearchX } from 'lucide-react'
import { useMemo, useState } from 'react'
import BrigadierActivationModal from '../components/BrigadierActivationModal'
import MissionCard from '../components/MissionCard'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import { NEEDS, distanceKm } from '../components/labels'
import { Button, Empty } from '../components/ui'
import { useLocation } from '../components/useLocation'
import { useAlerts } from '../hooks/useAlerts'
import { useAuth } from '../hooks/useAuth'

export default function BrigadierPage() {
  const { user, capabilities } = useAuth()
  const { alerts, missions, acceptMission, updateMissionProgress } = useAlerts()
  const { coords } = useLocation()
  const toast = useToast()
  const [activate, setActivate] = useState(false)
  const [forMe, setForMe] = useState(false)
  const myCodes = useMemo(() => capabilities.map((c) => c.code as string), [capabilities])

  const active = missions.filter((m) => m.mission_status === 'accepted' || m.mission_status === 'on_way')
  const done = missions.filter((m) => m.mission_status === 'resolved')
  const pending = alerts
    .filter((a) => a.status === 'pending')
    .filter((a) => !forMe || NEEDS[a.category].some((c) => myCodes.includes(c)))
    .map((a) => ({ a, d: distanceKm(coords, a) }))
    .sort((x, y) => y.a.severity - x.a.severity || x.d - y.d)
  const byId = (id: string) => alerts.find((a) => a.id === id)

  if (!user?.brigadier_certified) {
    return (
      <div className="pb-28 lg:pb-10">
        <PageHeader title="Brigada" />
        <div className="mx-auto max-w-3xl p-4 lg:p-6">
          <Empty icon={HardHat} title="Ayuda a tus vecinos como brigadista"
            action={user?.is_adult ? <Button variant="brigada" icon={HardHat} onClick={() => setActivate(true)}>Activar modo brigadista</Button> : <p className="flex items-center gap-2 font-bold text-tinta-suave"><Lock size={18} aria-hidden />Disponible desde los 18 años.</p>}>
            Responde 5 preguntas de capacitación y cuéntanos qué sabes hacer y con qué equipo cuentas. Verás las alertas cercanas y podrás aceptar misiones, siempre en coordinación con el COE.
          </Empty>
        </div>
        <BrigadierActivationModal open={activate} onClose={() => setActivate(false)} onDone={toast} />
      </div>
    )
  }

  return (
    <div className="pb-28 lg:pb-10">
      <PageHeader title={active.length ? 'Tu misión' : 'Misiones cercanas'} />
      <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 lg:p-6">
        {active.length > 0 && (
          <section className="flex flex-col gap-3" aria-label="Misiones en curso">
            {active.map((m) => {
              const a = byId(m.alert_id)
              return a ? (
                <MissionCard key={m.id} alert={a} mission={m} myCodes={myCodes} distance={distanceKm(coords, a)}
                  onProgress={async (s, n) => { await updateMissionProgress(m.id, s, n); toast(s === 'resolved' ? 'Misión resuelta' : 'Marcado en camino') }} />
              ) : null
            })}
          </section>
        )}

        <section className="flex flex-col gap-3" aria-labelledby="h-cerca">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="h-cerca" className="display-tight mr-auto text-[18px]">Alertas sin atender</h2>
            <button type="button" aria-pressed={forMe} onClick={() => setForMe((v) => !v)}
              className={`min-h-10 rounded-full px-4 text-[14px] font-bold ${forMe ? 'bg-chaleco text-[#10231F]' : 'bg-superficie text-tinta-suave ring-1 ring-linea'}`}>
              Según mis habilidades
            </button>
          </div>
          {pending.length === 0 ? (
            <Empty icon={SearchX} title="No hay alertas pendientes cerca">{forMe ? 'Quita el filtro para ver todas las alertas.' : 'Te avisaremos cuando alguien pida ayuda.'}</Empty>
          ) : (
            pending.map(({ a, d }) => (
              <MissionCard key={a.id} alert={a} distance={d} myCodes={myCodes}
                onAccept={async () => { await acceptMission(a.id); toast('Misión aceptada') }} />
            ))
          )}
        </section>

        {done.length > 0 && (
          <details className="rounded-card bg-superficie p-4">
            <summary className="font-bold">Misiones resueltas ({done.length})</summary>
            <div className="mt-3 flex flex-col gap-3">
              {done.map((m) => { const a = byId(m.alert_id); return a ? <MissionCard key={m.id} alert={a} mission={m} myCodes={myCodes} /> : null })}
            </div>
          </details>
        )}
      </div>
    </div>
  )
}
