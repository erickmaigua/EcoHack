import { useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../offline/dexieDb';
import {
  publishOfficialAlertAdmin,
  verifyOrSuspendShelterAdmin,
} from '../services/adminService';
import type { AuditLog, RiskZone, CreateAlertInput } from '../types/domain';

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

  return {
    auditLogs,
    riskZones,
    publishOfficialAlert,
    verifyOrSuspendShelter,
  };
}