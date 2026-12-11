import { DoorOpen, House, Lock, Plus, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import AlertModal from '../components/AlertModal'
import PageHeader from '../components/PageHeader'
import ShelterCard from '../components/ShelterCard'
import ShelterCheckInModal from '../components/ShelterCheckInModal'
import ShelterFormModal from '../components/ShelterFormModal'
import SosButton from '../components/SosButton'
import { useToast } from '../components/Toast'
import { distanceKm, timeAgo } from '../components/labels'
import { Button, Empty } from '../components/ui'
import { useLocation } from '../components/useLocation'
import { useAuth } from '../hooks/useAuth'
import { useShelters } from '../hooks/useShelters'
import type { ShelterWithServices } from '../types/domain'

export default function SheltersPage() {
  const { user } = useAuth()
  const { shelters, myShelters, myActiveStay, checkOutFromShelter } = useShelters()
  const { coords } = useLocation()
  const toast = useToast()
  const [onlyFree, setOnlyFree] = useState(true)
  const [onlyVerified, setOnlyVerified] = useState(false)
  const [checkIn, setCheckIn] = useState<ShelterWithServices | null>(null)
  const [form, setForm] = useState(false)
  const [sos, setSos] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const myShelterIds = useMemo(() => new Set(myShelters.map((s) => s.id)), [myShelters])

  const list = useMemo(
    () =>
      shelters
        .filter((s) => !myShelterIds.has(s.id) && (!onlyFree || s.status === 'open') && (!onlyVerified || s.is_verified))
        .map((s) => ({ s, d: distanceKm(coords, s) }))
        .sort(
          (a, b) =>
            Number(b.s.status === 'open') - Number(a.s.status === 'open') ||
            Number(b.s.is_verified) - Number(a.s.is_verified) ||
            a.d - b.d,
        ),
    [shelters, myShelterIds, onlyFree, onlyVerified, coords],
  )
  const stayShelter = myActiveStay ? shelters.find((s) => s.id === myActiveStay.shelter_id) : null

  const leave = async () => {
    if (!myActiveStay) return
    setLeaving(true)
    try {
      await checkOutFromShelter(myActiveStay.id)
      toast('Salida registrada')
    } finally {
      setLeaving(false)
    }
  }

  return (
    <div className="pb-28 lg:pb-10">
      <PageHeader title="Albergues" />
      <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4 lg:p-6">
        {myActiveStay && stayShelter && (
          <section className="rounded-card border-2 border-guadua bg-superficie p-4" aria-label="Tu estadía">
            <p className="text-sm font-bold text-tinta-suave">Estás registrado en</p>
            <h2 className="display-tight text-[20px]">{stayShelter.title}</h2>
            <p className="text-[15px] text-tinta-suave">
              {myActiveStay.people_count} {myActiveStay.people_count === 1 ? 'persona' : 'personas'}, ingreso {timeAgo(myActiveStay.checked_in_at)}
            </p>
            <Button variant="secondary" icon={DoorOpen} className="mt-3" onClick={leave} busy={leaving}>Registrar salida</Button>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <h2 className="display-tight mr-auto text-[18px]">{list.length} {list.length === 1 ? 'albergue' : 'albergues'} cerca</h2>
          <button
            type="button"
            aria-pressed={onlyVerified}
            onClick={() => setOnlyVerified((v) => !v)}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-bold ${onlyVerified ? 'bg-principal text-white' : 'bg-superficie text-tinta-suave ring-1 ring-linea'}`}
          >
            <ShieldCheck size={15} aria-hidden />
            <span>Solo verificados</span>
          </button>
          <button
            type="button"
            aria-pressed={onlyFree}
            onClick={() => setOnlyFree((v) => !v)}
            className={`min-h-10 rounded-full px-4 text-[14px] font-bold ${onlyFree ? 'bg-guadua text-manglar' : 'bg-superficie text-tinta-suave ring-1 ring-linea'}`}
          >
            Solo con cupos
          </button>
        </div>

        {list.length === 0 ? (
          <Empty icon={House} title="No hay albergues con esos filtros">Quita alguno de los filtros para ver otros refugios cercanos, o envía una alerta para pedir ayuda.</Empty>
        ) : (
          <ul className="flex flex-col gap-3">
            {list.map(({ s, d }) => (
              <li key={s.id}>
                <ShelterCard shelter={s} distance={d} onCheckIn={() => setCheckIn(s)}
                  checkInDisabledReason={myActiveStay ? 'Ya tienes un check-in activo. Registra tu salida primero.' : undefined} />
              </li>
            ))}
          </ul>
        )}

        <section className="mt-2 rounded-card bg-manglar p-5 text-white">
          <h2 className="display text-[22px]">
            {myShelters.length > 0 ? '¿Tienes otro inmueble disponible?' : '¿Tienes espacio en tu casa?'}
          </h2>
          <p className="mt-1 text-[15px] text-white/80">
            {myShelters.length > 0
              ? `Ya administras ${myShelters.length} ${myShelters.length === 1 ? 'albergue' : 'albergues'}. Puedes registrar propiedades adicionales con su ubicación exacta.`
              : 'Regístrala como albergue temporal para tus vecinos. Tú decides cuántas personas caben.'}
          </p>
          {user?.is_adult ? (
            <Button className="mt-4 !bg-guadua !text-manglar" icon={myShelters.length > 0 ? Plus : House} onClick={() => setForm(true)}>
              {myShelters.length > 0 ? 'Registrar otro inmueble' : 'Registrar mi casa'}
            </Button>
          ) : (
            <p className="mt-4 flex items-center gap-2 text-[15px] font-bold text-guadua"><Lock size={18} aria-hidden />Disponible desde los 18 años.</p>
          )}
        </section>
      </div>

      <SosButton onClick={() => setSos(true)} />
      <AlertModal open={sos} onClose={() => setSos(false)} onDone={toast} />
      <ShelterCheckInModal shelter={checkIn} onClose={() => setCheckIn(null)} onDone={toast} />
      <ShelterFormModal open={form} onClose={() => setForm(false)} onDone={toast} />
    </div>
  )
}