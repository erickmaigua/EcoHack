import { useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../offline/dexieDb';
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
  const currentUserMeta = useLiveQuery(() => db.app_meta.get('current_user_id'), []);
  const currentUserId = currentUserMeta?.value ?? null;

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
    async (): Promise<UserProfile[]> =>
      db.users
        .filter((u) => u.role === 'brigadier' || u.brigadier_certified)
        .toArray(),
    [],
    [] as UserProfile[]
  );

  const publishOfficialAlert = useCallback(
    async (data: CreateAlertInput) => {
      if (!currentUserId) throw new Error('Sesión administrativa no encontrada.');
      await publishOfficialAlertAdmin(currentUserId, data);
    },
    [currentUserId]
  );

  const verifyOrSuspendShelter = useCallback(
    async (shelterId: string, action: 'verify' | 'close', reason: string) => {
      if (!currentUserId) throw new Error('Sesión administrativa no encontrada.');
      await verifyOrSuspendShelterAdmin(currentUserId, shelterId, action, reason);
    },
    [currentUserId]
  );

  const verifyOrSuspendBrigadier = useCallback(
    async (brigadierId: string, action: 'verify' | 'suspend', reason: string) => {
      if (!currentUserId) throw new Error('Sesión administrativa no encontrada.');
      await verifyOrSuspendBrigadierAdmin(currentUserId, brigadierId, action, reason);
    },
    [currentUserId]
  );

  const saveRiskZone = useCallback(
    async (data: UpsertRiskZoneInput, reason?: string) => {
      if (!currentUserId) throw new Error('Sesión administrativa no encontrada.');
      return upsertRiskZoneAdmin(currentUserId, data, reason);
    },
    [currentUserId]
  );

  const deleteRiskZone = useCallback(
    async (zoneId: string, reason: string) => {
      if (!currentUserId) throw new Error('Sesión administrativa no encontrada.');
      await deleteRiskZoneAdmin(currentUserId, zoneId, reason);
    },
    [currentUserId]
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