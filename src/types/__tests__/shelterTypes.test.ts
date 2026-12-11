import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../../offline/dexieDb';
import {
  createShelterOfflineFirst,
  updateShelterOccupiedSpotsOfflineFirst,
} from '../../services/shelterService';
import { SHELTER_TYPES, capacityTextError, type ShelterType } from '../shelterTypes';
import sql from '../../../supabase/migrations/20261211_tipo_de_inmueble.sql?raw';

const EXPECTED: [ShelterType, number][] = [
  ['apartment', 6],
  ['house', 10],
  ['community_center', 150],
  ['school', 500],
  ['university', 10000],
  ['coliseum', 2000],
  ['stadium', 10000],
];

const input = (shelter_type: ShelterType, total_capacity: number) => ({
  title: 'Albergue de prueba',
  address_reference: 'Centro de la ciudad',
  lat: -0.25,
  lng: -79.17,
  shelter_type,
  total_capacity,
  is_owner_or_authorized: true,
  services: [],
});

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  await db.users.put({
    id: 'host',
    email: 'host@test.ec',
    full_name: 'Anfitrión',
    phone: null,
    birth_date: '1990-01-01',
    is_adult: true,
    role: 'citizen',
    brigadier_certified: false,
    created_at: new Date().toISOString(),
  });
});

describe.each(EXPECTED)('capacidad de %s (máximo %i)', (type, max) => {
  it('permite el máximo y lo envía con su tipo', async () => {
    expect(capacityTextError(String(max), type)).toBeNull();
    const shelter = await createShelterOfflineFirst('host', input(type, max));
    expect(shelter).toMatchObject({ shelter_type: type, total_capacity: max });
    const [queued] = await db.sync_queue.where('table').equals('shelters').toArray();
    expect(queued?.payload).toMatchObject({ shelter_type: type, total_capacity: max });
  });

  it.each([max + 1, 0, 2.5, 1e51])('rechaza %s sin guardar nada', async (value) => {
    expect(capacityTextError(String(value), type)).not.toBeNull();
    await expect(createShelterOfflineFirst('host', input(type, value))).rejects.toThrow();
    expect(await db.shelters.count()).toBe(0);
    expect(await db.sync_queue.count()).toBe(0);
  });
});

describe('formato de la capacidad escrita', () => {
  it.each([
    ['', /indica cuántas/i],
    ['1e51', /notación científica/i],
    ['1e+51', /notación científica/i],
    ['1E3', /notación científica/i],
    ['-3', /negativa/i],
    ['2.5', /sin decimales/i],
    ['2,5', /sin decimales/i],
    ['0', /al menos 1/i],
    ['diez', /solo números/i],
    ['0x1A', /solo números/i],
    ['1 000', /solo números/i],
    ['9'.repeat(400), /número entero/i],
  ])('rechaza "%s"', (raw, message) => {
    expect(capacityTextError(raw, 'house')).toMatch(message);
  });
});

describe('servicio de albergues', () => {
  it('rechaza un alta sin tipo o con un tipo desconocido', async () => {
    for (const type of [undefined, 'castle', 'toString']) {
      await expect(
        createShelterOfflineFirst('host', input(type as ShelterType, 5))
      ).rejects.toThrow(/tipo de inmueble/i);
    }
  });

  it('un albergue sin tipo y sobre el máximo sigue actualizando ocupados', async () => {
    await db.shelters.put({
      id: 'antiguo',
      user_id: 'host',
      title: 'Antiguo',
      address_reference: 'Centro',
      lat: -0.25,
      lng: -79.17,
      total_capacity: 20000,
      occupied_spots: 0,
      is_owner_or_authorized: true,
      is_verified: false,
      status: 'open',
      updated_at: new Date().toISOString(),
    });
    await updateShelterOccupiedSpotsOfflineFirst('antiguo', 3);
    expect((await db.shelters.get('antiguo'))?.occupied_spots).toBe(3);
  });
});

describe('migración SQL', () => {
  it('usa los mismos tipos y máximos que la app', () => {
    const fromSql = Object.fromEntries(
      [...sql.matchAll(/when '(\w+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])])
    );
    const fromApp = Object.fromEntries(
      Object.entries(SHELTER_TYPES).map(([code, { max }]) => [code, max])
    );
    expect(fromSql).toEqual(fromApp);
    expect(fromApp).toEqual(Object.fromEntries(EXPECTED));
  });
});
