import { useCallback, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../offline/dexieDb';
import {
  createShelterOfflineFirst,
  updateShelterOccupiedSpotsOfflineFirst,
  checkInToShelterOfflineFirst,
  checkOutFromShelterOfflineFirst,
} from '../services/shelterService';
import type {
  ShelterWithServices,
  ShelterStay,
  CreateShelterInput,
  CheckInInput,
} from '../types/domain';

export function useShelters() {
  const currentUserMeta = useLiveQuery(() => db.app_meta.get('current_user_id'), []);
  const currentUserId = currentUserMeta?.value ?? null;

  const shelters = useLiveQuery(
    async (): Promise<ShelterWithServices[]> => {
      const [allShelters, allServices] = await Promise.all([
        db.shelters.toArray(),
        db.shelter_services.toArray(),
      ]);

      return allShelters.map((shelter) => ({
        ...shelter,
        services: allServices.filter((s) => s.shelter_id === shelter.id),
      }));
    },
    [],
    [] as ShelterWithServices[]
  );

  const myShelters = useMemo(
    () => (currentUserId ? shelters.filter((s) => s.user_id === currentUserId) : []),
    [shelters, currentUserId]
  );

  const myShelter = myShelters[0] ?? null;

  const myActiveStay = useLiveQuery(
    async (): Promise<ShelterStay | null> => {
      if (!currentUserId) return null;
      const stays = await db.shelter_stays
        .where('citizen_id')
        .equals(currentUserId)
        .filter((st) => st.status === 'active')
        .toArray();
      return stays[0] ?? null;
    },
    [currentUserId],
    null
  );

  const registerShelter = useCallback(
    async (data: CreateShelterInput) => {
      if (!currentUserId) throw new Error('Debes iniciar sesión primero.');
      await createShelterOfflineFirst(currentUserId, data);
    },
    [currentUserId]
  );

  const updateOccupiedSpots = useCallback(async (shelterId: string, newCount: number) => {
    await updateShelterOccupiedSpotsOfflineFirst(shelterId, newCount);
  }, []);

  const checkInToShelter = useCallback(
    async (data: CheckInInput) => {
      if (!currentUserId) throw new Error('Debes iniciar sesión primero.');
      await checkInToShelterOfflineFirst(currentUserId, data);
    },
    [currentUserId]
  );

  const checkOutFromShelter = useCallback(async (stayId: string) => {
    await checkOutFromShelterOfflineFirst(stayId);
  }, []);

  return {
    shelters,
    myShelters,
    myShelter,
    myActiveStay,
    registerShelter,
    updateOccupiedSpots,
    checkInToShelter,
    checkOutFromShelter,
  };
}