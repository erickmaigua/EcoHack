import Dexie, { type Table } from 'dexie';
import type {
  UserProfile,
  Shelter,
  ShelterService,
  ShelterStay,
  Alert,
  BrigadierMission,
  BrigadierCourse,
  BrigadierCapability,
  RiskZone,
  AuditLog,
  SyncQueueItem,
} from '../types/domain';

export interface AppMeta {
  key: string;
  value: string;
}

export class EcoHackOfflineDB extends Dexie {
  users!: Table<UserProfile, string>;
  shelters!: Table<Shelter, string>;
  shelter_services!: Table<ShelterService, string>;
  shelter_stays!: Table<ShelterStay, string>;
  alerts!: Table<Alert, string>;
  brigadier_missions!: Table<BrigadierMission, string>;
  brigadier_courses!: Table<BrigadierCourse, string>;
  brigadier_capabilities!: Table<BrigadierCapability, string>;
  risk_zones!: Table<RiskZone, string>;
  audit_logs!: Table<AuditLog, string>;
  sync_queue!: Table<SyncQueueItem, string>;
  app_meta!: Table<AppMeta, string>;

  constructor() {
    super('EcoHackOfflineDB');

    this.version(1).stores({
      users: 'id, email, role, is_adult',
      shelters: 'id, user_id, status, is_verified',
      shelter_services: 'id, shelter_id, service_code, [shelter_id+service_code]',
      shelter_stays: 'id, shelter_id, citizen_id, status',
      alerts: 'id, user_id, origin_type, category, severity, status, created_at',
      brigadier_missions: 'id, alert_id, brigadier_id, mission_status',
      brigadier_courses: 'id, user_id',
      brigadier_capabilities: 'id, user_id, capability_type, code',
      risk_zones: 'id, province, canton, risk_level',
      audit_logs: 'id, admin_id, target_table, created_at',
      sync_queue: 'id, table, created_at',
      app_meta: 'key',
    });
  }
}

export const db = new EcoHackOfflineDB();

export async function enqueueSync(
  table: SyncQueueItem['table'],
  operation: SyncQueueItem['operation'],
  recordId: string,
  payload: Record<string, unknown>
): Promise<void> {
  await db.sync_queue.put({
    id: crypto.randomUUID(),
    table,
    operation,
    record_id: recordId,
    payload,
    created_at: new Date().toISOString(),
    retries: 0,
  });
}