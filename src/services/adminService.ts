import { db, enqueueSync } from '../offline/dexieDb';
import { processSyncQueue } from '../offline/syncQueue';
import { createAlertOfflineFirst } from './alertService';
import { supabase } from './supabaseClient';
import type {
  AuditLog,
  CreateAlertInput,
  RiskZone,
  UpsertRiskZoneInput,
  UserProfile,
} from '../types/domain';

function isValidPosition(pos: unknown): pos is [number, number] {
  if (!Array.isArray(pos) || pos.length < 2) return false;
  const [lng, lat] = pos;
  return (
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180 &&
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90
  );
}

function isValidLinearRing(ring: unknown): boolean {
  if (!Array.isArray(ring) || ring.length < 4) return false;
  if (!ring.every(isValidPosition)) return false;
  const first = ring[0] as [number, number];
  const last = ring[ring.length - 1] as [number, number];
  return first[0] === last[0] && first[1] === last[1];
}

function isValidPolygonRings(rings: unknown): boolean {
  return Array.isArray(rings) && rings.length > 0 && rings.every(isValidLinearRing);
}

export function isValidGeoJsonGeometry(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;

  if (obj.type === 'Polygon') {
    return isValidPolygonRings(obj.coordinates);
  }
  if (obj.type === 'MultiPolygon') {
    return (
      Array.isArray(obj.coordinates) &&
      obj.coordinates.length > 0 &&
      obj.coordinates.every(isValidPolygonRings)
    );
  }
  if (obj.type === 'Feature') {
    return isValidGeoJsonGeometry(obj.geometry);
  }
  if (obj.type === 'FeatureCollection') {
    return (
      Array.isArray(obj.features) &&
      obj.features.length > 0 &&
      obj.features.every(isValidGeoJsonGeometry)
    );
  }
  return false;
}

async function assertAdmin(adminId: string): Promise<void> {
  let admin = await db.users.get(adminId);

  if (!admin && navigator.onLine) {
    const { data } = await supabase
      .from('users')
      .select('*')
      .eq('id', adminId)
      .maybeSingle();
    if (data) {
      admin = data as UserProfile;
      await db.users.put(admin);
    }
  }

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

export async function verifyOrSuspendBrigadierAdmin(
  adminId: string,
  brigadierId: string,
  action: 'verify' | 'suspend',
  reason: string
): Promise<void> {
  await assertAdmin(adminId);

  const targetUser = await db.users.get(brigadierId);
  if (!targetUser) throw new Error('Usuario no encontrado.');
  if (targetUser.role === 'admin') {
    throw new Error('No se puede modificar el estado de brigadista de un administrador.');
  }
  if (action === 'verify' && !targetUser.is_adult) {
    throw new Error('Solo mayores de 18 años pueden ser verificados como brigadistas.');
  }

  const updates =
    action === 'verify'
      ? { role: 'brigadier' as const, brigadier_certified: true }
      : { role: 'citizen' as const, brigadier_certified: false };

  const log: AuditLog = {
    id: crypto.randomUUID(),
    admin_id: adminId,
    action: action === 'verify' ? 'VERIFY_BRIGADIER' : 'SUSPEND_BRIGADIER',
    target_table: 'users',
    target_id: brigadierId,
    reason: reason.trim() || null,
    created_at: new Date().toISOString(),
  };

  await db.transaction('rw', [db.users, db.audit_logs, db.sync_queue], async () => {
    await db.users.update(brigadierId, updates);
    await enqueueSync('users', 'update', brigadierId, updates);

    await db.audit_logs.put(log);
    await enqueueSync('audit_logs', 'upsert', log.id, log as unknown as Record<string, unknown>);
  });

  void processSyncQueue();
}

export async function upsertRiskZoneAdmin(
  adminId: string,
  input: UpsertRiskZoneInput,
  reason?: string
): Promise<RiskZone> {
  await assertAdmin(adminId);

  const province = input.province.trim();
  const canton = input.canton.trim();
  const zoneName = input.zone_name.trim();
  const hazardType = input.hazard_type.trim();

  if (!province || !canton || !zoneName || !hazardType) {
    throw new Error('Provincia, cantón, nombre de zona y tipo de amenaza son obligatorios.');
  }
  if (![1, 2, 3].includes(input.risk_level)) {
    throw new Error('El nivel de riesgo debe ser 1, 2 o 3.');
  }

  const existing = input.id ? await db.risk_zones.get(input.id) : undefined;
  const resolvedLat = input.lat !== undefined ? input.lat : (existing?.lat ?? null);
  const resolvedLng = input.lng !== undefined ? input.lng : (existing?.lng ?? null);
  const resolvedPolygon =
    input.geojson_polygon !== undefined
      ? input.geojson_polygon
      : (existing?.geojson_polygon ?? null);

  if (resolvedPolygon !== null && !isValidGeoJsonGeometry(resolvedPolygon)) {
    throw new Error(
      'El GeoJSON debe ser un Polygon, MultiPolygon o Feature válido con anillos cerrados [lng, lat].'
    );
  }

  const hasValidCoords =
    typeof resolvedLat === 'number' &&
    Number.isFinite(resolvedLat) &&
    resolvedLat >= -90 &&
    resolvedLat <= 90 &&
    typeof resolvedLng === 'number' &&
    Number.isFinite(resolvedLng) &&
    resolvedLng >= -180 &&
    resolvedLng <= 180;
  const hasValidPolygon = isValidGeoJsonGeometry(resolvedPolygon);

  if (!hasValidPolygon && !hasValidCoords) {
    throw new Error(
      'La zona debe incluir un polígono GeoJSON oficial/validado o coordenadas válidas (latitud y longitud) para mostrarse en el mapa.'
    );
  }

  const zone: RiskZone = {
    id: existing?.id ?? input.id ?? crypto.randomUUID(),
    province,
    canton,
    zone_name: zoneName,
    hazard_type: hazardType,
    risk_level: input.risk_level,
    lat: resolvedLat,
    lng: resolvedLng,
    geojson_polygon: resolvedPolygon,
    updated_at: new Date().toISOString(),
  };

  const log: AuditLog = {
    id: crypto.randomUUID(),
    admin_id: adminId,
    action: existing ? 'UPDATE_RISK_ZONE' : 'CREATE_RISK_ZONE',
    target_table: 'risk_zones',
    target_id: zone.id,
    reason: reason?.trim() || `${zone.zone_name} (${zone.canton})`,
    created_at: new Date().toISOString(),
  };

  await db.transaction('rw', [db.risk_zones, db.audit_logs, db.sync_queue], async () => {
    await db.risk_zones.put(zone);
    await enqueueSync('risk_zones', 'upsert', zone.id, zone as unknown as Record<string, unknown>);

    await db.audit_logs.put(log);
    await enqueueSync('audit_logs', 'upsert', log.id, log as unknown as Record<string, unknown>);
  });

  void processSyncQueue();
  return zone;
}

export async function deleteRiskZoneAdmin(
  adminId: string,
  zoneId: string,
  reason: string
): Promise<void> {
  await assertAdmin(adminId);

  const existing = await db.risk_zones.get(zoneId);
  if (!existing) throw new Error('Zona de riesgo no encontrada.');

  const log: AuditLog = {
    id: crypto.randomUUID(),
    admin_id: adminId,
    action: 'DELETE_RISK_ZONE',
    target_table: 'risk_zones',
    target_id: zoneId,
    reason: reason.trim() || existing.zone_name,
    created_at: new Date().toISOString(),
  };

  await db.transaction('rw', [db.risk_zones, db.audit_logs, db.sync_queue], async () => {
    await db.risk_zones.delete(zoneId);
    await enqueueSync('risk_zones', 'delete', zoneId, { id: zoneId });

    await db.audit_logs.put(log);
    await enqueueSync('audit_logs', 'upsert', log.id, log as unknown as Record<string, unknown>);
  });

  void processSyncQueue();
}