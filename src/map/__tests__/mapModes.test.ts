import { describe, it, expect, vi } from 'vitest';
import type { Alert, RiskZone, ShelterWithServices } from '../../types/domain';
import { buildFeatureCollection } from '../mapStyle';
import { REASONS, shouldAbandon, unavailableReason } from '../mapTiler';

const ok = vi.fn(async () => new Response(null, { status: 200 })) as unknown as typeof fetch;
const env = { key: 'clave-de-prueba', online: true, webgl: () => true, fetch: ok };

describe('motivos para volver al mapa base', () => {
  it('permite satélite y 3D cuando todo está disponible', async () => {
    expect(await unavailableReason('satellite', env)).toBeNull();
    expect(await unavailableReason('3d', env)).toBeNull();
  });

  it('avisa sin clave o sin internet, sin pedir nada a MapTiler', async () => {
    const spy = vi.fn();
    const f = spy as unknown as typeof fetch;
    expect(await unavailableReason('3d', { ...env, key: '', fetch: f })).toBe(REASONS.noKey);
    expect(await unavailableReason('satellite', { ...env, online: false, fetch: f })).toBe(REASONS.offline);
    expect(spy).not.toHaveBeenCalled();
  });

  it('exige WebGL solo para 3D', async () => {
    const noGl = { ...env, webgl: () => false };
    expect(await unavailableReason('3d', noGl)).toBe(REASONS.noWebgl);
    expect(await unavailableReason('satellite', noGl)).toBeNull();
  });

  it('avisa si MapTiler responde con error o no responde', async () => {
    const forbidden = (async () => new Response(null, { status: 403 })) as unknown as typeof fetch;
    const down = (async () => { throw new TypeError('red'); }) as unknown as typeof fetch;
    expect(await unavailableReason('satellite', { ...env, fetch: forbidden })).toBe(REASONS.service);
    expect(await unavailableReason('3d', { ...env, fetch: down })).toBe(REASONS.service);
  });

  it('abandona de inmediato por clave o cuota, y tras varios fallos de red', () => {
    for (const status of [401, 403, 429]) expect(shouldAbandon(status, 1)).toBe(true);
    expect(shouldAbandon(500, 1)).toBe(false);
    expect(shouldAbandon(undefined, 4)).toBe(true);
    expect(shouldAbandon(404, 50)).toBe(false);
  });
});

describe('datos de la vista 3D', () => {
  const polygon = { type: 'Polygon', coordinates: [[[-79, 0], [-79.1, 0], [-79.1, 0.1], [-79, 0]]] };
  const data = buildFeatureCollection({
    riskZones: [
      { id: 'z1', zone_name: 'Zona', hazard_type: 'flood', risk_level: 3, geojson_polygon: { type: 'Feature', geometry: polygon } },
      { id: 'z2', zone_name: 'Punto', hazard_type: 'flood', risk_level: 1, lat: -0.2, lng: -79.2 },
      { id: 'z3', zone_name: 'Sin geometría', hazard_type: 'flood', risk_level: 1 },
    ] as RiskZone[],
    shelters: [{ id: 's1', title: 'Casa', status: 'full', occupied_spots: 4, total_capacity: 4, lat: -0.25, lng: -79.17 }] as ShelterWithServices[],
    alerts: [
      { id: 'a1', origin_type: 'official', severity: 3, status: 'pending', message: 'Crecida', lat: -0.3, lng: -79.3 },
      { id: 'a2', origin_type: 'community', severity: 1, status: 'resolved', message: 'Ya pasó', lat: -0.3, lng: -79.3 },
    ] as Alert[],
    userLocation: { lat: -0.25, lng: -79.18 },
  });

  it('conserva orden, omite alertas resueltas y zonas sin geometría', () => {
    expect(data.features.map((f) => f.properties.id)).toEqual(['z1', 'z2', 's1', 'a1', 'user']);
  });

  it('usa los mismos colores y textos que el mapa base, en orden [lng, lat]', () => {
    const [zone, , shelter, alert] = data.features;
    expect(zone?.geometry).toEqual(polygon);
    expect(zone?.properties.color).toBe('#ef4444');
    expect(shelter?.geometry.coordinates).toEqual([-79.17, -0.25]);
    expect(shelter?.properties).toMatchObject({ fillColor: '#f59e0b', label: 'Casa (4/4)' });
    expect(alert?.properties).toMatchObject({ color: '#fef08a', radius: 12, label: '[OFICIAL] Crecida' });
  });
});

