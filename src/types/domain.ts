import type { ShelterType } from './shelterTypes';

export type { ShelterType };

export type UserRole = 'citizen' | 'brigadier' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  birth_date: string; // YYYY-MM-DD
  is_adult: boolean;
  role: UserRole;
  brigadier_certified: boolean;
  created_at: string;
}

export type ShelterStatus = 'open' | 'full' | 'closed';

export type ShelterServiceCode =
  | 'water'
  | 'backup_power'
  | 'first_aid'
  | 'accessibility'
  | 'pets_allowed'
  | 'food';

export type ServiceCode = ShelterServiceCode;

export type Severity = 1 | 2 | 3;

export type SkillCode =
  | 'first_aid'
  | 'water_rescue'
  | 'evacuation'
  | 'logistics';

export type EquipmentCode =
  | 'first_aid_kit'
  | 'vehicle_4x4'
  | 'flashlight_battery'
  | 'radio_comms'
  | 'rescue_tools';

export interface Shelter {
  id: string;
  user_id: string;
  title: string;
  address_reference: string;
  lat: number;
  lng: number;
  /** Ausente o null en los albergues registrados antes de existir el tipo. */
  shelter_type?: ShelterType | null;
  total_capacity: number;
  occupied_spots: number;
  is_owner_or_authorized: boolean;
  is_verified: boolean;
  status: ShelterStatus;
  updated_at: string;
}

export interface ShelterService {
  id: string;
  shelter_id: string;
  service_code: ShelterServiceCode;
  notes?: string | null;
}

export interface ShelterWithServices extends Shelter {
  services: ShelterService[];
}

export interface ShelterStay {
  id: string;
  shelter_id: string;
  citizen_id: string;
  people_count: number;
  special_needs?: string | null;
  status: 'active' | 'checked_out';
  checked_in_at: string;
  checked_out_at?: string | null;
  incident_status?: 'pending' | 'no_incident' | 'incident_reported';
}

export type AlertOriginType = 'community' | 'official';
export type AlertCategory = 'flood' | 'landslide' | 'road_block' | 'medical';
export type AlertStatus = 'pending' | 'in_progress' | 'resolved';

export interface Alert {
  id: string;
  user_id: string;
  origin_type: AlertOriginType;
  category: AlertCategory;
  severity: Severity;
  message: string; // Máx 140 caracteres (< 2 KB)
  lat: number;
  lng: number;
  status: AlertStatus;
  created_at: string;
}

export type MissionStatus = 'accepted' | 'on_way' | 'resolved' | 'cancelled';

export interface BrigadierMission {
  id: string;
  alert_id: string;
  brigadier_id: string;
  mission_status: MissionStatus;
  field_notes?: string | null;
  accepted_at: string;
  on_way_at?: string | null;
  resolved_at?: string | null;
}

export interface BrigadierCourse {
  id: string;
  user_id: string;
  score: number;
  passed: boolean;
  completed_at: string;
}

export interface BrigadierCapability {
  id: string;
  user_id: string;
  capability_type: 'skill' | 'equipment';
  code: SkillCode | EquipmentCode;
  detail?: string | null;
}

export interface RiskZone {
  id: string;
  province: string;
  canton: string;
  zone_name: string;
  hazard_type: string;
  risk_level: Severity;
  lat?: number | null;
  lng?: number | null;
  geojson_polygon?: unknown;
  updated_at: string;
}

export interface UpsertRiskZoneInput {
  id?: string;
  province: string;
  canton: string;
  zone_name: string;
  hazard_type: string;
  risk_level: Severity;
  lat?: number | null;
  lng?: number | null;
  geojson_polygon?: unknown;
}

export interface AuditLog {
  id: string;
  admin_id: string;
  action: string;
  target_table: string;
  target_id: string;
  reason?: string | null;
  created_at: string;
}

export interface CreateShelterInput {
  title: string;
  address_reference: string;
  lat: number;
  lng: number;
  shelter_type: ShelterType;
  total_capacity: number;
  is_owner_or_authorized: boolean;
  services: {
    service_code: ShelterServiceCode;
    notes?: string;
  }[];
}

export interface CheckInInput {
  shelter_id: string;
  people_count: number;
  special_needs?: string;
}

export interface CreateAlertInput {
  category: AlertCategory;
  severity: Severity;
  message: string;
  lat: number;
  lng: number;
}

export interface CapabilityInput {
  capability_type: 'skill' | 'equipment';
  code: SkillCode | EquipmentCode;
  detail?: string;
}

export interface SyncQueueItem {
  id: string;
  table:
    | 'users'
    | 'shelters'
    | 'shelter_services'
    | 'shelter_stays'
    | 'alerts'
    | 'brigadier_missions'
    | 'brigadier_courses'
    | 'brigadier_capabilities'
    | 'risk_zones'
    | 'audit_logs';
  operation: 'upsert' | 'update' | 'delete';
  record_id: string;
  payload: Record<string, unknown>;
  created_at: string;
  retries: number;
  last_error?: string;
}