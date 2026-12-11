import { useCallback, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../offline/dexieDb';
import { supabase } from '../services/supabaseClient';
import { useAuth } from './useAuth';
import {
  createShelterOfflineFirst,
  updateShelterOccupiedSpotsOfflineFirst,
  checkInToShelterOfflineFirst,
  checkOutFromShelterOfflineFirst,
} from '../services/shelterService';
import type {
  Shelter,
  ShelterWithServices,
  ShelterStay,
  CreateShelterInput,
  CheckInInput,
} from '../types/domain';

export function useShelters() {
  const { user } = useAuth();
  const currentUserMeta = useLiveQuery(() => db.app_meta.get('current_user_id'), []);
  const currentUserId = user?.id ?? currentUserMeta?.value ?? null;

  const resolveUserId = useCallback(async (): Promise<string> => {
    if (currentUserId) return currentUserId;

    const meta = await db.app_meta.get('current_user_id');
    if (meta?.value) return meta.value;

    const { data } = await supabase.auth.getSession();
    const sessionUserId = data.session?.user?.id;
    if (sessionUserId) {
      await db.app_meta.put({ key: 'current_user_id', value: sessionUserId });
      return sessionUserId;
    }

    throw new Error('Debes iniciar sesión primero.');
  }, [currentUserId]);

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
    async (data: CreateShelterInput): Promise<Shelter> => {
      const uid = await resolveUserId();
      return createShelterOfflineFirst(uid, data);
    },
    [resolveUserId]
  );

  const updateOccupiedSpots = useCallback(async (shelterId: string, newCount: number) => {
    await updateShelterOccupiedSpotsOfflineFirst(shelterId, newCount);
  }, []);

  const checkInToShelter = useCallback(
    async (data: CheckInInput) => {
      const uid = await resolveUserId();
      await checkInToShelterOfflineFirst(uid, data);
    },
    [resolveUserId]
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