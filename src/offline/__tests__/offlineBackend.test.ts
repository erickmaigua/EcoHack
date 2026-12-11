import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../dexieDb';
import { calculateIsAdult } from '../../services/authService';
import {
  createShelterOfflineFirst,
  checkInToShelterOfflineFirst,
  checkOutFromShelterOfflineFirst,
} from '../../services/shelterService';
import { createAlertOfflineFirst } from '../../services/alertService';
import {
  submitBrigadierCertificationOfflineFirst,
  acceptMissionOfflineFirst,
  updateMissionProgressOfflineFirst,
} from '../../services/brigadierService';
import {
  verifyOrSuspendBrigadierAdmin,
  upsertRiskZoneAdmin,
  deleteRiskZoneAdmin,
} from '../../services/adminService';

describe('EcoHack Offline-First Backend & Reglas de Negocio', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
  });

  it('valida correctamente la mayoría de edad (+18 años)', () => {
    expect(calculateIsAdult('1998-05-15')).toBe(true);
    expect(calculateIsAdult('2012-10-20')).toBe(false);
  });

  it('bloquea a menores de 18 años para registrar albergues o ser brigadistas', async () => {
    await db.users.put({
      id: 'minor-1',
      email: 'menor@test.ec',
      full_name: 'Usuario Menor',
      phone: '0999999999',
      birth_date: '2012-01-01',
      is_adult: false,
      role: 'citizen',
      brigadier_certified: false,
      created_at: new Date().toISOString(),
    });

    await expect(
      createShelterOfflineFirst('minor-1', {
        title: 'Casa Juvenil',
        address_reference: 'Av. Quito',
        lat: -0.25,
        lng: -79.17,
        shelter_type: 'house',
        total_capacity: 5,
        is_owner_or_authorized: true,
        services: [{ service_code: 'water' }],
      })
    ).rejects.toThrow(/mayor de 18 años/i);

    await expect(
      submitBrigadierCertificationOfflineFirst('minor-1', 100, [
        { capability_type: 'skill', code: 'first_aid' },
      ])
    ).rejects.toThrow(/mayor de 18 años/i);
  });

  it('exige declaración legal de propiedad/autorización y registra albergue + servicios en sync_queue', async () => {
    await db.users.put({
      id: 'adult-1',
      email: 'adulto@test.ec',
      full_name: 'Familia Mendoza',
      phone: '0988888888',
      birth_date: '1990-03-10',
      is_adult: true,
      role: 'citizen',
      brigadier_certified: false,
      created_at: new Date().toISOString(),
    });

    await expect(
      createShelterOfflineFirst('adult-1', {
        title: 'Casa Mendoza',
        address_reference: 'Barrio Zaracay',
        lat: -0.253,
        lng: -79.175,
        shelter_type: 'house',
        total_capacity: 10,
        is_owner_or_authorized: false,
        services: [],
      })
    ).rejects.toThrow(/declaración jurada/i);

    await createShelterOfflineFirst('adult-1', {
      title: 'Casa Mendoza',
      address_reference: 'Barrio Zaracay',
      lat: -0.253,
      lng: -79.175,
      shelter_type: 'house',
      total_capacity: 10,
      is_owner_or_authorized: true,
      services: [
        { service_code: 'water', notes: 'Cisterna 2000L' },
        { service_code: 'backup_power' },
      ],
    });

    const shelters = await db.shelters.toArray();
    const services = await db.shelter_services.toArray();
    const queue = await db.sync_queue.toArray();

    expect(shelters).toHaveLength(1);
    expect(services).toHaveLength(2);
    expect(queue).toHaveLength(3);
  });

  it('gestiona check-in, cambio automático a estado full y check-out liberando cupos', async () => {
    await db.shelters.put({
      id: 'shelter-1',
      user_id: 'owner-1',
      title: 'Refugio Central',
      address_reference: 'Centro',
      lat: -0.25,
      lng: -79.17,
      total_capacity: 4,
      occupied_spots: 0,
      is_owner_or_authorized: true,
      is_verified: true,
      status: 'open',
      updated_at: new Date().toISOString(),
    });

    await checkInToShelterOfflineFirst('citizen-1', {
      shelter_id: 'shelter-1',
      people_count: 4,
      special_needs: 'Adulto mayor',
    });

    let shelter = await db.shelters.get('shelter-1');
    expect(shelter?.occupied_spots).toBe(4);
    expect(shelter?.status).toBe('full');

    const activeStays = await db.shelter_stays.toArray();
    expect(activeStays).toHaveLength(1);
    const stay = activeStays[0]!;

    await checkOutFromShelterOfflineFirst(stay.id);

    shelter = await db.shelters.get('shelter-1');
    expect(shelter?.occupied_spots).toBe(0);
    expect(shelter?.status).toBe('open');
  });

  it('valida alertas ligeras (< 140 caracteres y < 2 KB) y las guarda offline', async () => {
    await expect(
      createAlertOfflineFirst('citizen-1', {
        category: 'flood',
        severity: 3,
        message: 'A'.repeat(141),
        lat: -0.25,
        lng: -79.17,
      })
    ).rejects.toThrow(/140 caracteres/i);

    const alert = await createAlertOfflineFirst('citizen-1', {
      category: 'flood',
      severity: 3,
      message: 'Desbordamiento de río en vía principal, paso cerrado.',
      lat: -0.25,
      lng: -79.17,
    });

    const byteSize = new TextEncoder().encode(JSON.stringify(alert)).length;
    expect(byteSize).toBeLessThan(2048);
    expect(await db.alerts.count()).toBe(1);
    expect(await db.sync_queue.count()).toBe(1);
  });

  it('certifica brigadistas (+18 y nota >= 80%) y completa el ciclo de una misión', async () => {
    await db.users.put({
      id: 'brig-1',
      email: 'brigadista@test.ec',
      full_name: 'Carlos Ruiz',
      phone: '0977777777',
      birth_date: '1995-08-20',
      is_adult: true,
      role: 'citizen',
      brigadier_certified: false,
      created_at: new Date().toISOString(),
    });

    await expect(
      submitBrigadierCertificationOfflineFirst('brig-1', 60, [
        { capability_type: 'skill', code: 'first_aid' },
      ])
    ).rejects.toThrow(/80%/i);

    await submitBrigadierCertificationOfflineFirst('brig-1', 80, [
      { capability_type: 'skill', code: 'water_rescue' },
      { capability_type: 'equipment', code: 'vehicle_4x4', detail: 'Camioneta 4x4' },
    ]);

    const upgradedUser = await db.users.get('brig-1');
    expect(upgradedUser?.role).toBe('brigadier');
    expect(upgradedUser?.brigadier_certified).toBe(true);

    const alert = await createAlertOfflineFirst('citizen-2', {
      category: 'landslide',
      severity: 3,
      message: 'Deslizamiento bloquea acceso al barrio.',
      lat: -0.26,
      lng: -79.18,
    });

    await acceptMissionOfflineFirst('brig-1', alert.id);
    const missions = await db.brigadier_missions.toArray();
    expect(missions).toHaveLength(1);
    const mission = missions[0]!;
    expect((await db.alerts.get(alert.id))?.status).toBe('in_progress');

    await updateMissionProgressOfflineFirst(
      mission.id,
      'resolved',
      'Vía despejada con apoyo comunitario, sin heridos.'
    );

    expect((await db.brigadier_missions.get(mission.id))?.mission_status).toBe('resolved');
    expect((await db.alerts.get(alert.id))?.status).toBe('resolved');
  });

  it('permite al admin verificar y suspender brigadistas registrando audit_logs y sync_queue', async () => {
    await db.users.bulkPut([
      {
        id: 'admin-1',
        email: 'admin@ecohack.ec',
        full_name: 'Admin Principal',
        phone: null,
        birth_date: '1988-01-01',
        is_adult: true,
        role: 'admin',
        brigadier_certified: false,
        created_at: new Date().toISOString(),
      },
      {
        id: 'brig-2',
        email: 'brig2@ecohack.ec',
        full_name: 'Ana Torres',
        phone: '0966666666',
        birth_date: '1994-04-12',
        is_adult: true,
        role: 'citizen',
        brigadier_certified: false,
        created_at: new Date().toISOString(),
      },
    ]);

    await verifyOrSuspendBrigadierAdmin('admin-1', 'brig-2', 'verify', 'Validación documental aprobada');
    let brig = await db.users.get('brig-2');
    expect(brig?.role).toBe('brigadier');
    expect(brig?.brigadier_certified).toBe(true);

    await verifyOrSuspendBrigadierAdmin('admin-1', 'brig-2', 'suspend', 'Incumplimiento de protocolo');
    brig = await db.users.get('brig-2');
    expect(brig?.role).toBe('citizen');
    expect(brig?.brigadier_certified).toBe(false);

    const logs = await db.audit_logs.toArray();
    expect(logs).toHaveLength(2);
    expect(logs.map((l) => l.action)).toEqual(
      expect.arrayContaining(['VERIFY_BRIGADIER', 'SUSPEND_BRIGADIER'])
    );
    expect(await db.sync_queue.count()).toBe(4);
  });

  it('gestiona zonas de riesgo offline-first (crear, actualizar, eliminar) con bitácora y sin inventar polígonos', async () => {
    await db.users.put({
      id: 'admin-1',
      email: 'admin@ecohack.ec',
      full_name: 'Admin Principal',
      phone: null,
      birth_date: '1988-01-01',
      is_adult: true,
      role: 'admin',
      brigadier_certified: false,
      created_at: new Date().toISOString(),
    });

    const created = await upsertRiskZoneAdmin(
      'admin-1',
      {
        province: 'Santo Domingo de los Tsáchilas',
        canton: 'Santo Domingo',
        zone_name: 'Sector Río Toachi',
        hazard_type: 'flood',
        risk_level: 3,
        lat: -0.253,
        lng: -79.175,
      },
      'Registro inicial oficial'
    );

    expect(created.geojson_polygon).toBeNull();
    expect(await db.risk_zones.count()).toBe(1);

    await upsertRiskZoneAdmin(
      'admin-1',
      {
        id: created.id,
        province: created.province,
        canton: created.canton,
        zone_name: created.zone_name,
        hazard_type: created.hazard_type,
        risk_level: 2,
      },
      'Actualización nivel de alerta'
    );
    expect((await db.risk_zones.get(created.id))?.risk_level).toBe(2);

    await deleteRiskZoneAdmin('admin-1', created.id, 'Zona reclasificada');
    expect(await db.risk_zones.count()).toBe(0);

    const queue = await db.sync_queue.toArray();
    expect(queue.some((q) => q.table === 'risk_zones' && q.operation === 'delete')).toBe(true);
    expect(await db.audit_logs.count()).toBe(3);
  });

  it('incluye en Admin únicamente a quienes solicitaron certificarse y excluye a ciudadanos sin solicitud', async () => {
    await db.users.bulkPut([
      {
        id: 'admin-1',
        email: 'admin@ecohack.ec',
        full_name: 'Admin Principal',
        phone: null,
        birth_date: '1988-01-01',
        is_adult: true,
        role: 'admin',
        brigadier_certified: false,
        created_at: new Date().toISOString(),
      },
      {
        id: 'citizen-applicant-1',
        email: 'postulante@ecohack.ec',
        full_name: 'Luis Morales',
        phone: '0955555555',
        birth_date: '1993-06-15',
        is_adult: true,
        role: 'citizen',
        brigadier_certified: false,
        created_at: new Date().toISOString(),
      },
      {
        id: 'citizen-regular-1',
        email: 'vecino@ecohack.ec',
        full_name: 'Pedro Gómez',
        phone: null,
        birth_date: '1991-02-10',
        is_adult: true,
        role: 'citizen',
        brigadier_certified: false,
        created_at: new Date().toISOString(),
      },
    ]);

    await db.brigadier_courses.put({
      id: 'course-1',
      user_id: 'citizen-applicant-1',
      score: 90,
      passed: true,
      completed_at: new Date().toISOString(),
    });

    const [courses, capabilities, users] = await Promise.all([
      db.brigadier_courses.toArray(),
      db.brigadier_capabilities.toArray(),
      db.users.toArray(),
    ]);
    const applicantIds = new Set([
      ...courses.map((c) => c.user_id),
      ...capabilities.map((c) => c.user_id),
    ]);
    const visibleInAdmin = users.filter(
      (u) =>
        u.role !== 'admin' &&
        u.is_adult &&
        (u.role === 'brigadier' || u.brigadier_certified || applicantIds.has(u.id))
    );

    expect(visibleInAdmin.map((u) => u.id)).toEqual(['citizen-applicant-1']);

    await verifyOrSuspendBrigadierAdmin(
      'admin-1',
      'citizen-applicant-1',
      'verify',
      'Postulación revisada y aprobada'
    );

    const verified = await db.users.get('citizen-applicant-1');
    expect(verified?.role).toBe('brigadier');
    expect(verified?.brigadier_certified).toBe(true);
  });

  it('valida estructura estricto de GeoJSON (anillos cerrados) y acepta marcador por coordenadas', async () => {
    await db.users.put({
      id: 'admin-1',
      email: 'admin@ecohack.ec',
      full_name: 'Admin Principal',
      phone: null,
      birth_date: '1988-01-01',
      is_adult: true,
      role: 'admin',
      brigadier_certified: false,
      created_at: new Date().toISOString(),
    });

    await expect(
      upsertRiskZoneAdmin('admin-1', {
        province: 'Santo Domingo de los Tsáchilas',
        canton: 'Santo Domingo',
        zone_name: 'Zona Vacía',
        hazard_type: 'flood',
        risk_level: 2,
      })
    ).rejects.toThrow(/polígono GeoJSON oficial\/validado o coordenadas/i);

    await expect(
      upsertRiskZoneAdmin('admin-1', {
        province: 'Santo Domingo de los Tsáchilas',
        canton: 'Santo Domingo',
        zone_name: 'Zona GeoJSON Inválido',
        hazard_type: 'flood',
        risk_level: 3,
        geojson_polygon: {
          type: 'Polygon',
          coordinates: [
            [
              [-79.18, -0.25],
              [-79.17, -0.25],
              [-79.17, -0.26],
            ],
          ],
        },
      })
    ).rejects.toThrow(/anillos cerrados/i);

    const polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [-79.18, -0.25],
          [-79.17, -0.25],
          [-79.17, -0.26],
          [-79.18, -0.26],
          [-79.18, -0.25],
        ],
      ],
    };

    const withPolygon = await upsertRiskZoneAdmin('admin-1', {
      province: 'Santo Domingo de los Tsáchilas',
      canton: 'Santo Domingo',
      zone_name: 'Zona Polígono Oficial',
      hazard_type: 'flood',
      risk_level: 3,
      geojson_polygon: polygon,
    });

    expect(withPolygon.geojson_polygon).toEqual(polygon);
  });

  it('respalda y recupera la última ubicación conocida en almacenamiento local', async () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
        clear: () => {
          store.clear();
        },
      },
      configurable: true,
    });

    const { saveLastKnownLocation, loadLastKnownLocation } = await import('../../components/useLocation');

    expect(loadLastKnownLocation()).toBeNull();

    saveLastKnownLocation({ lat: -0.2512, lng: -79.1719 });
    const restored = loadLastKnownLocation();
    expect(restored).not.toBeNull();
    expect(restored?.lat).toBe(-0.2512);
    expect(restored?.lng).toBe(-79.1719);

    globalThis.localStorage.setItem('ecohack_last_location_v1', '{"lat":999,"lng":-79}');
    expect(loadLastKnownLocation()).toBeNull();
  });

  it('permite que un mismo anfitrión adulto registre múltiples inmuebles como albergues', async () => {
    await db.users.put({
      id: 'host-multi-1',
      email: 'anfitrion@test.ec',
      full_name: 'María Vega',
      phone: '0981111111',
      birth_date: '1987-07-14',
      is_adult: true,
      role: 'citizen',
      brigadier_certified: false,
      created_at: new Date().toISOString(),
    });

    const first = await createShelterOfflineFirst('host-multi-1', {
      title: 'Casa Principal Vega',
      address_reference: 'Barrio Zaracay, calle 1',
      lat: -0.251,
      lng: -79.172,
      shelter_type: 'house',
      total_capacity: 6,
      is_owner_or_authorized: true,
      services: [{ service_code: 'water' }],
    });

    const second = await createShelterOfflineFirst('host-multi-1', {
      title: 'Local Comercial Vega',
      address_reference: 'Av. Quito y Tsáchila',
      lat: -0.258,
      lng: -79.181,
      shelter_type: 'community_center',
      total_capacity: 12,
      is_owner_or_authorized: true,
      services: [{ service_code: 'backup_power' }, { service_code: 'first_aid' }],
    });

    expect(first.id).not.toBe(second.id);
    const owned = await db.shelters.where('user_id').equals('host-multi-1').toArray();
    expect(owned).toHaveLength(2);
    expect(await db.sync_queue.count()).toBe(5);
  });
});