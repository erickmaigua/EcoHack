import { HardHat, House, Lock, LogOut, Mail, Moon, Phone, Plus } from 'lucide-react'
import { useState } from 'react'
import { useApagon, type ApagonMode } from '../components/ApagonProvider'
import BrigadierActivationModal from '../components/BrigadierActivationModal'
import CommunityImpact from '../components/CommunityImpact'
import PageHeader from '../components/PageHeader'
import RoleBadges from '../components/RoleBadges'
import ShelterCard from '../components/ShelterCard'
import ShelterFormModal from '../components/ShelterFormModal'
import { useToast } from '../components/Toast'
import { capabilityLabel } from '../components/labels'
import { Button } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useShelters } from '../hooks/useShelters'

const MODES: { key: ApagonMode; label: string }[] = [
  { key: 'auto', label: 'Automático' },
  { key: 'on', label: 'Siempre' },
  { key: 'off', label: 'Nunca' },
]

export default function ProfilePage() {
  const { user, capabilities, signOut } = useAuth()
  const { myShelters, updateOccupiedSpots } = useShelters()
  const { mode, setMode, active } = useApagon()
  const toast = useToast()
  const [form, setForm] = useState(false)
  const [activate, setActivate] = useState(false)
  if (!user) return null

  const initials = user.full_name.split(' ').slice(0, 2).map((w) => w[0]).join('')
  const locked = (
    <p className="flex items-center gap-2 rounded-control border-2 border-dashed border-linea p-3.5 text-[15px] text-tinta-suave">
      <Lock size={18} aria-hidden className="shrink-0" />Disponible desde los 18 años.
    </p>
  )
  const section = 'flex flex-col gap-3'
  const h2 = 'display-tight text-[18px]'

  return (
    <div className="pb-28 lg:pb-10">
      <PageHeader title="Tu perfil" />
      <div className="mx-auto grid max-w-5xl gap-6 p-4 lg:grid-cols-2 lg:p-6">
        <section className="flex flex-col gap-4 rounded-card bg-superficie p-5 lg:col-span-2" aria-label="Tus datos">
          <div className="flex items-center gap-4">
            <span className="display grid size-16 shrink-0 place-items-center rounded-full bg-guadua text-[24px] text-manglar">{initials}</span>
            <div className="min-w-0">
              <h2 className="display-tight text-[22px]">{user.full_name}</h2>
              <p className="flex items-center gap-1.5 truncate text-[15px] text-tinta-suave"><Mail size={15} aria-hidden />{user.email}</p>
              {user.phone && <p className="flex items-center gap-1.5 text-[15px] text-tinta-suave"><Phone size={15} aria-hidden />{user.phone}</p>}
            </div>
          </div>
          <RoleBadges user={user} hasShelter={myShelters.length > 0} />
        </section>

        <section className={section} aria-labelledby="h-alb">
          <div className="flex items-center justify-between gap-2">
            <h2 id="h-alb" className={h2}>
              {myShelters.length > 1 ? `Mis albergues (${myShelters.length})` : 'Mi albergue'}
            </h2>
            {user.is_adult && myShelters.length > 0 && (
              <Button variant="secondary" icon={Plus} onClick={() => setForm(true)}>
                Agregar otro
              </Button>
            )}
          </div>
          {myShelters.length > 0 ? (
            <div className="flex flex-col gap-3">
              {myShelters.map((shelter) => (
                <ShelterCard
                  key={shelter.id}
                  shelter={shelter}
                  onUpdateSpots={(n) => updateOccupiedSpots(shelter.id, n)}
                />
              ))}
            </div>
          ) : user.is_adult ? (
            <div className="rounded-card bg-superficie p-5">
              <p className="text-tinta-suave">Ofrece tu casa o inmueble como refugio temporal con ubicación GPS o marcada en el mapa.</p>
              <Button className="mt-3" icon={House} onClick={() => setForm(true)}>Registrar mi casa</Button>
            </div>
          ) : locked}
        </section>

        <section className={section} aria-labelledby="h-brig">
          <h2 id="h-brig" className={h2}>Brigadista</h2>
          {user.brigadier_certified ? (
            <div className="rounded-card bg-superficie p-5">
              <p className="mb-3 text-[15px] text-tinta-suave">Lo que declaraste:</p>
              <ul className="flex flex-wrap gap-2">
                {capabilities.map((c) => {
                  const { label, icon: Icon } = capabilityLabel(c.code)
                  return (
                    <li key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-brig-fondo px-3 py-1 text-[14px] text-brig-tinta">
                      <Icon size={15} aria-hidden />{label}{c.detail && <span className="opacity-80">: {c.detail}</span>}
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : user.is_adult ? (
            <div className="rounded-card bg-superficie p-5">
              <p className="text-tinta-suave">Haz la capacitación rápida y declara tus habilidades para recibir misiones.</p>
              <Button className="mt-3" variant="brigada" icon={HardHat} onClick={() => setActivate(true)}>Activar modo brigadista</Button>
            </div>
          ) : locked}
        </section>

        <CommunityImpact userId={user.id} isCertified={user.brigadier_certified} shelters={myShelters} />

        <section className={section} aria-labelledby="h-apagon">
          <h2 id="h-apagon" className={`${h2} flex items-center gap-2`}><Moon size={18} aria-hidden />Modo apagón</h2>
          <div className="rounded-card bg-superficie p-5">
            <p className="mb-3 text-[15px] text-tinta-suave">Pantalla oscura para ahorrar batería. En automático se activa sin señal y con menos de 30 % de batería.{active && ' Ahora está activo.'}</p>
            <div className="grid grid-cols-3 gap-1 rounded-control bg-superficie-2 p-1" role="radiogroup" aria-label="Modo apagón">
              {MODES.map(({ key, label }) => (
                <button key={key} type="button" role="radio" aria-checked={mode === key} onClick={() => setMode(key)}
                  className={`min-h-11 rounded-[9px] text-[15px] ${mode === key ? 'bg-superficie font-bold text-tinta ring-1 ring-linea' : 'text-tinta-suave'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="flex items-end lg:hidden">
          <Button variant="ghost" icon={LogOut} onClick={() => { void signOut(); toast('Sesión cerrada') }}>Cerrar sesión</Button>
        </section>
      </div>
      <ShelterFormModal open={form} onClose={() => setForm(false)} onDone={toast} />
      <BrigadierActivationModal open={activate} onClose={() => setActivate(false)} onDone={toast} />
    </div>
  )
}