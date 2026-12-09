import { db, enqueueSync } from '../offline/dexieDb';
import { processSyncQueue } from '../offline/syncQueue';
import { createAlertOfflineFirst } from './alertService';
import type { AuditLog, CreateAlertInput } from '../types/domain';

async function assertAdmin(adminId: string): Promise<void> {
  const admin = await db.users.get(adminId);
  if (!admin || admin.role !== 'admin') {
    throw new Error('Acceso denegado: se requiere rol Administrador.');
  }
}

export async function publishOfficialAlertAdmin(
  adminId: string,
  input: CreateAlertInput
): Promise<void> {
  await assertAdmin(adminId);
  const createdAlert = await createAlertOfflineFirst(adminId, input, 'official');

  const log: AuditLog = {
    id: crypto.randomUUID(),
    admin_id: adminId,
    action: 'PUBLISH_OFFICIAL_ALERT',
    target_table: 'alerts',
    target_id: createdAlert.id,
    reason: input.message,
    created_at: new Date().toISOString(),
  };

  await db.audit_logs.put(log);
  await enqueueSync('audit_logs', 'upsert', log.id, log as unknown as Record<string, unknown>);
  void processSyncQueue();
}

export async function verifyOrSuspendShelterAdmin(
  adminId: string,
  shelterId: string,
  action: 'verify' | 'close',
  reason: string
): Promise<void> {
  await assertAdmin(adminId);
  const shelter = await db.shelters.get(shelterId);
  if (!shelter) throw new Error('Albergue no encontrado.');

  const updates =
    action === 'verify'
      ? { is_verified: true, updated_at: new Date().toISOString() }
      : { status: 'closed' as const, updated_at: new Date().toISOString() };

  const log: AuditLog = {
    id: crypto.randomUUID(),
    admin_id: adminId,
    action: action === 'verify' ? 'VERIFY_SHELTER' : 'SUSPEND_SHELTER',
    target_table: 'shelters',
    target_id: shelterId,
    reason: reason.trim() || null,
    created_at: new Date().toISOString(),
  };

  await db.transaction('rw', [db.shelters, db.audit_logs, db.sync_queue], async () => {
    await db.shelters.update(shelterId, updates);
    await enqueueSync('shelters', 'update', shelterId, updates);

    await db.audit_logs.put(log);
    await enqueueSync('audit_logs', 'upsert', log.id, log as unknown as Record<string, unknown>);
  });

  void processSyncQueue();
}