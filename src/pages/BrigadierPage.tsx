import { HardHat, Info, Lock, Radar, SearchX } from 'lucide-react'
import { useMemo, useState } from 'react'
import BrigadierActivationModal from '../components/BrigadierActivationModal'
import MissionCard from '../components/MissionCard'
import PageHeader from '../components/PageHeader'
import { useToast } from '../components/Toast'
import { NEEDS, distanceKm, km } from '../components/labels'
import { Button, Empty } from '../components/ui'
import { useLocation } from '../components/useLocation'
import { useAlerts } from '../hooks/useAlerts'
import { useAuth } from '../hooks/useAuth'

const NEAR_MISSION_RADIUS_KM = 5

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
  const byId = (id: string) => alerts.find((a) => a.id === id)

  const activeAlerts = useMemo(
    () => active.map((m) => byId(m.alert_id)).filter((a): a is NonNullable<typeof a> => Boolean(a)),
    [active, alerts],
  )

  const nearMissionAlerts = useMemo(() => {
    if (activeAlerts.length === 0) return []
    const activeIds = new Set(activeAlerts.map((a) => a.id))
    return alerts
      .filter((a) => a.status === 'pending' && !activeIds.has(a.id))
      .map((a) => {
        const minMissionDist = Math.min(...activeAlerts.map((mAlert) => distanceKm(mAlert, a)))
        return { a, missionDistance: minMissionDist, userDistance: distanceKm(coords, a) }
      })
      .filter((item) => item.missionDistance <= NEAR_MISSION_RADIUS_KM)
      .sort((x, y) => x.missionDistance - y.missionDistance || y.a.severity - x.a.severity)
  }, [alerts, activeAlerts, coords])

  const nearIds = useMemo(() => new Set(nearMissionAlerts.map((item) => item.a.id)), [nearMissionAlerts])

  const pending = alerts
    .filter((a) => a.status === 'pending' && !nearIds.has(a.id))
    .filter((a) => !forMe || NEEDS[a.category].some((c) => myCodes.includes(c)))
    .map((a) => ({ a, d: distanceKm(coords, a) }))
    .sort((x, y) => y.a.severity - x.a.severity || x.d - y.d)

  if (!user?.brigadier_certified) {
    return (
      <div className="pb-28 lg:pb-10">
        <PageHeader title="Brigada" />
        <div className="mx-auto max-w-3xl p-4 lg:p-6">
          <Empty
            icon={HardHat}
            title="Ayuda a tus vecinos como brigadista"
            action={
              user?.is_adult ? (
                <Button variant="brigada" icon={HardHat} onClick={() => setActivate(true)}>
                  Activar modo brigadista
                </Button>
              ) : (
                <p className="flex items-center gap-2 font-bold text-tinta-suave">
                  <Lock size={18} aria-hidden />
                  Disponible desde los 18 años.
                </p>
              )
            }
          >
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
        <div className="flex items-start gap-3 rounded-card border border-chaleco/40 bg-superficie p-4 text-[14px] text-tinta-suave">
          <Info size={20} className="mt-0.5 shrink-0 text-chaleco" aria-hidden />
          <div className="space-y-1">
            <p className="font-bold text-tinta">Protocolo rápido de brigadista</p>
            <p>
              1. Revisa la gravedad (<strong className="text-tinta">3 = crítica</strong>) y la distancia antes de aceptar.{' '}
              2. Al salir al punto, marca <strong className="text-tinta">«En camino»</strong> para evitar duplicar esfuerzos.{' '}
              3. Actúa en coordinación con el <strong className="text-tinta">COE</strong> y registra observaciones al cerrar la misión.
            </p>
          </div>
        </div>

        {active.length > 0 && (
          <section className="flex flex-col gap-3" aria-label="Misiones en curso">
            {active.map((m) => {
              const a = byId(m.alert_id)
              return a ? (
                <MissionCard
                  key={m.id}
                  alert={a}
                  mission={m}
                  myCodes={myCodes}
                  distance={distanceKm(coords, a)}
                  onProgress={async (s, n) => {
                    await updateMissionProgress(m.id, s, n)
                    toast(s === 'resolved' ? 'Misión resuelta' : 'Marcado en camino')
                  }}
                />
              ) : null
            })}
          </section>
        )}

        {nearMissionAlerts.length > 0 && (
          <section
            className="flex flex-col gap-3 rounded-card border border-principal/30 bg-superficie-2/60 p-4"
            aria-labelledby="h-cerca-mision"
          >
            <div className="flex items-center gap-2">
              <Radar size={20} className="shrink-0 text-principal" aria-hidden />
              <div>
                <h2 id="h-cerca-mision" className="display-tight text-[17px]">
                  Emergencias cercanas a tu misión
                </h2>
                <p className="text-sm text-tinta-suave">
                  Alertas activas a menos de {NEAR_MISSION_RADIUS_KM} km del punto de tu misión actual.
                </p>
              </div>
            </div>
            {nearMissionAlerts.map(({ a, missionDistance, userDistance }) => (
              <div key={a.id} className="flex flex-col gap-1.5">
                <p className="text-xs font-bold text-principal">A {km(missionDistance)} de tu misión en curso</p>
                <MissionCard
                  alert={a}
                  distance={userDistance}
                  myCodes={myCodes}
                  onAccept={async () => {
                    await acceptMission(a.id)
                    toast('Misión cercana aceptada')
                  }}
                />
              </div>
            ))}
          </section>
        )}

        <section className="flex flex-col gap-3" aria-labelledby="h-cerca">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="h-cerca" className="display-tight mr-auto text-[18px]">
              Alertas sin atender
            </h2>
            <button
              type="button"
              aria-pressed={forMe}
              onClick={() => setForMe((v) => !v)}
              className={`min-h-10 rounded-full px-3.5 text-[14px] font-bold transition ${
                forMe
                  ? 'bg-chaleco text-white'
                  : 'bg-superficie text-tinta-suave ring-1 ring-linea hover:bg-superficie-2'
              }`}
            >
              Según mis habilidades
            </button>
          </div>
          {pending.length === 0 ? (
            <Empty icon={SearchX} title="No hay alertas pendientes cerca">
              {forMe
                ? 'Quita el filtro «Según mis habilidades» para ver todas las alertas activas.'
                : 'Te avisaremos cuando alguien pida ayuda.'}
            </Empty>
          ) : (
            pending.map(({ a, d }) => (
              <MissionCard
                key={a.id}
                alert={a}
                distance={d}
                myCodes={myCodes}
                onAccept={async () => {
                  await acceptMission(a.id)
                  toast('Misión aceptada')
                }}
              />
            ))
          )}
        </section>

        {done.length > 0 && (
          <details className="rounded-card bg-superficie p-4">
            <summary className="cursor-pointer font-bold">Misiones resueltas ({done.length})</summary>
            <div className="mt-3 flex flex-col gap-3">
              {done.map((m) => {
                const a = byId(m.alert_id)
                return a ? <MissionCard key={m.id} alert={a} mission={m} myCodes={myCodes} /> : null
              })}
            </div>
          </details>
        )}
      </div>
    </div>
  )
}