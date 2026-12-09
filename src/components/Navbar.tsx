import { House, LifeBuoy, Map, Shield, User, type LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

const TABS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Mapa', icon: Map },
  { to: '/albergues', label: 'Albergues', icon: House },
  { to: '/brigada', label: 'Brigada', icon: LifeBuoy },
  { to: '/perfil', label: 'Perfil', icon: User },
]

/** Pestañas abajo en el teléfono; barra lateral desde 1024px. Admin solo si role === 'admin'. */
export default function Navbar() {
  const { user } = useAuth()
  const tabs = user?.role === 'admin' ? [...TABS, { to: '/admin', label: 'Admin', icon: Shield }] : TABS

  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-linea bg-superficie pb-[env(safe-area-inset-bottom)] lg:inset-y-0 lg:left-0 lg:right-auto lg:w-60 lg:border-r lg:border-t-0 lg:pb-0"
    >
      <div className="hidden items-center gap-2 px-5 pb-6 pt-7 lg:flex">
        <span className="grid size-9 place-items-center rounded-control bg-guadua text-manglar"><House size={18} aria-hidden /></span>
        <span className="display text-2xl">Minga</span>
      </div>
      <ul className="grid lg:flex lg:flex-col lg:gap-1 lg:px-3" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0,1fr))` }}>
        {tabs.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `group flex min-h-16 flex-col items-center justify-center gap-1 text-[12.5px] lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-control lg:px-3 lg:text-base ${isActive ? 'font-bold text-tinta lg:bg-superficie-2' : 'text-tinta-suave hover:text-tinta'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`grid h-7 w-14 place-items-center rounded-full transition-colors lg:w-auto ${isActive ? 'bg-guadua text-manglar lg:bg-transparent lg:text-principal' : ''}`}>
                    <Icon size={20} aria-hidden />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
