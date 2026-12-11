import {
  Accessibility,
  Ambulance,
  Construction,
  Cross,
  Droplet,
  Flashlight,
  HeartPulse,
  Mountain,
  PawPrint,
  Radio,
  Route,
  Soup,
  Truck,
  Users,
  Waves,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { AlertCategory, EquipmentCode, ServiceCode, Severity, SkillCode } from '../types/domain'

export const SERVICES: Record<ServiceCode, { label: string; icon: LucideIcon }> = {
  water: { label: 'Agua', icon: Droplet },
  backup_power: { label: 'Luz de respaldo', icon: Zap },
  first_aid: { label: 'Primeros auxilios', icon: Cross },
  accessibility: { label: 'Accesible', icon: Accessibility },
  pets_allowed: { label: 'Mascotas', icon: PawPrint },
  food: { label: 'Comida', icon: Soup },
}

export const CATEGORIES: Record<AlertCategory, { label: string; icon: LucideIcon }> = {
  flood: { label: 'Inundación', icon: Waves },
  landslide: { label: 'Deslizamiento', icon: Mountain },
  road_block: { label: 'Vía bloqueada', icon: Construction },
  medical: { label: 'Emergencia médica', icon: Ambulance },
}

export const SEVERITY: Record<Severity, { label: string; className: string }> = {
  1: { label: 'Precaución', className: 'bg-sev-1 text-[#10231F]' },
  2: { label: 'Alerta', className: 'bg-sev-2 text-[#10231F]' },
  3: { label: 'Emergencia', className: 'bg-sev-3 text-white' },
}

export const SKILLS: Record<SkillCode, { label: string; icon: LucideIcon }> = {
  first_aid: { label: 'Primeros auxilios', icon: HeartPulse },
  water_rescue: { label: 'Rescate acuático', icon: Waves },
  evacuation: { label: 'Evacuación', icon: Users },
  logistics: { label: 'Logística', icon: Route },
}

export const EQUIPMENT: Record<EquipmentCode, { label: string; icon: LucideIcon }> = {
  first_aid_kit: { label: 'Botiquín', icon: Cross },
  vehicle_4x4: { label: 'Vehículo 4x4', icon: Truck },
  flashlight_battery: { label: 'Linterna y baterías', icon: Flashlight },
  radio_comms: { label: 'Radio', icon: Radio },
  rescue_tools: { label: 'Herramientas de rescate', icon: Wrench },
}

/** Requisitos sugeridos por tipo de alerta, para filtrar misiones según lo que el brigadista declaró. */
export const NEEDS: Record<AlertCategory, (SkillCode | EquipmentCode)[]> = {
  flood: ['water_rescue', 'vehicle_4x4'],
  landslide: ['evacuation', 'rescue_tools'],
  road_block: ['logistics', 'vehicle_4x4'],
  medical: ['first_aid', 'first_aid_kit'],
}

export function capabilityLabel(code: SkillCode | EquipmentCode) {
  return (SKILLS as Record<string, { label: string; icon: LucideIcon }>)[code] ?? (EQUIPMENT as Record<string, { label: string; icon: LucideIcon }>)[code]
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export const km = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace('.', ',')} km`)

export function timeAgo(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`
}

/** Ubicación por defecto mientras no llega el GPS: centro de Santo Domingo. */
export const FALLBACK_LOCATION = { lat: -0.2530, lng: -79.1720 }
