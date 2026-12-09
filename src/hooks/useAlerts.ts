import { useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../offline/dexieDb';
import { createAlertOfflineFirst } from '../services/alertService';
import {
  submitBrigadierCertificationOfflineFirst,
  acceptMissionOfflineFirst,
  updateMissionProgressOfflineFirst,
} from '../services/brigadierService';
import type {
  Alert,
  BrigadierMission,
  CreateAlertInput,
  CapabilityInput,
} from '../types/domain';

export function useAlerts() {
  const currentUserMeta = useLiveQuery(() => db.app_meta.get('current_user_id'), []);
  const currentUserId = currentUserMeta?.value ?? null;

  const alerts = useLiveQuery(
    async (): Promise<Alert[]> => db.alerts.orderBy('created_at').reverse().toArray(),
    [],
    [] as Alert[]
  );

  const missions = useLiveQuery(
    async (): Promise<BrigadierMission[]> => db.brigadier_missions.toArray(),
    [],
    [] as BrigadierMission[]
  );

  const createAlert = useCallback(
    async (data: CreateAlertInput) => {
      if (!currentUserId) throw new Error('Debes iniciar sesión primero.');
      await createAlertOfflineFirst(currentUserId, data, 'community');
    },
    [currentUserId]
  );

  const submitBrigadierCertification = useCallback(
    async (data: { score: number; capabilities: CapabilityInput[] }) => {
      if (!currentUserId) throw new Error('Debes iniciar sesión primero.');
      await submitBrigadierCertificationOfflineFirst(
        currentUserId,
        data.score,
        data.capabilities
      );
    },
    [currentUserId]
  );

  const acceptMission = useCallback(
    async (alertId: string) => {
      if (!currentUserId) throw new Error('Debes iniciar sesión primero.');
      await acceptMissionOfflineFirst(currentUserId, alertId);
    },
    [currentUserId]
  );

  const updateMissionProgress = useCallback(
    async (missionId: string, status: 'on_way' | 'resolved', fieldNotes: string) => {
      await updateMissionProgressOfflineFirst(missionId, status, fieldNotes);
    },
    []
  );

  return {
    alerts,
    missions,
    createAlert,
    submitBrigadierCertification,
    acceptMission,
    updateMissionProgress,
  };
}