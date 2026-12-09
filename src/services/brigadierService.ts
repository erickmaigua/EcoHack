import { db, enqueueSync } from '../offline/dexieDb';
import { processSyncQueue } from '../offline/syncQueue';
import type {
  BrigadierCourse,
  BrigadierCapability,
  BrigadierMission,
  CapabilityInput,
} from '../types/domain';

export async function submitBrigadierCertificationOfflineFirst(
  userId: string,
  score: number,
  capabilities: CapabilityInput[]
): Promise<void> {
  const user = await db.users.get(userId);
  if (!user || !user.is_adult) {
    throw new Error('Debes ser mayor de 18 años para activar el rol de brigadista.');
  }
  if (score < 80) {
    throw new Error('Necesitas al menos 80% en la evaluación para certificarte como brigadista.');
  }
  if (!capabilities.length) {
    throw new Error('Debes declarar al menos una habilidad o equipo disponible.');
  }

  const now = new Date().toISOString();
  const course: BrigadierCourse = {
    id: crypto.randomUUID(),
    user_id: userId,
    score,
    passed: true,
    completed_at: now,
  };

  const capRecords: BrigadierCapability[] = capabilities.map((cap) => ({
    id: crypto.randomUUID(),
    user_id: userId,
    capability_type: cap.capability_type,
    code: cap.code,
    detail: cap.detail?.trim() || null,
  }));

  await db.transaction(
    'rw',
    [db.brigadier_courses, db.brigadier_capabilities, db.users, db.sync_queue],
    async () => {
      await db.brigadier_courses.put(course);
      await enqueueSync(
        'brigadier_courses',
        'upsert',
        course.id,
        course as unknown as Record<string, unknown>
      );

      for (const cap of capRecords) {
        await db.brigadier_capabilities.put(cap);
        await enqueueSync(
          'brigadier_capabilities',
          'upsert',
          cap.id,
          cap as unknown as Record<string, unknown>
        );
      }

      const nextRole = user.role === 'admin' ? 'admin' : 'brigadier';
      await db.users.update(userId, {
        role: nextRole,
        brigadier_certified: true,
      });

      await enqueueSync('users', 'update', userId, {
        role: nextRole,
        brigadier_certified: true,
      });
    }
  );

  void processSyncQueue();
}

export async function acceptMissionOfflineFirst(
  brigadierId: string,
  alertId: string
): Promise<void> {
  const user = await db.users.get(brigadierId);
  if (!user || (!user.brigadier_certified && user.role !== 'admin')) {
    throw new Error('Solo brigadistas certificados pueden aceptar misiones.');
  }

  const mission: BrigadierMission = {
    id: crypto.randomUUID(),
    alert_id: alertId,
    brigadier_id: brigadierId,
    mission_status: 'accepted',
    field_notes: null,
    accepted_at: new Date().toISOString(),
  };

  await db.transaction(
    'rw',
    [db.brigadier_missions, db.alerts, db.sync_queue],
    async () => {
      await db.brigadier_missions.put(mission);
      await enqueueSync(
        'brigadier_missions',
        'upsert',
        mission.id,
        mission as unknown as Record<string, unknown>
      );

      await db.alerts.update(alertId, { status: 'in_progress' });
      await enqueueSync('alerts', 'update', alertId, { status: 'in_progress' });
    }
  );

  void processSyncQueue();
}

export async function updateMissionProgressOfflineFirst(
  missionId: string,
  status: 'on_way' | 'resolved',
  fieldNotes: string
): Promise<void> {
  const mission = await db.brigadier_missions.get(missionId);
  if (!mission) throw new Error('Misión no encontrada.');

  const now = new Date().toISOString();
  const patch: Partial<BrigadierMission> = {
    mission_status: status,
    field_notes: fieldNotes.trim().slice(0, 200),
    ...(status === 'on_way' ? { on_way_at: now } : { resolved_at: now }),
  };

  await db.transaction(
    'rw',
    [db.brigadier_missions, db.alerts, db.sync_queue],
    async () => {
      await db.brigadier_missions.update(missionId, patch);
      await enqueueSync('brigadier_missions', 'update', missionId, patch);

      if (status === 'resolved') {
        await db.alerts.update(mission.alert_id, { status: 'resolved' });
        await enqueueSync('alerts', 'update', mission.alert_id, { status: 'resolved' });
      }
    }
  );

  void processSyncQueue();
}