import { db, enqueueSync } from '../offline/dexieDb';
import { processSyncQueue } from '../offline/syncQueue';
import type {
  Shelter,
  ShelterService,
  ShelterStay,
  CreateShelterInput,
  CheckInInput,
  UserProfile,
} from '../types/domain';
import { capacityError, isShelterType } from '../types/shelterTypes';

export const MIN_SHELTER_CAPACITY = 1;
export const MAX_SHELTER_CAPACITY = 250;
const DUPLICATE_SHELTER_RADIUS_METERS = 30;

export function isWithinEcuadorBounds(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -5.2 &&
    lat <= 1.7 &&
    lng >= -92.2 &&
    lng <= -75.0
  );
}

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Verificación automática de integridad para evitar cuellos de botella en emergencias:
 * valida identidad adulta con teléfono de contacto, ubicación real en Ecuador,
 * referencia detallada y al menos un servicio esencial declarado.
 */
export function evaluateShelterAutoVerification(
  user: UserProfile,
  input: CreateShelterInput
): boolean {
  const hasPhone = Boolean(user.phone && user.phone.replace(/\D/g, '').length >= 7);
  const hasDetailedReference = input.address_reference.trim().length >= 8;
  const hasRealisticCapacity =
    isShelterType(input.shelter_type) &&
    capacityError(input.total_capacity, input.shelter_type) === null;
  const hasEssentialService =
    input.services.length >= 1 || user.brigadier_certified || user.role === 'admin';

  return (
    user.is_adult &&
    input.is_owner_or_authorized &&
    isWithinEcuadorBounds(input.lat, input.lng) &&
    hasPhone &&
    hasDetailedReference &&
    hasRealisticCapacity &&
    hasEssentialService
  );
}

export async function createShelterOfflineFirst(
  userId: string,
  input: CreateShelterInput
): Promise<Shelter> {
  const user = await db.users.get(userId);
  if (!user || !user.is_adult) {
    throw new Error('Debes ser mayor de 18 años para registrar un albergue.');
  }
  if (!input.is_owner_or_authorized) {
    throw new Error('Debes aceptar la declaración jurada de propiedad o autorización.');
  }
  if (!isShelterType(input.shelter_type)) {
    throw new Error('Debes elegir el tipo de inmueble.');
  }
  const invalidCapacity = capacityError(input.total_capacity, input.shelter_type);
  if (invalidCapacity) {
    throw new Error(invalidCapacity);
  }
  if (!isWithinEcuadorBounds(input.lat, input.lng)) {
    throw new Error('Las coordenadas del inmueble deben ubicarse dentro de Ecuador.');
  }

  const existingShelters = await db.shelters.toArray();
  const duplicate = existingShelters.find(
    (s) =>
      s.status !== 'closed' &&
      s.user_id !== userId &&
      calculateDistanceMeters(s.lat, s.lng, input.lat, input.lng) <
        DUPLICATE_SHELTER_RADIUS_METERS
  );
  if (duplicate) {
    throw new Error(
      'Ya existe un albergue activo registrado en esta misma ubicación por otro responsable.'
    );
  }

  const autoVerified = evaluateShelterAutoVerification(user, input);
  const shelterId = crypto.randomUUID();
  const now = new Date().toISOString();

  const shelter: Shelter = {
    id: shelterId,
    user_id: userId,
    title: input.title.trim(),
    address_reference: input.address_reference.trim(),
    lat: input.lat,
    lng: input.lng,
    shelter_type: input.shelter_type,
    total_capacity: input.total_capacity,
    occupied_spots: 0,
    is_owner_or_authorized: true,
    is_verified: autoVerified,
    status: 'open',
    updated_at: now,
  };

  const services: ShelterService[] = input.services.map((srv) => ({
    id: crypto.randomUUID(),
    shelter_id: shelterId,
    service_code: srv.service_code,
    notes: srv.notes?.trim() || null,
  }));

  await db.transaction('rw', [db.shelters, db.shelter_services, db.sync_queue], async () => {
    await db.shelters.put(shelter);
    await enqueueSync('shelters', 'upsert', shelter.id, {
      ...shelter,
      geom: `POINT(${shelter.lng} ${shelter.lat})`,
    });

    for (const srv of services) {
      await db.shelter_services.put(srv);
      await enqueueSync(
        'shelter_services',
        'upsert',
        srv.id,
        srv as unknown as Record<string, unknown>
      );
    }
  });

  void processSyncQueue();
  return shelter;
}

export async function updateShelterOccupiedSpotsOfflineFirst(
  shelterId: string,
  newCount: number
): Promise<void> {
  const shelter = await db.shelters.get(shelterId);
  if (!shelter) throw new Error('Albergue no encontrado.');

  const clamped = Math.max(0, Math.min(shelter.total_capacity, newCount));
  const nextStatus =
    shelter.status === 'closed'
      ? 'closed'
      : clamped >= shelter.total_capacity
        ? 'full'
        : 'open';

  const updated: Shelter = {
    ...shelter,
    occupied_spots: clamped,
    status: nextStatus,
    updated_at: new Date().toISOString(),
  };

  await db.shelters.put(updated);
  await enqueueSync('shelters', 'update', shelterId, {
    occupied_spots: updated.occupied_spots,
    status: updated.status,
    updated_at: updated.updated_at,
  });

  void processSyncQueue();
}

export async function checkInToShelterOfflineFirst(
  citizenId: string,
  input: CheckInInput
): Promise<void> {
  const shelter = await db.shelters.get(input.shelter_id);
  if (!shelter) throw new Error('Albergue no encontrado.');
  if (shelter.status !== 'open') {
    throw new Error('Este albergue no admite ingresos en este momento.');
  }
  if (shelter.occupied_spots + input.people_count > shelter.total_capacity) {
    throw new Error('No hay suficientes cupos disponibles en este albergue.');
  }

  const stay: ShelterStay = {
    id: crypto.randomUUID(),
    shelter_id: input.shelter_id,
    citizen_id: citizenId,
    people_count: input.people_count,
    special_needs: input.special_needs?.trim() || null,
    status: 'active',
    checked_in_at: new Date().toISOString(),
    checked_out_at: null,
  };

  await db.transaction('rw', [db.shelter_stays, db.shelters, db.sync_queue], async () => {
    await db.shelter_stays.put(stay);
    await enqueueSync('shelter_stays', 'upsert', stay.id, stay as unknown as Record<string, unknown>);
  });

  await updateShelterOccupiedSpotsOfflineFirst(
    shelter.id,
    shelter.occupied_spots + input.people_count
  );
}

export async function checkOutFromShelterOfflineFirst(stayId: string): Promise<void> {
  const stay = await db.shelter_stays.get(stayId);
  if (!stay || stay.status !== 'active') return;

  const now = new Date().toISOString();
  await db.shelter_stays.update(stayId, {
    status: 'checked_out',
    checked_out_at: now,
  });

  await enqueueSync('shelter_stays', 'update', stayId, {
    status: 'checked_out',
    checked_out_at: now,
  });

  const shelter = await db.shelters.get(stay.shelter_id);
  if (shelter) {
    await updateShelterOccupiedSpotsOfflineFirst(
      shelter.id,
      Math.max(0, shelter.occupied_spots - stay.people_count)
    );
  }
}