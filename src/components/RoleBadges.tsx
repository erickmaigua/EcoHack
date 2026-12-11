import { HardHat, House, Shield, User } from 'lucide-react'
import type { UserProfile } from '../types/domain'
import { Tag } from './ui'

/** Etiquetas dinámicas del perfil (RF-02). */
export default function RoleBadges({ user, hasShelter }: { user: UserProfile; hasShelter: boolean }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Tus etiquetas">
      <li><Tag icon={User}>Ciudadano</Tag></li>
      {hasShelter && <li><Tag tone="ok" icon={House}>Albergue registrado</Tag></li>}
      {user.brigadier_certified && <li><Tag tone="brig" icon={HardHat}>Brigadista certificado</Tag></li>}
      {user.role === 'admin' && <li><Tag tone="oficial" icon={Shield}>Administrador</Tag></li>}
    </ul>
  )
}
