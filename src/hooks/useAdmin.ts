import { useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../offline/dexieDb';
import { supabase } from '../services/supabaseClient';
import { useAuth } from './useAuth';
import {
  publishOfficialAlertAdmin,
  verifyOrSuspendShelterAdmin,
  verifyOrSuspendBrigadierAdmin,
  upsertRiskZoneAdmin,
  deleteRiskZoneAdmin,
} from '../services/adminService';
import type {
  AuditLog,
  RiskZone,
  CreateAlertInput,
  UpsertRiskZoneInput,
  UserProfile,
} from '../types/domain';

export function useAdmin() {
  const { user } = useAuth();
  const currentUserMeta = useLiveQuery(() => db.app_meta.get('current_user_id'), []);
  const currentUserId = user?.id ?? currentUserMeta?.value ?? null;

  const resolveAdminId = useCallback(async (): Promise<string> => {
    if (currentUserId) return currentUserId;

    const meta = await db.app_meta.get('current_user_id');
    if (meta?.value) return meta.value;

    const { data } = await supabase.auth.getSession();
    const sessionUserId = data.session?.user?.id;
    if (sessionUserId) {
      await db.app_meta.put({ key: 'current_user_id', value: sessionUserId });
      return sessionUserId;
    }

    throw new Error('No se pudo validar tu sesión de administrador. Vuelve a iniciar sesión.');
  }, [currentUserId]);

  const auditLogs = useLiveQuery(
    async (): Promise<AuditLog[]> => db.audit_logs.orderBy('created_at').reverse().toArray(),
    [],
    [] as AuditLog[]
  );

  const riskZones = useLiveQuery(
    async (): Promise<RiskZone[]> => db.risk_zones.toArray(),
    [],
    [] as RiskZone[]
  );

  const brigadiers = useLiveQuery(
    async (): Promise<UserProfile[]> => {
      const [courses, capabilities, users] = await Promise.all([
        db.brigadier_courses.toArray(),
        db.brigadier_capabilities.toArray(),
        db.users.toArray(),
      ]);

      const applicantIds = new Set<string>([
        ...courses.map((c) => c.user_id),
        ...capabilities.map((c) => c.user_id),
      ]);

      return users.filter(
        (u) =>
          u.role !== 'admin' &&
          u.is_adult &&
          (u.role === 'brigadier' || u.brigadier_certified || applicantIds.has(u.id))
      );
    },
    [],
    [] as UserProfile[]
  );

  const publishOfficialAlert = useCallback(
    async (data: CreateAlertInput) => {
      const adminId = await resolveAdminId();
      await publishOfficialAlertAdmin(adminId, data);
    },
    [resolveAdminId]
  );

  const verifyOrSuspendShelter = useCallback(
    async (shelterId: string, action: 'verify' | 'close', reason: string) => {
      const adminId = await resolveAdminId();
      await verifyOrSuspendShelterAdmin(adminId, shelterId, action, reason);
    },
    [resolveAdminId]
  );

  const verifyOrSuspendBrigadier = useCallback(
    async (brigadierId: string, action: 'verify' | 'suspend', reason: string) => {
      const adminId = await resolveAdminId();
      await verifyOrSuspendBrigadierAdmin(adminId, brigadierId, action, reason);
    },
    [resolveAdminId]
  );

  const saveRiskZone = useCallback(
    async (data: UpsertRiskZoneInput, reason?: string) => {
      const adminId = await resolveAdminId();
      return upsertRiskZoneAdmin(adminId, data, reason);
    },
    [resolveAdminId]
  );

  const deleteRiskZone = useCallback(
    async (zoneId: string, reason: string) => {
      const adminId = await resolveAdminId();
      await deleteRiskZoneAdmin(adminId, zoneId, reason);
    },
    [resolveAdminId]
  );

  return {
    auditLogs,
    riskZones,
    brigadiers,
    publishOfficialAlert,
    verifyOrSuspendShelter,
    verifyOrSuspendBrigadier,
    saveRiskZone,
    deleteRiskZone,
  };
}